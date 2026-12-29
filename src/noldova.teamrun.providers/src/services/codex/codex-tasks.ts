/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { type ITurnListener, TaskEnd, TaskStart, TurnWake } from "@noldova/teamrun.core";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";

import { AppServerException } from "../../exceptions/app-server.exception.js";
import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { IExitHandler } from "../../interfaces/i-exit-handler.js";
import type { INotificationHandler } from "../../interfaces/i-notification-handler.js";
import { CodexPendingCommand } from "../../models/codex-pending-command.js";
import { Resources } from "../../resources.js";
import { CommandOutputDecoder } from "../command-output-decoder.js";
import { ShellCommandReader } from "../shell-command.reader.js";
import type { AppServerClient } from "./app-server-client.js";

export class CodexTasks implements INotificationHandler, IExitHandler {
  public readonly threadId: string;
  private readonly client: AppServerClient;
  private readonly listener: ITurnListener;
  private readonly requestTimeout: number;
  private readonly woken: (wake: TurnWake, result: string, isMoved: boolean) => Promise<void>;
  private readonly pending: Map<string, CodexPendingCommand> = new Map();
  private readonly running: Map<string, TaskStart> = new Map();
  private readonly stopping: Set<string> = new Set();
  private readonly moved: Set<string> = new Set();
  private readonly stopped: Set<string> = new Set();
  private readonly silenced: Set<string> = new Set();
  private readonly endedWhileListing: Map<string, JsonReader> = new Map();
  private readonly idle: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private saving: number = 0;
  private accepting: boolean = true;
  private closed: boolean = false;
  private interrupted: boolean = false;
  private isMoving: boolean = false;
  private listing: boolean = false;
  private listed: Promise<void> = Promise.resolve();
  private listAgain: boolean = false;

  public constructor(client: AppServerClient, threadId: string, listener: ITurnListener, requestTimeout: number,
    woken: (wake: TurnWake, result: string, isMoved: boolean) => Promise<void>) {
    this.client = client;
    this.threadId = threadId;
    this.listener = listener;
    this.requestTimeout = requestTimeout;
    this.woken = woken;
  }

  public get activeCommands(): readonly string[] {
    return [...this.running.values(), ...this.pending.values()].map(t => t.command);
  }

  public get isIdle(): boolean {
    return this.saving === 0 && (this.closed || (!this.accepting && this.pending.size === 0 && this.running.size === 0));
  }

  public whenIdle(): Promise<void> {
    return this.idle.promise;
  }

  public async handleNotificationAsync(method: string, params: JsonReader): Promise<void> {
    if (this.closed || !params.hasField(Resources.threadIdField) || params.readValue(Resources.threadIdField) !== this.threadId)
      return;

    switch (method) {
      case Resources.itemStartedNotification:
        this.handleStarted(params.readObject(Resources.itemField));
        break;
      case Resources.commandOutputDeltaNotification:
        this.handleOutput(params.readNonBlankString(Resources.itemIdField), CommandOutputDecoder.decode(params.readString(Resources.deltaField)));
        break;
      case Resources.terminalInteractionNotification:
        if (!this.isMoving)
          this.moved.delete(params.readNonBlankString(Resources.itemIdField));
        await this.promoteAsync(params.readNonBlankString(Resources.itemIdField), params.readValue(Resources.processIdField));
        break;
      case Resources.tokenUsageUpdatedNotification:
        if (!this.interrupted)
          await this.promotePendingAsync();
        break;
      case Resources.itemCompletedNotification:
        await this.handleCompletedAsync(params.readObject(Resources.itemField));
        break;
      default:
        break;
    }
  }

  public async handleExitAsync(): Promise<void> {
    for (const taskId of [...this.running.keys()])
      if (this.running.delete(taskId))
        await this.listener.onTaskEndedAsync(new TaskEnd(taskId, BackgroundTaskStatus.Ended));
    this.running.clear();
    this.pending.clear();
    this.closed = true;
    this.settleIfIdle();
  }

  public async stopAll(): Promise<void> {
    while (this.listing)
      await this.listed;
    await Promise.all([...this.running.values()].map(t => t.stop().catch(() => undefined)));
  }

  public interrupt(waitedOn: readonly string[] | null): void {
    this.interrupted = true;
    for (const id of [...this.pending.keys()].filter(t => !this.moved.has(t))) {
      this.stopped.add(id);
      if (this.listing)
        this.listAgain = true;
    }
    this.silence([...waitedOn ?? this.running.keys()]);
  }

  public silence(ids: readonly string[]): void {
    for (const id of ids.filter(t => !this.moved.has(t)))
      this.silenced.add(id);
  }

  public async readListedAsync(signal: AbortSignal): Promise<ReadonlySet<string> | null> {
    const listed = new Set<string>();
    try {
      for await (const terminals of this.readPagesAsync()) {
        for (const terminal of terminals)
          listed.add(terminal.readNonBlankString(Resources.itemIdField));
        if (signal.aborted)
          break;
      }
    }
    catch (error) {
      if (error instanceof AppServerException && error.isUnknownMethod)
        return null;
      throw error;
    }
    return listed;
  }

  public markMoved(ids: readonly string[]): void {
    this.isMoving = true;
    for (const id of ids)
      this.moved.add(id);
  }

  public unmarkMoved(ids: readonly string[]): void {
    this.isMoving = false;
    for (const id of ids)
      this.moved.delete(id);
  }

  public startMovedAsync(): Promise<void> {
    this.isMoving = false;
    return this.promoteMovedAsync();
  }

  public finishTurn(): void {
    this.accepting = false;
    this.isMoving = false;
    if (this.pending.size > 0)
      this.list();
    else
      this.settleIfIdle();
  }

  private handleStarted(item: JsonReader): void {
    const id = item.readNonBlankString(Resources.idField);
    if (this.accepting && item.readNonBlankString(Resources.typeField) === Resources.commandExecutionItemType
      && item.readString(Resources.statusField) === Resources.inProgressItemStatus) {
      const command = item.readString(Resources.commandField);
      const processId = item.hasField(Resources.processIdField) ? item.readValue(Resources.processIdField) : null;
      this.pending.set(id, new CodexPendingCommand(ShellCommandReader.innerCommand(command) ?? command, processId));
      return;
    }
    if (this.pending.size > 0)
      this.list();
  }

  private handleOutput(itemId: string, text: string): void {
    if (this.running.has(itemId)) {
      this.listener.onTaskOutput(itemId, text);
      return;
    }
    this.pending.get(itemId)?.append(text);
  }

  private async handleCompletedAsync(item: JsonReader): Promise<void> {
    const id = item.readNonBlankString(Resources.idField);
    if (this.listing && this.pending.has(id)) {
      this.endedWhileListing.set(id, item);
      return;
    }
    if (this.moved.has(id))
      await this.promoteMovedAsync();
    this.pending.delete(id);
    const task = this.running.get(id);
    if (Object.isUndefined(task)) {
      this.settleIfIdle();
      return;
    }
    const exitCode = item.readNullableInteger(Resources.exitCodeField);
    const succeeded = item.readString(Resources.statusField) === Resources.completedItemStatus && (Object.isNull(exitCode) || exitCode === 0);
    const status = this.stopping.has(id) ? BackgroundTaskStatus.Stopped : succeeded ? BackgroundTaskStatus.Completed : BackgroundTaskStatus.Failed;
    await this.endAsync(task, status, exitCode, item.hasField(Resources.aggregatedOutputField) ? item.readNullableString(Resources.aggregatedOutputField) : null);
  }

  private list(): void {
    if (this.listing) {
      this.listAgain = true;
      return;
    }
    this.listing = true;
    this.listed = this.readTerminals().catch(() => undefined).finally(() => {
      this.listing = false;
      for (const id of this.endedWhileListing.keys())
        this.pending.delete(id);
      this.endedWhileListing.clear();
      const repeat = this.listAgain;
      this.listAgain = false;
      if (repeat && !this.closed && (this.pending.size > 0 || [...this.stopped].some(id => this.running.has(id)))) {
        this.list();
        return;
      }
      if (!this.accepting)
        this.pending.clear();
      this.settleIfIdle();
    });
  }

  private async *readPagesAsync(): AsyncGenerator<readonly JsonReader[]> {
    let cursor: string | null = null;
    for (let page = 0; page < Resources.maximumTerminalPages; page++) {
      const params: JsonObject = Object.isNull(cursor) ? { threadId: this.threadId } : { threadId: this.threadId, [Resources.cursorField]: cursor };
      const response = JsonReader.fromValue(await this.client.request(Resources.backgroundTerminalsListMethod, params, this.requestTimeout), Resources.resultPath);
      yield response.readObjectArray(Resources.dataField);
      cursor = response.hasField(Resources.nextCursorField) ? response.readNullableString(Resources.nextCursorField) : null;
      if (Object.isNull(cursor))
        return;
    }
  }

  private async readTerminals(): Promise<void> {
    for await (const page of this.readPagesAsync()) {
      const terminals: JsonReader[] = [];
      for (const terminal of page)
        if (!await this.endsWithTurnAsync(terminal.readNonBlankString(Resources.itemIdField), terminal.readValue(Resources.processIdField)))
          terminals.push(terminal);
      await this.client.runInOrderAsync(async () => {
        for (const terminal of terminals)
          await this.promoteAsync(terminal.readNonBlankString(Resources.itemIdField), terminal.readValue(Resources.processIdField));
      });
    }
  }

  private async endsWithTurnAsync(itemId: string, processId: JsonValue): Promise<boolean> {
    if (!this.stopped.has(itemId))
      return false;
    this.silenced.add(itemId);
    try {
      if (this.running.has(itemId))
        await this.terminate(itemId, processId);
      else
        await this.requestTerminationAsync(processId);
      this.pending.delete(itemId);
      return true;
    }
    catch {
      return false;
    }
  }

  private async promotePendingAsync(): Promise<void> {
    for (const [itemId, waiting] of [...this.pending])
      if (!Object.isNull(waiting.processId) && !this.endedWhileListing.has(itemId))
        await this.promoteAsync(itemId, waiting.processId);
  }

  private async promoteMovedAsync(): Promise<void> {
    for (const [id, waiting] of [...this.pending])
      if (this.moved.has(id))
        await this.promoteAsync(id, waiting.processId);
  }

  private async promoteAsync(itemId: string, processId: JsonValue): Promise<void> {
    const waiting = this.pending.get(itemId);
    if (this.closed || Object.isUndefined(waiting))
      return;
    this.pending.delete(itemId);
    const start = new TaskStart(itemId, waiting.command, () => this.terminate(itemId, processId));
    this.running.set(itemId, start);
    await this.listener.onTaskStartedAsync(start);
    if (waiting.output.length > 0)
      this.listener.onTaskOutput(itemId, waiting.output);
    const ended = this.endedWhileListing.get(itemId);
    if (!Object.isUndefined(ended))
      await this.handleCompletedAsync(ended);
  }

  private async terminate(itemId: string, processId: JsonValue): Promise<void> {
    this.stopping.add(itemId);
    try {
      await this.requestTerminationAsync(processId);
    }
    catch (error) {
      this.stopping.delete(itemId);
      throw error;
    }
    await this.client.runInOrderAsync(() => {
      const task = this.running.get(itemId);
      return Object.isUndefined(task) ? Promise.resolve() : this.endAsync(task, BackgroundTaskStatus.Stopped, null, null);
    });
  }

  private async requestTerminationAsync(processId: JsonValue): Promise<void> {
    const response = JsonReader.fromValue(await this.client.request(Resources.backgroundTerminalsTerminateMethod, { threadId: this.threadId, processId },
      this.requestTimeout), Resources.resultPath);
    if (!response.readBoolean(Resources.terminatedField))
      throw new InvalidOperationException(Resources.codexTerminalNotTerminated);
  }

  private async endAsync(task: TaskStart, status: BackgroundTaskStatus, exitCode: number | null, output: string | null): Promise<void> {
    this.saving += 1;
    try {
      const wakes = status !== BackgroundTaskStatus.Stopped && !this.silenced.has(task.taskId);
      this.running.delete(task.taskId);
      this.stopping.delete(task.taskId);
      if (wakes)
        this.listener.onWakeOwed?.(task.taskId);
      await this.listener.onTaskEndedAsync(new TaskEnd(task.taskId, status, exitCode));
      if (wakes)
        await this.woken(new TurnWake(task.taskId, task.command, false, null, false, true),
          Resources.formatCodexCommandResult(task.command, exitCode, CommandOutputDecoder.decode(output ?? String.empty)),
          this.moved.has(task.taskId));
    }
    finally {
      this.saving -= 1;
      this.settleIfIdle();
    }
  }

  private settleIfIdle(): void {
    if (this.isIdle)
      this.idle.resolve();
  }
}
