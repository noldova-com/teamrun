/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import { type ITurnListener, MovableCommand } from "@noldova/teamrun.core";

import type { INotificationHandler } from "../../interfaces/i-notification-handler.js";
import { CodexTurnCommand } from "../../models/codex-turn-command.js";
import { Resources } from "../../resources.js";
import type { Deadline } from "../deadline.js";
import { ShellCommandReader } from "../shell-command.reader.js";
import type { CodexTurn } from "./codex-turn.js";

export class CodexMoves implements INotificationHandler {
  private readonly turn: CodexTurn;
  private readonly listener: ITurnListener;
  private readonly quiet: Deadline;
  private readonly goOn: (command: string) => Promise<void>;
  private readonly tell: (command: string) => Promise<void>;
  private readonly open: Set<string> = new Set();
  private readonly commands: Map<string, CodexTurnCommand> = new Map();
  private readonly offered: Set<string> = new Set();
  private readonly moved: Set<string> = new Set();
  private going: Promise<void> | null = null;
  private latest: string | null = null;
  private isPolling: boolean = false;
  private isClosed: boolean = false;

  public constructor(turn: CodexTurn, listener: ITurnListener, createQuiet: (elapsed: () => void) => Deadline, goOn: (command: string) => Promise<void>,
    tell: (command: string) => Promise<void>) {
    this.turn = turn;
    this.listener = listener;
    this.quiet = createQuiet(() => this.noteQuiet());
    this.goOn = goOn;
    this.tell = tell;
    turn.watchAsks(() => this.stir());
  }

  public handleNotificationAsync(method: string, params: JsonReader): Promise<void> {
    if (this.isClosed || !params.hasField(Resources.threadIdField) || params.readValue(Resources.threadIdField) !== this.turn.threadId)
      return Promise.resolve();
    switch (method) {
      case Resources.itemStartedNotification:
        this.start(params.readObject(Resources.itemField));
        break;
      case Resources.itemCompletedNotification:
        this.end(params.readObject(Resources.itemField).readNonBlankString(Resources.idField));
        break;
      case Resources.terminalInteractionNotification:
        this.latest = params.readNonBlankString(Resources.itemIdField);
        this.moved.delete(this.latest);
        this.stir();
        break;
      case Resources.tokenUsageUpdatedNotification:
        this.endRound();
        break;
      default:
        break;
    }
    return Promise.resolve();
  }

  public close(): void {
    this.isClosed = true;
    this.quiet.end();
    this.offer([]);
    for (const command of this.commands.values())
      command.leave();
  }

  private start(item: JsonReader): void {
    const id = item.readNonBlankString(Resources.idField);
    const type = item.readNonBlankString(Resources.typeField);
    if (type === Resources.userMessageItemType)
      return;
    this.open.add(id);
    if (type === Resources.commandExecutionItemType && item.readString(Resources.statusField) === Resources.inProgressItemStatus) {
      const command = item.readString(Resources.commandField);
      this.commands.set(id, new CodexTurnCommand(ShellCommandReader.innerCommand(command) ?? command));
      this.latest = id;
    }
    this.stir();
  }

  private end(id: string): void {
    this.open.delete(id);
    this.moved.delete(id);
    const command = this.commands.get(id);
    this.commands.delete(id);
    this.stir();
    command?.leave();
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
    const running = [...this.commands.keys()].filter(t => !this.moved.has(t));
    const waited = running.filter(t => this.commands.get(t)?.isWaitedOn === true);
    const polled = running.filter(t => t === this.latest).concat(running.slice(-1)).slice(0, 1);
    this.offer(this.turn.isAsking ? [] : this.isPolling ? polled : waited);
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
    const command = this.commands.get(id);
    if (Object.isUndefined(command))
      return false;
    if ([...this.open].some(t => t !== id)) {
      await this.tell(command.text);
      await command.left.promise;
    }
    else {
      await this.goOnOnceAsync(command.text);
    }
    if (!this.commands.has(id))
      return false;
    this.moved.add(id);
    this.open.delete(id);
    command.leave();
    this.stir();
    return true;
  }

  private goOnOnceAsync(command: string): Promise<void> {
    this.going ??= this.goOn(command).finally(() => {
      this.going = null;
    });
    return this.going;
  }
}
