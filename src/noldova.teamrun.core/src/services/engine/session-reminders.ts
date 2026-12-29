/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ChatRemindersPayload, ErrorCode, Event, EventName, type Message, type ReminderCancelParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { Guid } from "../../models/guid.js";
import type { ReminderReport } from "../../models/reminder-report.js";
import { SessionReminder } from "../../models/session-reminder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { BusyTimes } from "./busy-times.js";
import { ParticipantContext } from "./participant-context.js";

export class SessionReminders {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly log: ILog | null;
  private readonly changed: () => void;
  private readonly busyTimes: BusyTimes;
  private readonly events: IEventSink | null;
  private readonly skipped: Set<string> = new Set();

  public constructor(context: DatabaseContext, messages: IMessagesService, log: ILog | null, changed: () => void, busyTimes: BusyTimes,
    events: IEventSink | null = null) {
    this.context = context;
    this.messages = messages;
    this.log = log;
    this.changed = changed;
    this.busyTimes = busyTimes;
    this.events = events;
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return this.read(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectSessionReminders, [])))
      .filter(t => Object.isNull(t.endedAt));
  }

  public async waitingAsync(transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return (await this.listAsync(transaction)).filter(t => !t.isCancelled);
  }

  public async readAsync(chatId: string): Promise<ChatRemindersPayload> {
    return SessionReminders.payloadOf(chatId, (await this.waitingAsync()).filter(t => t.chatId === chatId));
  }

  public async readOfAsync(chatId: string, teammateId: string | null): Promise<ChatRemindersPayload> {
    return SessionReminders.payloadOf(chatId, (await this.listOfAsync(chatId, teammateId)).filter(t => !t.isCancelled));
  }

  public async tellAsync(chatId: string): Promise<ChatRemindersPayload> {
    const payload = await this.readAsync(chatId);
    this.events?.publish(new Event(EventName.RemindersChanged, payload.toJson()));
    return payload;
  }

  public async cancelAsync(params: ReminderCancelParams): Promise<ChatRemindersPayload> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const reminder = (await this.listAsync(transaction)).find(t => t.id === params.reminderId && t.chatId === params.chatId);
      if (!Object.isUndefined(reminder))
        await this.withdrawAsync(reminder, transaction);
    });
    return await this.tellAsync(params.chatId);
  }

  public async cancelOfAsync(chatId: string, teammateId: string | null, reminderId: string): Promise<ChatRemindersPayload> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const reminder = (await this.listOfAsync(chatId, teammateId, transaction)).find(t => t.id === reminderId && !t.isCancelled);
      if (Object.isUndefined(reminder))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatOwnReminderNotFound(reminderId), [reminderId]);
      await this.withdrawAsync(reminder, transaction);
    });
    await this.tellAsync(chatId);
    return await this.readOfAsync(chatId, teammateId);
  }

  public async refusesAsync(source: Message, prompts: readonly string[], now: number, openedAtOf: (sessionId: string) => number | null): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const asked = (await this.storedOfAsync(source.chatId, source.teammateId, transaction)).filter(t => prompts.some(u => t.asks(u)));
      const since = this.busyTimes.idleSince(source.chatId, source.teammateId, now);
      const started = asked.filter(t => t.wasStartedBySelf(since));
      const due = asked.filter(t => Object.isNull(t.endedAt) && !t.isMissed)
        .map(t => t.askedIn(openedAtOf(t.sessionId), now)).filter(t => !Object.isNull(t)).toSorted((t, u) => t.dueAt - u.dueAt).at(0);
      if (due?.isCancelled !== true)
        return started.length > 0 && due?.isDueAt(now) !== true && !asked.some(t => started.every(u => t.endedInTurnAfter(u)));
      await this.updateAsync(due.nextRun(now) ?? due.missed(), transaction);
      return true;
    });
  }

  public async isUnchangedAsync(reminder: SessionReminder, transaction: SqlTransaction): Promise<boolean> {
    const current = await this.findDueAsync(reminder, transaction);
    return current?.isCancelled === false && current.isHeld === reminder.isHeld;
  }

  public async listOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return (await this.storedOfAsync(chatId, teammateId, transaction)).filter(t => Object.isNull(t.endedAt));
  }

  public async dueAsync(source: Message, now: number): Promise<readonly SessionReminder[]> {
    if (await ParticipantContext.isResetSinceAsync(this.messages, source))
      return [];
    return (await this.listOfAsync(source.chatId, source.teammateId)).filter(t => !t.isMissed && !t.isCancelled
      && t.isDueAt(now)).toSorted((t, u) => t.dueAt - u.dueAt);
  }

  public async possibleOwnerIdsAsync(source: Message, now: number): Promise<readonly string[]> {
    const since = this.busyTimes.idleSince(source.chatId, source.teammateId, now);
    return (await this.storedOfAsync(source.chatId, source.teammateId)).filter(t => t.mayRunAt(now, since)).map(t => t.setByMessageId);
  }

  public async keepAsync(source: Message, kind: string, hop: number, turns: number, report: ReminderReport): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (await ParticipantContext.isResetSinceAsync(this.messages, source, Resources.maximumReplySequence, transaction))
        return;
      const stored = await this.storedOfAsync(source.chatId, source.teammateId, transaction);
      for (const reminder of report.reminders.filter(t => !stored.some(u => u.isLeft && u.sessionId === report.sessionId && u.reminder.id === t.id))) {
        const next = new SessionReminder(Guid.createVersion7().toString(), source.chatId, source.teammateId, kind, report.sessionId, source.id, source.id, hop,
          turns, report.reportedAt, report.reportedAt, reminder);
        const old = stored.find(t => t.reminder.id === reminder.id && (t.isCancelled || t.isLeft || t.sessionId === report.sessionId));
        await (Object.isUndefined(old) ? this.addAsync(next, transaction)
          : this.updateAsync(SessionReminders.isOver(old) ? old.ended(report.reportedAt) : old.replacedBy(next, report.openedAt), transaction));
      }
      for (const old of stored.filter(t => Object.isNull(t.endedAt)))
        if (SessionReminders.isGone(old, report))
          await (!old.isCancelled && old.isDroppedBy(report.openedAt, report.readyAt) && !report.removedIds.includes(old.reminder.id)
            ? this.updateAsync(old.missed(), transaction) : this.endAsync(old, report.reportedAt, transaction));
    });
    this.changed();
    await this.tellAsync(source.chatId);
  }

  public async holdAsync(chatId: string, teammateId: string | null): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const reminder of await this.listOfAsync(chatId, teammateId, transaction))
        await this.updateAsync(reminder.held(), transaction);
    });
  }

  public async releaseAsync(chatId: string, teammateId: string | null): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const reminder of (await this.listOfAsync(chatId, teammateId, transaction)).filter(t => t.isHeld))
        await this.updateAsync(reminder.released(), transaction);
    });
  }

  public async leaveAsync(chatId: string, sessions: ReadonlySet<string>, transaction: SqlTransaction): Promise<void> {
    for (const reminder of await this.listAsync(transaction))
      if (reminder.chatId === chatId && sessions.has(reminder.sessionId))
        await this.updateAsync(reminder.left(), transaction);
  }

  public async updateAsync(reminder: SessionReminder, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.updateSessionReminder,
      [JSON.stringify(reminder.toJson()), JSON.stringify(reminder.toJson()), new Date().toISOString(), reminder.id]));
  }

  public async moveOnAsync(reminder: SessionReminder, now: number, transaction: SqlTransaction, isStartedBySelf: boolean = false): Promise<void> {
    const current = await this.findDueAsync(reminder, transaction);
    if (Object.isUndefined(current))
      return;
    const moved = current.startedBySelf(isStartedBySelf ? now : null);
    const next = moved.nextRun(now);
    await (Object.isNull(next) ? this.endAsync(moved, now, transaction) : this.updateAsync(next, transaction));
  }

  public async passOverAsync(reminder: SessionReminder, now: number): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (await this.isUnchangedAsync(reminder, transaction))
        await this.moveOnAsync(reminder, now, transaction);
    });
    await this.tellAsync(reminder.chatId);
  }

  public async keepMissedAsync(reminder: SessionReminder): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.removeAsync(reminder.id, transaction);
      await this.addAsync(reminder.missed(), transaction);
    });
    this.changed();
    await this.tellAsync(reminder.chatId);
  }

  public async forgetAsync(chatId: string, teammateId: string | null, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteMemberReminders, [chatId, teammateId]));
  }

  public async removeAsync(id: string, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.deleteSessionReminder, [id]));
  }

  private static payloadOf(chatId: string, reminders: readonly SessionReminder[]): ChatRemindersPayload {
    return new ChatRemindersPayload(chatId, reminders.toSorted((t, u) => t.dueAt - u.dueAt).map(t => t.toChatReminder()));
  }

  private static isGone(reminder: SessionReminder, report: ReminderReport): boolean {
    if (report.removedIds.includes(reminder.reminder.id))
      return reminder.isCancelled || reminder.sessionId === report.sessionId;
    return report.isWhole && (reminder.isCancelled || reminder.isHeldBy(report.sessionId, report.openedAt)) && !report.reminders.some(t => t.id === reminder.reminder.id);
  }

  private static isOver(reminder: SessionReminder): boolean {
    return !Object.isNull(reminder.endedAt) && !Object.isNull(reminder.startedAt);
  }

  private async storedOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return this.read(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectChatReminders,
      [chatId, teammateId])));
  }

  private async endAsync(reminder: SessionReminder, now: number, transaction: SqlTransaction): Promise<void> {
    const since = this.busyTimes.idleSince(reminder.chatId, reminder.teammateId, now);
    await (reminder.mayRunAt(now, since) ? this.updateAsync(reminder.ended(now), transaction) : this.removeAsync(reminder.id, transaction));
    for (const old of await this.storedOfAsync(reminder.chatId, reminder.teammateId, transaction))
      if (!Object.isNull(old.endedAt) && !old.mayRunAt(now, since))
        await this.removeAsync(old.id, transaction);
  }

  private async findDueAsync(reminder: SessionReminder, transaction: SqlTransaction): Promise<SessionReminder | undefined> {
    return (await this.listOfAsync(reminder.chatId, reminder.teammateId, transaction)).find(t => t.id === reminder.id && t.dueAt === reminder.dueAt);
  }

  private async withdrawAsync(reminder: SessionReminder, transaction: SqlTransaction): Promise<void> {
    await (reminder.isMissed ? this.removeAsync(reminder.id, transaction) : this.updateAsync(reminder.cancelled(), transaction));
  }

  private async addAsync(reminder: SessionReminder, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.insertSessionReminder,
      [reminder.id, reminder.chatId, reminder.teammateId, JSON.stringify(reminder.toJson()), new Date().toISOString()]));
  }

  private read(rows: readonly DataRecord[]): readonly SessionReminder[] {
    return rows.flatMap(t => {
      try {
        return [SessionReminder.fromJson(JsonReader.parse(t.readString(Resources.jsonColumn)).toJson())];
      }
      catch (error) {
        const id = t.readString(Resources.idColumn);
        if (!this.skipped.has(id))
          this.log?.write(Resources.formatReminderSkipped(id, Resources.formatFailureKind(error)));
        this.skipped.add(id);
        return [];
      }
    });
  }
}
