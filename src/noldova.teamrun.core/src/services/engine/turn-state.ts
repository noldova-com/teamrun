/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActiveRun } from "../../models/active-run.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { TurnToolSession } from "../../models/turn-tool-session.js";
import { AgentStops } from "./agent-stops.js";
import type { BusyTimes } from "./busy-times.js";
import type { ReplyRun } from "./reply-run.js";

export class TurnState {
  public readonly groups: Map<string, ReplyWork[]> = new Map();
  public readonly opening: Set<ReplyWork> = new Set();
  public readonly turns: Map<string, ReplyWork> = new Map();
  public readonly runs: Map<string, ActiveRun> = new Map();
  public readonly kept: Set<ReplyWork> = new Set();
  public readonly unsaved: Map<ReplyWork, () => Promise<void>> = new Map();
  public readonly replyRuns: Map<ReplyWork, ReplyRun> = new Map();
  public readonly runWaits: Map<ReplyWork, Set<() => void>> = new Map();
  public readonly groupJoins: Map<ReplyWork[], () => void> = new Map();
  public readonly passed: Set<ReplyWork[]> = new Set();
  public readonly sessions: TurnToolSession[] = [];
  public readonly agentStops: AgentStops = new AgentStops();
  private isClosing: boolean = false;
  private closesForUpdate: boolean = false;
  private replyChanged: ((chatId: string) => void) | null = null;
  private busyTimes: BusyTimes | null = null;

  public get closing(): boolean {
    return this.isClosing;
  }

  public close(): void {
    this.isClosing = true;
    this.closesForUpdate = this.agentStops.isUpdating;
    for (const run of this.runs.values())
      run.closeFor(this.closesForUpdate, null);
  }

  public follow(item: ReplyWork, missedNote: string | null = null): void {
    this.runs.set(item.message.id, item.run);
    if (this.isClosing)
      item.run.closeFor(this.closesForUpdate, missedNote);
    this.noteReplies(item.message.chatId);
  }

  public watchReplies(changed: (chatId: string) => void): void {
    this.replyChanged = changed;
  }

  public timeWith(busyTimes: BusyTimes): void {
    this.busyTimes = busyTimes;
  }

  public noteReplies(chatId: string): void {
    this.replyChanged?.(chatId);
  }

  public beginReply(item: ReplyWork, run: ReplyRun): void {
    this.replyRuns.set(item, run);
    this.busyTimes?.begin(item.message.chatId, item.message.teammateId, item);
    item.noteTurn(false);
    this.noteReplies(item.message.chatId);
  }

  public endReply(item: ReplyWork): void {
    this.replyRuns.delete(item);
    this.busyTimes?.end(item.message.chatId, item.message.teammateId, item);
    item.noteTurn(true);
    this.noteReplies(item.message.chatId);
  }

  public join(group: ReplyWork[], items: readonly ReplyWork[], before: ReplyWork | null = null): void {
    group.splice(Object.isNull(before) ? group.length : group.indexOf(before), 0, ...items);
    this.lookAgain(group);
  }

  public letPass(group: ReplyWork[]): void {
    this.passed.add(group);
    this.lookAgain(group);
  }

  public lookAgain(group: ReplyWork[] | null): void {
    if (!Object.isNull(group))
      this.groupJoins.get(group)?.();
  }
}
