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
import type { Message } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { Guid } from "../../models/guid.js";
import type { ReminderReport } from "../../models/reminder-report.js";
import { SessionReminder } from "../../models/session-reminder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { ParticipantContext } from "./participant-context.js";

export class SessionReminders {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly log: ILog | null;
  private readonly changed: () => void;
  private readonly skipped: Set<string> = new Set();

  public constructor(context: DatabaseContext, messages: IMessagesService, log: ILog | null, changed: () => void) {
    this.context = context;
    this.messages = messages;
    this.log = log;
    this.changed = changed;
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return this.read(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectSessionReminders, [])));
  }

  public async listOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly SessionReminder[]> {
    return this.read(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectChatReminders,
      [chatId, teammateId])));
  }

  public async firedAsync(source: Message, now: number): Promise<SessionReminder | null> {
    if (await ParticipantContext.isResetSinceAsync(this.messages, source))
      return null;
    return (await this.listOfAsync(source.chatId, source.teammateId)).filter(t => !t.isMissed && t.dueAt - Resources.reminderEarliness <= now)
      .toSorted((t, u) => t.dueAt - u.dueAt).at(0) ?? null;
  }

  public async keepAsync(source: Message, kind: string, hop: number, turns: number, report: ReminderReport): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (await ParticipantContext.isResetSinceAsync(this.messages, source, Resources.maximumReplySequence, transaction))
        return;
      const stored = await this.listOfAsync(source.chatId, source.teammateId, transaction);
      for (const reminder of report.reminders) {
        const next = new SessionReminder(Guid.createVersion7().toString(), source.chatId, source.teammateId, kind, report.sessionId, source.id, source.id, hop,
          turns, report.reportedAt, report.reportedAt, reminder);
        const old = stored.find(t => t.sessionId === report.sessionId && t.reminder.id === reminder.id);
        await (Object.isUndefined(old) ? this.addAsync(next, transaction) : this.updateAsync(old.replacedBy(next, report.openedAt), transaction));
      }
      for (const old of stored)
        if (SessionReminders.isGone(old, report))
          await (old.isDroppedBy(report.openedAt, report.readyAt) && !report.removedIds.includes(old.reminder.id)
            ? this.updateAsync(old.missed(), transaction) : this.removeAsync(old.id, transaction));
    });
    this.changed();
  }

  public async holdAsync(chatId: string, teammateId: string | null): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const reminder of await this.listOfAsync(chatId, teammateId, transaction))
        await this.updateAsync(reminder.held(), transaction);
    });
  }

  public async updateAsync(reminder: SessionReminder, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.updateSessionReminder,
      [JSON.stringify(reminder.toJson()), new Date().toISOString(), reminder.id]));
  }

  public async moveOnAsync(reminder: SessionReminder, now: number, transaction?: SqlTransaction): Promise<void> {
    const next = reminder.nextRun(now);
    await (Object.isNull(next) ? this.removeAsync(reminder.id, transaction) : this.updateAsync(next, transaction));
  }

  public async keepMissedAsync(reminder: SessionReminder): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.removeAsync(reminder.id, transaction);
      await this.addAsync(reminder.missed(), transaction);
    });
    this.changed();
  }

  public async forgetAsync(chatId: string, teammateId: string | null, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteMemberReminders, [chatId, teammateId]));
  }

  public async removeAsync(id: string, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.deleteSessionReminder, [id]));
  }

  private static isGone(reminder: SessionReminder, report: ReminderReport): boolean {
    if (report.removedIds.includes(reminder.reminder.id))
      return reminder.sessionId === report.sessionId;
    return report.isWhole && reminder.isHeldBy(report.sessionId, report.openedAt) && !report.reminders.some(t => t.id === reminder.reminder.id);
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
