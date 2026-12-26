/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import { type ITimer, type ITurnListener, MovableCommand } from "@noldova/teamrun.core";

import type { INotificationHandler } from "../../interfaces/i-notification-handler.js";
import { CodexTurnCommand } from "../../models/codex-turn-command.js";
import { Resources } from "../../resources.js";
import type { Deadline } from "../deadline.js";
import { ShellCommandReader } from "../shell-command.reader.js";
import type { CodexTurn } from "./codex-turn.js";

export class CodexMoves implements INotificationHandler {
  private readonly turn: CodexTurn;
  private readonly listener: ITurnListener;
  private readonly timer: ITimer;
  private readonly quiet: Deadline;
  private readonly readListed: (signal: AbortSignal) => Promise<ReadonlySet<string> | null>;
  private readonly catchUp: () => Promise<void>;
  private readonly goOn: (commands: ReadonlyMap<string, string>) => Promise<void>;
  private readonly open: Set<string> = new Set();
  private readonly commands: Map<string, CodexTurnCommand> = new Map();
  private readonly offered: Set<string> = new Set();
  private readonly moved: Set<string> = new Set();
  private readonly ended: Set<string> = new Set();
  private going: Promise<void> | null = null;
  private changed: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private latest: string | null = null;
  private isPolling: boolean = false;
  private isClosed: boolean = false;

  public constructor(turn: CodexTurn, listener: ITurnListener, timer: ITimer, createQuiet: (elapsed: () => void) => Deadline,
    readListed: (signal: AbortSignal) => Promise<ReadonlySet<string> | null>, catchUp: () => Promise<void>,
    goOn: (commands: ReadonlyMap<string, string>) => Promise<void>) {
    this.turn = turn;
    this.listener = listener;
    this.timer = timer;
    this.quiet = createQuiet(() => this.noteQuiet());
    this.readListed = readListed;
    this.catchUp = catchUp;
    this.goOn = goOn;
    turn.watchAsks(() => this.stir());
  }

  public get waitedOn(): readonly string[] {
    if (this.turn.isAsking || this.open.size > 0)
      return [];
    const earlier = this.earlier;
    return Object.isNull(earlier) ? this.polledOf(this.running) : [earlier];
  }

  public handleNotificationAsync(method: string, params: JsonReader): Promise<void> {
    if (!this.follows(params))
      return Promise.resolve();
    switch (method) {
      case Resources.itemStartedNotification:
        this.start(params.readObject(Resources.itemField));
        break;
      case Resources.terminalInteractionNotification:
        this.notePoll(params.readNonBlankString(Resources.itemIdField));
        break;
      case Resources.tokenUsageUpdatedNotification:
        this.endRound();
        break;
      default:
        break;
    }
    return Promise.resolve();
  }

  public noteReported(method: string, params: JsonReader): void {
    if (method === Resources.itemCompletedNotification && this.follows(params))
      this.end(params.readObject(Resources.itemField).readNonBlankString(Resources.idField));
  }

  public close(): void {
    this.isClosed = true;
    this.quiet.end();
    this.offer([]);
    this.changed.resolve();
  }

  private follows(params: JsonReader): boolean {
    return !this.isClosed && params.hasField(Resources.threadIdField) && params.readValue(Resources.threadIdField) === this.turn.threadId;
  }

  private get running(): readonly string[] {
    return [...this.commands.keys()].filter(t => !this.moved.has(t));
  }

  private get isBusy(): boolean {
    return this.turn.isAsking || [...this.open].some(t => !this.commands.has(t));
  }

  private get earlier(): string | null {
    return Object.isNull(this.latest) || this.commands.has(this.latest) ? null : this.latest;
  }

  private notePoll(id: string): void {
    this.latest = this.ended.has(id) ? null : id;
    this.moved.delete(id);
    this.stir();
  }

  private polledOf(running: readonly string[]): readonly string[] {
    return running.filter(t => t === this.latest).concat(running.slice(-1)).slice(0, 1);
  }

  private start(item: JsonReader): void {
    const id = item.readNonBlankString(Resources.idField);
    const type = item.readNonBlankString(Resources.typeField);
    if (type === Resources.userMessageItemType)
      return;
    this.open.add(id);
    if (type === Resources.commandExecutionItemType && item.readString(Resources.statusField) === Resources.inProgressItemStatus) {
      const command = item.readString(Resources.commandField);
      const isListable = item.hasField(Resources.processIdField) && !Object.isNull(item.readValue(Resources.processIdField));
      this.commands.set(id, new CodexTurnCommand(ShellCommandReader.innerCommand(command) ?? command, isListable));
      this.latest = id;
    }
    this.stir();
  }

  private end(id: string): void {
    this.open.delete(id);
    this.moved.delete(id);
    this.commands.delete(id);
    this.ended.add(id);
    if (this.latest === id)
      this.latest = null;
    this.stir();
  }

  private endRound(): void {
    this.open.clear();
    for (const command of this.commands.values())
      command.leave();
    this.stir();
  }

  private stir(): void {
    if (this.isClosed)
      return;
    this.changed.resolve();
    this.changed = Promise.withResolvers<void>();
    this.isPolling = false;
    if (this.open.size === 0 && this.commands.size > 0 && !this.turn.isAsking)
      this.quiet.start();
    else
      this.quiet.stop();
    this.refresh();
  }

  private noteQuiet(): void {
    this.isPolling = true;
    this.refresh();
  }

  private refresh(): void {
    const running = this.running;
    const waited = running.filter(t => this.commands.get(t)?.isWaitedOn === true);
    this.offer(this.turn.isAsking ? [] : !this.isPolling ? waited : Object.isNull(this.earlier) ? this.polledOf(running) : []);
  }

  private offer(ids: readonly string[]): void {
    for (const id of [...this.offered].filter(t => !ids.includes(t))) {
      this.offered.delete(id);
      this.listener.onCommandSettled?.(id);
    }
    for (const id of ids.filter(t => !this.offered.has(t))) {
      this.offered.add(id);
      this.listener.onCommandMovable?.(new MovableCommand(id, () => this.moveAsync(id)));
    }
  }

  private async moveAsync(id: string): Promise<boolean> {
    let pause = Resources.codexListPause;
    for (await this.catchUpAsync(id); this.isRunning(id); await this.catchUpAsync(id)) {
      if (!Object.isNull(this.going))
        await this.going;
      else if (this.isBusy)
        await this.changed.promise;
      else if (this.areKept(id))
        await this.goOnAsync(id);
      else {
        await this.noteListedAsync(id);
        if (this.isRunning(id) && !this.areKept(id)) {
          await this.pauseAsync(pause);
          pause = Math.min(2 * pause, Resources.codexListPauseLimit);
        }
      }
    }
    return this.moved.has(id);
  }

  private isRunning(id: string): boolean {
    return this.commands.has(id) && !this.moved.has(id) && !this.isClosed;
  }

  private async catchUpAsync(id: string): Promise<void> {
    const ended = new AbortController();
    await Promise.race([this.catchUp(), this.untilAsync(() => !this.isRunning(id), ended.signal)]);
    ended.abort();
  }

  private async untilAsync(isMet: () => boolean, signal: AbortSignal): Promise<ReadonlySet<string>> {
    while (!signal.aborted && !isMet())
      await this.changed.promise;
    return new Set();
  }

  private areKept(id: string): boolean {
    return this.togetherWith(id).every(([, t]) => t.isKept);
  }

  private async pauseAsync(limit: number): Promise<void> {
    const ended = new AbortController();
    await Promise.race([this.timer.delayAsync(limit, ended.signal), this.changed.promise]);
    ended.abort();
  }

  private togetherWith(id: string): readonly (readonly [string, CodexTurnCommand])[] {
    return [...this.commands].filter(([key, t]) => key === id || t.isWaitedOn);
  }

  private async noteListedAsync(id: string): Promise<void> {
    const ended = new AbortController();
    const listed = await Promise.race([this.readListed(ended.signal),
      this.untilAsync(() => !this.isRunning(id) || this.areKept(id), ended.signal)]);
    ended.abort();
    for (const [key, command] of this.commands)
      if (Object.isNull(listed) || listed.has(key))
        command.noteListed();
  }

  private async goOnAsync(id: string): Promise<void> {
    const together = this.togetherWith(id);
    this.going = this.goOn(new Map(together.map(([key, t]) => [key, t.text])));
    try {
      await this.going;
    }
    finally {
      this.going = null;
    }
    for (const [key, command] of together.filter(([t]) => this.commands.has(t))) {
      this.moved.add(key);
      this.open.delete(key);
      command.leave();
    }
    this.stir();
  }
}
