/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";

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

  public constructor(id: string, chatId: string, teammateId: string | null, kind: string, sessionId: string, sourceMessageId: string, setByMessageId: string,
    hop: number, turns: number, createdAt: number, reportedAt: number, reminder: TurnReminder, isMissed: boolean = false, isHeld: boolean = false) {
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
      reader.readBoolean(Resources.missedField), reader.readBoolean(Resources.heldField));
  }

  public get dueAt(): number {
    return this.reminder.dueAt;
  }

  public isHeldBy(sessionId: string, openedAt: number): boolean {
    if (this.isMissed || sessionId !== this.sessionId)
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
      this.isMissed);
  }

  public missed(): SessionReminder {
    return this.with(this.dueAt, true, this.isHeld);
  }

  public held(): SessionReminder {
    return this.with(this.dueAt, this.isMissed, true);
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
      [Resources.heldField]: this.isHeld
    };
  }

  private isOutlivedAt(time: number): boolean {
    const { lifetime } = this.reminder;
    return !Object.isNull(lifetime) && time > this.createdAt + lifetime;
  }

  private with(dueAt: number, isMissed: boolean, isHeld: boolean): SessionReminder {
    const { id, schedule, repeats, prompt, isRestored, lifetime } = this.reminder;
    return new SessionReminder(this.id, this.chatId, this.teammateId, this.kind, this.sessionId, this.sourceMessageId, this.setByMessageId, this.hop,
      this.turns, this.createdAt, this.reportedAt, new TurnReminder(id, schedule, repeats, prompt, isRestored, dueAt, lifetime), isMissed, isHeld);
  }
}
