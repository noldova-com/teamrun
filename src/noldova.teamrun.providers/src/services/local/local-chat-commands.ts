/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import { type ITurnListener, type LeftWork, MovableCommand, type TurnRequest, TurnWake } from "@noldova/teamrun.core";

import { LocalToolResult } from "../../models/local-tool-result.js";
import { Deadline } from "../deadline.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalCommand } from "./local-command.js";
import type { LocalModuleSearch } from "./local-module-search.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";
import { LocalTools } from "./local-tools.js";
import type { LocalWakes } from "./local-wakes.js";

export class LocalChatCommands {
  private readonly sources: LocalSources;
  private readonly search: LocalModuleSearch;
  private readonly wakes: LocalWakes;
  private readonly commands: Map<string, LocalCommand> = new Map<string, LocalCommand>();
  private readonly unreported: Map<string, LocalCommand> = new Map<string, LocalCommand>();
  private ends: readonly LocalCommand[] = [];
  private refused: readonly LocalCommand[] = [];
  private telling: readonly LocalCommand[] = [];
  private left: readonly Promise<LeftWork | null>[] = [];
  private started: number = 0;
  private request: TurnRequest;
  private listener: ITurnListener;
  private isBusy: boolean = false;
  private isWaking: boolean = false;
  private wasStopped: boolean = false;

  public constructor(sources: LocalSources, search: LocalModuleSearch, wakes: LocalWakes, request: TurnRequest, listener: ITurnListener) {
    this.sources = sources;
    this.search = search;
    this.wakes = wakes;
    this.request = request;
    this.listener = listener;
  }

  public get isEmpty(): boolean {
    return this.commands.size === 0 && this.left.length === 0;
  }

  public beginTurn(request: TurnRequest, listener: ITurnListener): void {
    this.request = request;
    this.listener = listener;
    this.isBusy = true;
  }

  public endTurn(isStopped: boolean): void {
    this.isBusy = false;
    this.wasStopped = isStopped;
    if (isStopped)
      this.refuse(this.ends);
    this.telling = [];
    for (const command of this.commands.values())
      command.takeBack();
    this.wake();
  }

  public noteSaved(): void {
    for (const command of this.commands.values())
      command.noteSaved();
    this.settle(this.telling);
    this.telling = [];
  }

  public async callAsync(name: string, input: JsonReader, toolUseId: string, signal: AbortSignal): Promise<LocalToolResult> {
    try {
      signal.throwIfAborted();
      if (name === LocalTools.runCommand)
        return await this.runAsync(input, toolUseId, signal);
      const id = String(input.readValue(LocalTools.commandIdField));
      const command = this.commands.get(id);
      if (Object.isUndefined(command))
        return LocalToolResult.failed(LocalResources.formatNoCommand(id));
      if (name === LocalTools.stopCommand)
        await command.stopAsync();
      else if (input.hasField(LocalTools.waitField))
        await this.waitAsync(command, LocalChatCommands.waitOf(input, 0), [], signal);
      return this.read(command);
    }
    catch (error) {
      return LocalToolResult.failed(FailureDescriber.describe(error));
    }
  }

  public noteReported(toolUseId: string): void {
    const command = this.unreported.get(toolUseId);
    this.unreported.delete(toolUseId);
    command?.listener.onCommandSettled?.(toolUseId);
  }

  public takeEnds(length: number): string | null {
    const ended = [...this.commands].filter(([, t]) => this.ends.includes(t) && !this.telling.includes(t));
    let room = length - LocalResources.commandsEnded.length;
    const told = ended.filter(([id, t], index) => {
      room -= LocalChatCommands.noteOf(id, t, 0).length + 2;
      return index === 0 || room >= 0;
    });
    if (told.length === 0)
      return null;
    const taken = told.map(([, t]) => t);
    const share = Math.floor((length - LocalResources.commandsEnded.length
      - told.reduce((total, [id, t]) => total + LocalChatCommands.noteOf(id, t, 0).length + 3, 0)) / told.length);
    const text = [LocalResources.commandsEnded, ...told.map(([id, t]) => LocalChatCommands.noteOf(id, t, share))].join("\n\n");
    this.telling = [...this.telling, ...taken];
    return text;
  }

  public async closeAsync(): Promise<void> {
    this.settle(this.ends);
    this.telling = [];
    await Promise.all([...this.commands.values()].map(t => t.stopAsync()));
    const left = this.left;
    this.left = [];
    await Promise.all(left.map(async t => (await t)?.stopAsync().catch(() => undefined)));
  }

  private refuse(waiting: readonly LocalCommand[]): void {
    const refused = waiting.filter(t => this.ends.includes(t) && !this.refused.includes(t));
    this.refused = [...this.refused, ...refused];
    for (const command of refused)
      command.listener.onWakeDropped?.(command.taskId);
  }

  private settle(taken: readonly LocalCommand[]): void {
    this.refuse(taken);
    this.ends = this.ends.filter(t => !taken.includes(t));
    this.refused = this.refused.filter(t => !taken.includes(t));
    const told = [...this.commands].filter(([, t]) => t.hasEnded && !this.ends.includes(t));
    for (const [id] of told.slice(0, Math.max(0, told.length - LocalResources.keptCommands)))
      this.commands.delete(id);
  }

  private async runAsync(input: JsonReader, toolUseId: string, signal: AbortSignal): Promise<LocalToolResult> {
    const text = input.readString(LocalTools.commandField);
    const isBackground = input.hasField(LocalTools.backgroundField) && input.readValue(LocalTools.backgroundField) === true;
    const limit = LocalChatCommands.waitOf(input, this.sources.commandTimeout);
    const environment = { ...this.sources.environment, ...this.request.environment };
    const command = new LocalCommand(text, this.sources, environment, this.request.workingDirectory, this.listener);
    this.search.startOnce(environment);
    void command.ended.then(() => this.noteLeft(command));
    try {
      if (isBackground)
        return LocalToolResult.ok(LocalResources.formatInBackground(await this.keepAsync(command)));
      await this.waitUnlessMovedAsync(command, limit, toolUseId, signal);
      if (signal.aborted)
        await command.stopAsync();
      if (command.hasEnded)
        return command.result;
      const id = await this.keepAsync(command);
      return LocalToolResult.ok(LocalResources.formatMovedToBackground(id, command.takeUnread()));
    }
    catch (error) {
      await command.stopAsync();
      throw error;
    }
  }

  private noteLeft(command: LocalCommand): void {
    const left = command.heldLeft;
    if (!Object.isNull(left))
      this.left = [...this.left, left];
  }

  private async waitUnlessMovedAsync(command: LocalCommand, limit: number, toolUseId: string, signal: AbortSignal): Promise<void> {
    const moved = Promise.withResolvers<void>();
    try {
      command.listener.onCommandMovable?.(new MovableCommand(toolUseId, () => {
        moved.resolve();
        return Promise.resolve(!command.hasEnded);
      }));
      await this.waitAsync(command, limit, [moved.promise], signal);
    }
    finally {
      if (command.hasEnded)
        this.unreported.set(toolUseId, command);
      else
        command.listener.onCommandSettled?.(toolUseId);
    }
  }

  private async waitAsync(command: LocalCommand, limit: number, others: readonly Promise<void>[], signal: AbortSignal): Promise<void> {
    const settled = new AbortController();
    const passed = Promise.withResolvers<void>();
    const deadline = new Deadline(this.sources.timer, limit, passed.resolve);
    deadline.start();
    try {
      await Promise.race([command.ended, passed.promise, ...others, once(signal, LocalResources.abortEvent, { signal: settled.signal })]);
    }
    finally {
      deadline.end();
      settled.abort();
    }
  }

  private read(command: LocalCommand): LocalToolResult {
    if (this.ends.includes(command))
      this.telling = [...this.telling, command];
    return LocalToolResult.ok(command.takeUnread());
  }

  private async keepAsync(command: LocalCommand): Promise<string> {
    this.started += 1;
    const id = String(this.started);
    this.commands.set(id, command);
    await command.followAsync();
    void this.watchAsync(id, command).catch(LocalChatCommands.failed);
    return id;
  }

  private async watchAsync(id: string, command: LocalCommand): Promise<void> {
    await command.ended;
    this.commands.delete(id);
    this.commands.set(id, command);
    if (!command.isStopped) {
      command.listener.onWakeOwed?.(command.taskId);
      this.ends = [...this.ends, command];
    }
    this.settle([]);
    await command.reportEndAsync();
    this.wake();
  }

  private wake(): void {
    const asked = this.ends.filter(t => t.isReported && !this.refused.includes(t));
    const [first] = asked;
    if (this.isBusy || this.isWaking || Object.isUndefined(first))
      return;
    const waiting = this.ends;
    this.isWaking = true;
    const reason = new TurnWake(first.taskId, first.text, false, null, false, true, asked.map(t => t.taskId), this.wasStopped, [],
      new Map(asked.map(t => [t.taskId, t.text])));
    void this.wakes.startAsync(reason, first.listener, this.request, () => this.ends.length > 0)
      .catch(LocalChatCommands.failed).then(hasRun => {
        this.isWaking = false;
        if (Object.isNull(hasRun)) {
          this.refuse(asked);
          this.wake();
          return;
        }
        if (!hasRun) {
          this.refuse(this.isBusy ? asked : this.ends);
          return;
        }
        if (waiting.every(t => this.ends.includes(t)))
          this.refuse(waiting);
        this.wake();
      });
  }

  private static noteOf(id: string, command: LocalCommand, length: number): string {
    return `${LocalResources.formatCommandLabel(id, command.text)}\n${command.endNote(length)}`;
  }

  private static waitOf(input: JsonReader, otherwise: number): number {
    return input.hasField(LocalTools.waitField)
      ? Math.max(0, Math.min(LocalResources.longestWait, input.readInteger(LocalTools.waitField) * 1000)) : otherwise;
  }

  private static failed(): boolean {
    return false;
  }
}
