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
import { type ITurnListener, MovableCommand, SharedMcpSelection, type TurnRequest, TurnWake } from "@noldova/teamrun.core";

import { LocalToolResult } from "../../models/local-tool-result.js";
import { Deadline } from "../deadline.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalCommand } from "./local-command.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";
import { LocalTools } from "./local-tools.js";
import type { LocalWakes } from "./local-wakes.js";

export class LocalChatCommands {
  private readonly sources: LocalSources;
  private readonly wakes: LocalWakes;
  private readonly commands: Map<string, LocalCommand> = new Map<string, LocalCommand>();
  private ends: readonly LocalCommand[] = [];
  private refused: readonly LocalCommand[] = [];
  private request: TurnRequest;
  private listener: ITurnListener;
  private isBusy: boolean = false;
  private isWaking: boolean = false;

  public constructor(sources: LocalSources, wakes: LocalWakes, request: TurnRequest, listener: ITurnListener) {
    this.sources = sources;
    this.wakes = wakes;
    this.request = request;
    this.listener = listener;
  }

  public get isEmpty(): boolean {
    return this.commands.size === 0;
  }

  public beginTurn(request: TurnRequest, listener: ITurnListener): void {
    this.serve(request);
    this.listener = listener;
    this.isBusy = true;
  }

  public serve(request: TurnRequest): void {
    this.request = request.sharedServers.length > 0 ? request
      : request.withServers(new SharedMcpSelection(this.request.sharedServers, [], this.request.sharedValues));
  }

  public endTurn(): void {
    this.isBusy = false;
    this.wake();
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

  public takeEnds(): string | null {
    const ended = [...this.commands].filter(([, t]) => this.ends.includes(t));
    this.ends = [];
    this.refused = [];
    for (const [, command] of ended)
      command.listener.onWakeDropped?.(command.taskId);
    return ended.length === 0 ? null
      : [LocalResources.commandsEnded, ...ended.map(([id, t]) => `${LocalResources.formatCommandLabel(id, t.text)}\n${t.endNote}`)].join("\n\n");
  }

  public async closeAsync(): Promise<void> {
    this.takeEnds();
    await Promise.all([...this.commands.values()].map(t => t.stopAsync()));
  }

  private async runAsync(input: JsonReader, toolUseId: string, signal: AbortSignal): Promise<LocalToolResult> {
    const listener = this.listener;
    const command = new LocalCommand(input.readString(LocalTools.commandField), this.sources, { ...this.sources.environment, ...this.request.environment },
      this.request.workingDirectory, listener);
    if (input.hasField(LocalTools.backgroundField) && input.readValue(LocalTools.backgroundField) === true)
      return LocalToolResult.ok(LocalResources.formatInBackground(await this.keepAsync(command)));
    const moved = Promise.withResolvers<void>();
    listener.onCommandMovable?.(new MovableCommand(toolUseId, () => {
      moved.resolve();
      return Promise.resolve(!command.hasEnded);
    }));
    await this.waitAsync(command, LocalChatCommands.waitOf(input, this.sources.commandTimeout), [moved.promise], signal);
    listener.onCommandSettled?.(toolUseId);
    if (signal.aborted)
      await command.stopAsync();
    if (command.hasEnded)
      return command.result;
    const id = await this.keepAsync(command);
    return LocalToolResult.ok(LocalResources.formatMovedToBackground(id, command.takeUnread()));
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
    if (this.ends.includes(command)) {
      this.ends = this.ends.filter(t => t !== command);
      command.listener.onWakeDropped?.(command.taskId);
    }
    return LocalToolResult.ok(command.takeUnread());
  }

  private async keepAsync(command: LocalCommand): Promise<string> {
    const id = String(this.commands.size + 1);
    this.commands.set(id, command);
    await command.followAsync();
    void this.watchAsync(command).catch(LocalChatCommands.failed);
    return id;
  }

  private async watchAsync(command: LocalCommand): Promise<void> {
    await command.ended;
    if (!command.isStopped) {
      command.listener.onWakeOwed?.(command.taskId);
      this.ends = [...this.ends, command];
    }
    await command.reportEndAsync();
    this.wake();
  }

  private wake(): void {
    const first = this.ends.find(t => !this.refused.includes(t));
    if (this.isBusy || this.isWaking || Object.isUndefined(first))
      return;
    this.isWaking = true;
    void this.wakes.startAsync(new TurnWake(first.taskId, first.text, false, null, false, true), first.listener, this.request, this.takeEnds.bind(this))
      .catch(LocalChatCommands.failed).then(hasRun => {
        this.isWaking = false;
        if (hasRun)
          this.wake();
        else
          this.refused = [...this.refused, first];
      });
  }

  private static waitOf(input: JsonReader, otherwise: number): number {
    return input.hasField(LocalTools.waitField)
      ? Math.max(0, Math.min(LocalResources.longestWait, input.readInteger(LocalTools.waitField) * 1000)) : otherwise;
  }

  private static failed(): boolean {
    return false;
  }
}
