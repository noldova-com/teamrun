/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type Chat, ChatMemberParams, type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IReminderCallbacks } from "../../interfaces/i-reminder-callbacks.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { ChatWake } from "../../models/chat-wake.js";
import { Guid } from "../../models/guid.js";
import { ReplyProvenance } from "../../models/reply-provenance.js";
import { ReplyStep } from "../../models/reply-step.js";
import { ReplyWork } from "../../models/reply-work.js";
import type { SessionReminder } from "../../models/session-reminder.js";
import { Resources } from "../../resources.js";
import { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";
import type { SessionReminders } from "./session-reminders.js";
import type { TurnState } from "./turn-state.js";

export class ReminderClock {
  private readonly services: EngineServices;
  private readonly state: TurnState;
  private readonly callbacks: IEngineCallbacks;
  private readonly reminders: SessionReminders;
  private readonly wakes: ChatWakes;
  private readonly replyHops: Map<string, Map<string, ReplyStep>>;
  private readonly timer: ITimer;
  private readonly own: IReminderCallbacks;
  private readonly tried: Map<string, number> = new Map();
  private readonly stopped: AbortController = new AbortController();
  private running: Promise<void> | null = null;

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, reminders: SessionReminders, wakes: ChatWakes,
    replyHops: Map<string, Map<string, ReplyStep>>, timer: ITimer, own: IReminderCallbacks) {
    this.services = services;
    this.state = state;
    this.callbacks = callbacks;
    this.reminders = reminders;
    this.wakes = wakes;
    this.replyHops = replyHops;
    this.timer = timer;
    this.own = own;
  }

  public start(): void {
    if (this.stopped.signal.aborted || !Object.isNull(this.running))
      return;
    this.running = this.runAsync().finally(() => {
      this.running = null;
    });
  }

  public async stopAsync(): Promise<void> {
    this.stopped.abort();
    await this.running;
  }

  private async runAsync(): Promise<void> {
    while (!this.stopped.signal.aborted) {
      try {
        if (!await this.checkAsync())
          return;
      }
      catch (error) {
        this.services.log?.write(Resources.formatRemindersNotChecked(Resources.formatFailureKind(error)));
      }
      await this.waitAsync(Resources.reminderCheckInterval);
    }
  }

  private async waitAsync(time: number): Promise<void> {
    if (!this.stopped.signal.aborted)
      await this.timer.delayAsync(time, this.stopped.signal).catch(() => undefined);
  }

  private async checkAsync(): Promise<boolean> {
    const reminders = await this.reminders.listAsync();
    for (const chatId of new Set(reminders.map(t => t.chatId)))
      try {
        while (await this.startOneAsync(chatId))
          await Promise.race([this.own.whenIdleAsync(chatId), this.waitAsync(Resources.reminderChatWait)]);
      }
      catch (error) {
        this.services.log?.write(Resources.formatRemindersNotChecked(Resources.formatFailureKind(error)));
      }
    return reminders.length > 0;
  }

  private async startOneAsync(chatId: string): Promise<boolean> {
    for (const reminder of (await this.reminders.listAsync()).filter(t => t.chatId === chatId).toSorted((t, u) => t.dueAt - u.dueAt))
      if (await this.checkOneAsync(reminder))
        return true;
    return false;
  }

  private async checkOneAsync(reminder: SessionReminder): Promise<boolean> {
    const now = this.timer.now();
    if (this.stopped.signal.aborted || this.state.agentStops.isStopped || now < reminder.dueAt - Resources.reminderLead)
      return false;
    const source = await this.services.messages.findAsync(reminder.sourceMessageId) ?? await this.services.messages.findAsync(reminder.setByMessageId);
    if (Object.isNull(source) || reminder.isExpired(now)) {
      await this.reminders.removeAsync(reminder.id);
      return false;
    }
    const openedAt = this.services.registry.get(reminder.kind).sessionOpenedAt?.(reminder.sessionId) ?? null;
    if (!Object.isNull(openedAt) && reminder.isHeldBy(reminder.sessionId, openedAt))
      return false;
    const refusal = reminder.isHeld ? Resources.reminderReplyStopped : await this.isProviderOffAsync(source) ? Resources.reminderProviderOff : null;
    const isKept = !reminder.isMissed && reminder.reminder.isRestored && await this.sessionOfAsync(reminder, source) === reminder.sessionId;
    if (now < reminder.dueAt + Resources.reminderLateness && !reminder.isMissed) {
      if (isKept && Object.isNull(refusal) && now < reminder.dueAt && this.tried.get(reminder.id) !== reminder.dueAt
        && await this.callbacks.isIdleAsync(reminder.chatId)) {
        this.tried.set(reminder.id, reminder.dueAt);
        await this.openAsync(reminder, source);
      }
      return false;
    }
    if (reminder.reminder.repeats && isKept) {
      if (!await this.callbacks.isIdleAsync(reminder.chatId))
        return false;
      await this.moveOnAsync(reminder, now);
      if (Object.isNull(refusal))
        await this.openAsync(reminder, source);
      return false;
    }
    if (reminder.reminder.repeats && !Object.isNull(refusal)) {
      await this.moveOnAsync(reminder, now);
      return false;
    }
    return await this.deliverAsync(reminder, source.id, refusal, now);
  }

  private async sessionOfAsync(reminder: SessionReminder, source: Message): Promise<string | null> {
    if (!Object.isNull(reminder.teammateId))
      return (await this.services.chats.findMemberAsync(new ChatMemberParams(reminder.chatId, reminder.teammateId)))?.nativeSessionId ?? null;
    return (await this.callbacks.requireChatAsync(reminder.chatId)).sessionReset ? null
      : await this.services.messages.findResumableSessionAsync(reminder.chatId, reminder.kind, ReplyProvenance.of(source).providerId);
  }

  private async isProviderOffAsync(source: Message): Promise<boolean> {
    const provenance = ReplyProvenance.of(source);
    const provider = Object.isNull(provenance.providerId) ? await this.services.providers.findUsualAsync(provenance.requested.kind)
      : await this.services.providers.findAsync(provenance.providerId);
    return provider?.enabled === false;
  }

  private async moveOnAsync(reminder: SessionReminder, now: number, transaction?: SqlTransaction): Promise<void> {
    const next = reminder.nextRun(now);
    await (Object.isNull(next) ? this.reminders.removeAsync(reminder.id, transaction) : this.reminders.updateAsync(next, transaction));
  }

  private async deliverAsync(reminder: SessionReminder, sourceId: string, refusal: string | null, now: number): Promise<boolean> {
    const at = new Date(now);
    const { prompt } = reminder.reminder;
    const text = Object.isNull(refusal) ? Resources.formatReminderWake(reminder.dueAt, prompt, at)
      : Resources.formatReminderShown(reminder.dueAt, prompt, refusal, at);
    const waiting = new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Reminder, reminder.chatId, sourceId, reminder.chatId,
      [reminder.id], ChatWakeState.Waiting, text, reminder.hop, at.toISOString(),
      ChatWakes.taskViewOf(ProtocolResources.wakeReminderTask, Resources.formatReminderTime(reminder.dueAt, at), refusal, prompt));
    const ready = waiting.settled(ChatWakeState.Ready, text, reminder.hop, reminder.turns);
    await this.services.context.database.connection.runInTransactionAsync(async transaction => {
      await this.moveOnAsync(reminder, now, transaction);
      await this.wakes.addAsync(waiting, transaction);
      if (Object.isNull(refusal))
        await this.wakes.updateAsync(ready, transaction);
    });
    await this.callbacks.settleSafelyAsync(reminder.chatId, () => Object.isNull(refusal) ? this.callbacks.sendWakesAsync(reminder.chatId)
      : this.own.showAsync(ready, text));
    return Object.isNull(refusal);
  }

  private async openAsync(reminder: SessionReminder, source: Message): Promise<void> {
    try {
      const chat = await this.callbacks.requireChatAsync(reminder.chatId);
      await this.openInAsync(chat, reminder, source);
    }
    catch (error) {
      this.services.log?.write(Resources.formatReminderSessionNotOpened(reminder.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async openInAsync(chat: Chat, reminder: SessionReminder, source: Message): Promise<void> {
    const provenance = ReplyProvenance.of(source);
    const folder = await this.callbacks.findWorkFolderAsync(chat, true);
    if (Object.isNull(folder))
      return;
    const provider = await this.callbacks.findProviderAsync(provenance.providerId);
    const teammate = Object.isNull(source.teammateId) ? null : await this.services.teammates.findAsync(source.teammateId);
    const requested = (await this.callbacks.wakeRequestedAsync(source, provenance.requested))
      .withPlanFirst(await this.callbacks.plansFirstAsync(chat.id, reminder.kind, source.teammateId));
    const steps = this.replyHops.get(chat.id) ?? new Map<string, ReplyStep>();
    if (!steps.has(source.id))
      this.replyHops.set(chat.id, steps.set(source.id, new ReplyStep(reminder.hop, reminder.turns)));
    const item = new ReplyWork(source, provider, teammate?.role ?? null, source, reminder.hop, null, null, null, reminder.turns);
    const cancel = (): void => item.run.cancel();
    this.stopped.signal.addEventListener(Resources.abortEvent, cancel, { once: true });
    try {
      await this.own.openSessionAsync(item, folder, requested, reminder);
    }
    finally {
      this.stopped.signal.removeEventListener(Resources.abortEvent, cancel);
    }
  }
}
