/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { DetailKind, Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IRestoreCallbacks } from "../../interfaces/i-restore-callbacks.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { ChatWake } from "../../models/chat-wake.js";
import { Guid } from "../../models/guid.js";
import type { PlacedMessage } from "../../models/placed-message.js";
import { SettledRestore } from "../../models/settled-restore.js";
import { ToldWake } from "../../models/told-wake.js";
import { Resources } from "../../resources.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import type { PermissionAsks } from "./permission-asks.js";
import { ReminderClock } from "./reminder-clock.js";
import type { SessionReminders } from "./session-reminders.js";
import type { WaitingSends } from "./waiting-sends.js";

export class RestoreSettlement {
  private readonly services: EngineServices;
  private readonly wakes: ChatWakes;
  private readonly reminders: SessionReminders;
  private readonly waitingSends: WaitingSends;
  private readonly permissions: PermissionAsks;
  private readonly timer: ITimer;
  private readonly callbacks: IRestoreCallbacks;

  public constructor(services: EngineServices, wakes: ChatWakes, reminders: SessionReminders, waitingSends: WaitingSends, permissions: PermissionAsks,
    timer: ITimer, callbacks: IRestoreCallbacks) {
    this.services = services;
    this.wakes = wakes;
    this.reminders = reminders;
    this.waitingSends = waitingSends;
    this.permissions = permissions;
    this.timer = timer;
    this.callbacks = callbacks;
  }

  public async settleAsync(restoredFrom: Date, transaction: SqlTransaction): Promise<SettledRestore> {
    const failure = Resources.formatWaitingMessageRestored(restoredFrom);
    const answers = await this.permissions.withdrawUnsentAsync(transaction);
    for (const { params } of answers)
      await this.waitingSends.keepUnsentAnswerAsync(params, failure, transaction);
    const waitingChatIds = await this.waitingSends.holdAllAsync(failure, transaction);
    const lines = [...await this.settleWakesAsync(restoredFrom, transaction), ...await this.settleRemindersAsync(restoredFrom, transaction)];
    return new SettledRestore(answers.map(t => t.approval), lines, waitingChatIds);
  }

  public async tellAsync(settled: SettledRestore): Promise<void> {
    for (const approval of settled.answers)
      this.services.events.publish(new Event(EventName.ApprovalUpdated, approval.toJson()));
    for (const line of settled.lines)
      this.services.places.tellInserted(line);
    for (const chatId of settled.waitingChatIds)
      await this.waitingSends.publishWaitingAsync(chatId);
  }

  private async settleWakesAsync(restoredFrom: Date, transaction: SqlTransaction): Promise<readonly PlacedMessage[]> {
    const lines: PlacedMessage[] = [];
    const open = [...await this.wakes.listAsync(ChatWakeState.Ready, transaction), ...await this.wakes.listAsync(ChatWakeState.Waiting, transaction)];
    for (const wake of open) {
      const told = await this.toldOfAsync(wake, transaction);
      if (!wake.isQuiet)
        lines.push(await this.insertLineAsync(wake, told, Resources.formatWakeRestored(restoredFrom), transaction));
      await this.wakes.updateAsync(wake.settled(ChatWakeState.Undeliverable, told.text, wake.hop, wake.turnsSoFar), transaction);
    }
    return lines;
  }

  private async settleRemindersAsync(restoredFrom: Date, transaction: SqlTransaction): Promise<readonly PlacedMessage[]> {
    const now = this.timer.now();
    const lines: PlacedMessage[] = [];
    for (const reminder of (await this.reminders.waitingAsync(transaction)).filter(t => t.dueAt <= now).toSorted((t, u) => t.dueAt - u.dueAt)) {
      const source = await this.services.messages.findAsync(reminder.sourceMessageId, transaction)
        ?? await this.services.messages.findAsync(reminder.setByMessageId, transaction);
      await this.reminders.moveOnAsync(reminder, now, transaction);
      if (Object.isNull(source))
        continue;
      const wake = ReminderClock.wakeOf(reminder, source.id, Resources.formatRestored(restoredFrom), now);
      const told = await this.toldOfAsync(wake, transaction);
      await this.wakes.addAsync(wake.settled(ChatWakeState.Undeliverable, told.text, wake.hop, reminder.turns), transaction);
      lines.push(await this.insertLineAsync(wake, told, null, transaction));
    }
    return lines;
  }

  private async toldOfAsync(wake: ChatWake, transaction: SqlTransaction): Promise<ToldWake> {
    if (wake.state === ChatWakeState.Ready && !Object.isNull(wake.text) && !Object.isNull(wake.view))
      return new ToldWake(wake.text, wake.kind === ChatWakeKind.Reply ? wake.view : { [ProtocolResources.wakeTaskField]: wake.view });
    const lost = await this.callbacks.lostOfAsync(wake, transaction);
    const view = wake.kind === ChatWakeKind.Reply ? { [ProtocolResources.wakeChatField]: wake.watchedChatId, [ProtocolResources.wakeRepliesField]: [] }
      : Object.isNull(wake.view) ? {} : { [ProtocolResources.wakeTaskField]: wake.view };
    return new ToldWake(lost.text, { ...view, [ProtocolResources.wakeEndField]: lost.end });
  }

  private async insertLineAsync(wake: ChatWake, told: ToldWake, note: string | null, transaction: SqlTransaction): Promise<PlacedMessage> {
    const now = new Date(this.timer.now()).toISOString();
    const sender = await this.callbacks.wakeSenderOfAsync(wake, transaction);
    const text = new MessageDetail(0, DetailKind.Text, told.text, {
      source: ProtocolResources.chatWakeSource, [Resources.wakeIdField]: wake.id, [Resources.wakeSourceMessageField]: wake.sourceMessageId, ...told.view
    }, now);
    const details = Object.isNull(note) ? [text] : [text, new MessageDetail(1, DetailKind.Note, note, null, now)];
    const id = Guid.createVersion7().toString();
    return this.services.places.insertAsync(wake.chatId, sequence => new Message(id, wake.chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      details, null, now, null, now, [], null, null, [], sender), transaction);
  }
}
