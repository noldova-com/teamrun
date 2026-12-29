/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { ChatReminder } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { CronSchedule } from "./cron-schedule.js";
import { TurnReminder } from "./turn-reminder.js";

export class SessionReminder {
  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly kind: string;
  public readonly sessionId: string;
  public readonly sourceMessageId: string;
  public readonly setByMessageId: string;
  public readonly hop: number;
  public readonly turns: number;
  public readonly createdAt: number;
  public readonly reportedAt: number;
  public readonly reminder: TurnReminder;
  public readonly isMissed: boolean;
  public readonly isHeld: boolean;
  public readonly isCancelled: boolean;
  public readonly isLeft: boolean;
  public readonly endedAt: number | null;
  public readonly startedAt: number | null;

  public constructor(id: string, chatId: string, teammateId: string | null, kind: string, sessionId: string, sourceMessageId: string, setByMessageId: string,
    hop: number, turns: number, createdAt: number, reportedAt: number, reminder: TurnReminder, isMissed: boolean = false, isHeld: boolean = false,
    isCancelled: boolean = false, isLeft: boolean = false, endedAt: number | null = null, startedAt: number | null = null) {
    this.id = id;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.kind = kind;
    this.sessionId = sessionId;
    this.sourceMessageId = sourceMessageId;
    this.setByMessageId = setByMessageId;
    this.hop = hop;
    this.turns = turns;
    this.createdAt = createdAt;
    this.reportedAt = reportedAt;
    this.reminder = reminder;
    this.isMissed = isMissed;
    this.isHeld = isHeld;
    this.isCancelled = isCancelled;
    this.isLeft = isLeft;
    this.endedAt = endedAt;
    this.startedAt = startedAt;
  }

  public static fromJson(value: unknown): SessionReminder {
    const reader = JsonReader.fromValue(value);
    return new SessionReminder(reader.readNonBlankString(Resources.idColumn), reader.readNonBlankString(Resources.chatIdField),
      reader.readNullableString(Resources.teammateIdField), reader.readNonBlankString(Resources.kindField), reader.readNonBlankString(Resources.sessionIdField),
      reader.readNonBlankString(Resources.sourceMessageIdField), reader.readNonBlankString(Resources.setByMessageIdField),
      reader.readInteger(Resources.hopField), reader.readInteger(Resources.turnsField), reader.readInteger(Resources.createdAtField),
      reader.readInteger(Resources.reportedAtField),
      new TurnReminder(reader.readNonBlankString(Resources.reminderIdField), reader.readNonBlankString(Resources.scheduleField),
        reader.readBoolean(Resources.repeatsField), reader.readNonBlankString(Resources.promptField), reader.readBoolean(Resources.restoredField),
        reader.readInteger(Resources.dueAtField), reader.readNullableInteger(Resources.lifetimeField)),
      reader.readBoolean(Resources.missedField), reader.readBoolean(Resources.heldField),
      reader.hasField(Resources.cancelledField) && reader.readBoolean(Resources.cancelledField),
      reader.hasField(Resources.leftField) && reader.readBoolean(Resources.leftField),
      reader.hasField(Resources.endedAtField) ? reader.readNullableInteger(Resources.endedAtField) : null,
      reader.hasField(Resources.startedAtField) ? reader.readNullableInteger(Resources.startedAtField) : null);
  }

  public get dueAt(): number {
    return this.reminder.dueAt;
  }

  public isHeldBy(sessionId: string, openedAt: number): boolean {
    if (this.isMissed || this.isLeft || sessionId !== this.sessionId)
      return false;
    if (this.reminder.repeats)
      return !this.isOutlivedAt(openedAt);
    return this.reminder.isRestored ? this.dueAt > openedAt : this.reportedAt >= openedAt;
  }

  public isAwaitedFrom(sessionId: string, openedAt: number, now: number): boolean {
    return this.isHeldBy(sessionId, openedAt)
      && !(this.reminder.repeats && this.dueAt <= openedAt && now >= openedAt + Resources.reminderRunWait);
  }

  public isDroppedBy(openedAt: number, readyAt: number): boolean {
    return !this.reminder.repeats && this.reminder.isRestored && this.dueAt > openedAt && this.dueAt <= readyAt;
  }

  public get isExpired(): boolean {
    return this.isOutlivedAt(this.dueAt);
  }

  public replacedBy(next: SessionReminder, openedAt: number): SessionReminder {
    const old = this.reminder;
    const reported = next.reminder;
    const keepsDue = !old.repeats || this.isMissed || old.dueAt <= openedAt
      || (old.dueAt <= next.reportedAt && this.reportedAt < old.dueAt + Resources.reminderRunGrace);
    return new SessionReminder(this.id, next.chatId, next.teammateId, next.kind, next.sessionId, next.sourceMessageId, this.setByMessageId, next.hop,
      next.turns, this.createdAt, next.reportedAt, new TurnReminder(reported.id, reported.schedule, reported.repeats,
        old.prompt.startsWith(reported.prompt) ? old.prompt : reported.prompt, old.isRestored && reported.isRestored,
        keepsDue ? old.dueAt : Math.max(old.dueAt, reported.dueAt), old.lifetime),
      this.isMissed, false, this.isCancelled, false, null, this.startedAt);
  }

  public missed(): SessionReminder {
    return this.with(this.dueAt, true, this.isHeld);
  }

  public held(): SessionReminder {
    return this.with(this.dueAt, this.isMissed, true);
  }

  public released(): SessionReminder {
    return this.with(this.dueAt, this.isMissed, false);
  }

  public left(): SessionReminder {
    return new SessionReminder(this.id, this.chatId, this.teammateId, this.kind, this.sessionId, this.setByMessageId, this.setByMessageId, this.hop, this.turns,
      this.createdAt, this.reportedAt, this.reminder, this.isMissed, this.isHeld, this.isCancelled, true, this.endedAt, this.startedAt);
  }

  public cancelled(): SessionReminder {
    return this.with(this.dueAt, this.isMissed, this.isHeld, true);
  }

  public ended(now: number): SessionReminder {
    return this.with(this.dueAt, this.isMissed, this.isHeld, this.isCancelled, now);
  }

  public startedBySelf(startedAt: number | null): SessionReminder {
    return this.with(this.dueAt, this.isMissed, this.isHeld, this.isCancelled, this.endedAt, startedAt);
  }

  public wasStartedBySelf(since: number): boolean {
    return !Object.isNull(this.startedAt) && this.startedAt >= since;
  }

  public endedInTurnAfter(other: SessionReminder): boolean {
    return !this.isCancelled && Object.isNull(this.startedAt) && !Object.isNull(this.endedAt) && this.endedAt >= Number(other.startedAt);
  }

  public asks(prompt: string): boolean {
    const own = this.reminder.prompt.trim();
    const asked = prompt.trim();
    return asked === own || (own.length >= Resources.reminderCutLength && asked.startsWith(own));
  }

  public mayRunAt(now: number, since: number): boolean {
    if (!Object.isNull(this.endedAt))
      return Math.max(this.endedAt, this.dueAt) >= since;
    const latest = now + Resources.reminderEarliness;
    if (this.dueAt <= latest)
      return true;
    const run = this.reminder.repeats ? CronSchedule.parse(this.reminder.schedule)?.nextAfter(Math.max(since, this.createdAt)) : null;
    return !Object.isNullOrUndefined(run) && run <= latest;
  }

  public isDueAt(now: number): boolean {
    return this.dueAt - Resources.reminderEarliness <= now;
  }

  public askedIn(openedAt: number | null, now: number): SessionReminder | null {
    return Object.isNull(openedAt) || this.isAwaitedFrom(this.sessionId, openedAt, now) ? this : this.nextRun(openedAt);
  }

  public toChatReminder(): ChatReminder {
    const { prompt, schedule, repeats } = this.reminder;
    return new ChatReminder(this.id, this.chatId, this.teammateId, this.kind, prompt, new Date(this.dueAt).toISOString(), schedule, repeats);
  }

  public nextRun(now: number): SessionReminder | null {
    const ranAt = Math.max(now, this.dueAt);
    const next = this.reminder.repeats && !this.isOutlivedAt(ranAt) ? CronSchedule.parse(this.reminder.schedule)?.nextAfter(ranAt) : null;
    return Object.isNullOrUndefined(next) ? null : this.with(next, false, this.isHeld);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idColumn]: this.id,
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.kindField]: this.kind,
      [Resources.sessionIdField]: this.sessionId,
      [Resources.sourceMessageIdField]: this.sourceMessageId,
      [Resources.setByMessageIdField]: this.setByMessageId,
      [Resources.hopField]: this.hop,
      [Resources.turnsField]: this.turns,
      [Resources.createdAtField]: this.createdAt,
      [Resources.reportedAtField]: this.reportedAt,
      [Resources.reminderIdField]: this.reminder.id,
      [Resources.scheduleField]: this.reminder.schedule,
      [Resources.repeatsField]: this.reminder.repeats,
      [Resources.promptField]: this.reminder.prompt,
      [Resources.restoredField]: this.reminder.isRestored,
      [Resources.dueAtField]: this.reminder.dueAt,
      [Resources.lifetimeField]: this.reminder.lifetime,
      [Resources.missedField]: this.isMissed,
      [Resources.heldField]: this.isHeld,
      [Resources.cancelledField]: this.isCancelled,
      [Resources.leftField]: this.isLeft,
      [Resources.endedAtField]: this.endedAt,
      [Resources.startedAtField]: this.startedAt
    };
  }

  private isOutlivedAt(time: number): boolean {
    const { lifetime } = this.reminder;
    return !Object.isNull(lifetime) && time > this.createdAt + lifetime;
  }

  private with(dueAt: number, isMissed: boolean, isHeld: boolean, isCancelled: boolean = this.isCancelled,
    endedAt: number | null = this.endedAt, startedAt: number | null = this.startedAt): SessionReminder {
    const { id, schedule, repeats, prompt, isRestored, lifetime } = this.reminder;
    return new SessionReminder(this.id, this.chatId, this.teammateId, this.kind, this.sessionId, this.sourceMessageId, this.setByMessageId, this.hop,
      this.turns, this.createdAt, this.reportedAt, new TurnReminder(id, schedule, repeats, prompt, isRestored, dueAt, lifetime), isMissed, isHeld,
      isCancelled, this.isLeft, endedAt, startedAt);
  }
}
