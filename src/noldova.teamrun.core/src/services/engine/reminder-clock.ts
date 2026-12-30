/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Chat, ChatMemberParams, type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { SessionOpening } from "../../enums/session-opening.js";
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
import type { ReplyAccounts } from "./reply-accounts.js";
import type { SessionReminders } from "./session-reminders.js";
import type { TurnState } from "./turn-state.js";

export class ReminderClock {
  private readonly services: EngineServices;
  private readonly state: TurnState;
  private readonly callbacks: IEngineCallbacks;
  private readonly reminders: SessionReminders;
  private readonly wakes: ChatWakes;
  private readonly accounts: ReplyAccounts;
  private readonly replyHops: Map<string, Map<string, ReplyStep>>;
  private readonly timer: ITimer;
  private readonly own: IReminderCallbacks;
  private readonly tried: Map<string, number> = new Map();
  private readonly opened: Map<string, number> = new Map();
  private readonly following: Map<string, Promise<void>> = new Map();
  private readonly stopped: AbortController = new AbortController();
  private running: Promise<void> | null = null;

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, reminders: SessionReminders, wakes: ChatWakes,
    accounts: ReplyAccounts, replyHops: Map<string, Map<string, ReplyStep>>, timer: ITimer, own: IReminderCallbacks) {
    this.services = services;
    this.state = state;
    this.callbacks = callbacks;
    this.reminders = reminders;
    this.wakes = wakes;
    this.accounts = accounts;
    this.replyHops = replyHops;
    this.timer = timer;
    this.own = own;
  }

  public static wakeOf(reminder: SessionReminder, sourceId: string, refusal: string | null, now: number): ChatWake {
    return new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Reminder, reminder.chatId, sourceId, reminder.chatId,
      [reminder.id], ChatWakeState.Waiting, ReminderClock.textOf(reminder, refusal, now), reminder.hop, new Date(now).toISOString(),
      { ...ChatWakes.taskViewOf(ProtocolResources.wakeReminderTask, new Date(reminder.dueAt).toISOString(), refusal, reminder.reminder.prompt),
        ...ChatWakes.startedByOf(sourceId, [reminder.setByMessageId]) });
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
      await this.waitAsync(Resources.reminderCheckInterval, [...this.following.values()]);
    }
  }

  private async waitAsync(time: number, others: readonly Promise<void>[]): Promise<void> {
    const settled = new AbortController();
    if (!this.stopped.signal.aborted)
      await Promise.race([this.timer.delayAsync(time, AbortSignal.any([this.stopped.signal, settled.signal])).catch(() => undefined), ...others]);
    settled.abort();
  }

  private follow(chatId: string): void {
    this.following.set(chatId, this.waitAsync(Resources.reminderChatWait, [this.own.whenIdleAsync(chatId)]).then(() => {
      this.following.delete(chatId);
    }));
  }

  private async checkAsync(): Promise<boolean> {
    const reminders = await this.reminders.waitingAsync();
    for (const chatId of new Set(reminders.map(t => t.chatId)))
      try {
        if (await this.startOneAsync(chatId))
          this.follow(chatId);
      }
      catch (error) {
        this.services.log?.write(Resources.formatRemindersNotChecked(Resources.formatFailureKind(error)));
      }
    return reminders.length > 0;
  }

  private async startOneAsync(chatId: string): Promise<boolean> {
    for (const reminder of (await this.reminders.waitingAsync()).filter(t => t.chatId === chatId).toSorted((t, u) => t.dueAt - u.dueAt))
      if (await this.checkOneAsync(reminder))
        return true;
    return false;
  }

  private async checkOneAsync(reminder: SessionReminder): Promise<boolean> {
    const now = this.timer.now();
    if (this.stopped.signal.aborted || this.state.agentStops.isStopped || now < reminder.dueAt - Resources.reminderLead)
      return false;
    if (await this.callbacks.isHeldAsync(reminder.chatId) || Object.isNull(reminder.teammateId))
      return false;
    const source = await this.sourceOfAsync(reminder);
    const openedAt = this.openedAtOf(reminder);
    if (Object.isNull(source)) {
      await this.reminders.removeAsync(reminder.id);
      await this.reminders.tellAsync(reminder.chatId);
      return false;
    }
    if (!Object.isNull(openedAt) && reminder.isAwaitedFrom(reminder.sessionId, openedAt, now))
      return false;
    const isOff = await this.isProviderOffAsync(source);
    const refusal = reminder.isHeld ? Resources.reminderReplyStopped : isOff && !await this.canGoOnAsync(reminder, source) ? Resources.reminderProviderOff : null;
    const isKept = !reminder.isMissed && !reminder.isLeft && !reminder.isExpired && reminder.reminder.isRestored
      && await this.sessionOfAsync(reminder) === reminder.sessionId;
    const canOpen = isKept && !isOff && Object.isNull(openedAt) && this.tried.get(reminder.id) !== reminder.dueAt;
    if (now < reminder.dueAt + Resources.reminderLateness && !reminder.isMissed) {
      if (canOpen && Object.isNull(refusal) && now < reminder.dueAt)
        await this.openAsync(reminder, source);
      return false;
    }
    if (!Object.isNull(refusal)) {
      if (reminder.reminder.repeats)
        await this.reminders.passOverAsync(reminder, now);
      else
        await this.deliverAsync(reminder, source.id, refusal, now);
      return false;
    }
    if (this.isBlocked(reminder, now) || (reminder.reminder.repeats && canOpen
      && (!await this.openAsync(reminder, source) || !Object.isNull(this.openedAtOf(reminder)))))
      return false;
    if (Object.isNull(openedAt) && this.opened.get(reminder.id) === reminder.dueAt)
      this.noteUnopened(reminder, SessionOpening.Ended);
    const isDelivered = await this.deliverAsync(reminder, source.id, null, now);
    this.tried.delete(reminder.id);
    this.opened.delete(reminder.id);
    return isDelivered;
  }

  private async sourceOfAsync(reminder: SessionReminder): Promise<Message | null> {
    const source = await this.services.messages.findAsync(reminder.sourceMessageId) ?? await this.services.messages.findAsync(reminder.setByMessageId);
    return Object.isNull(source) ? null : this.callbacks.answeredAsync(source);
  }

  private isBlocked(reminder: SessionReminder, now: number): boolean {
    const isLate = reminder.isMissed || now >= reminder.dueAt + Resources.reminderLateAfter;
    return isLate ? this.following.size > 0 : this.following.has(reminder.chatId);
  }

  private openedAtOf(reminder: SessionReminder): number | null {
    return this.services.registry.get(reminder.kind).sessionOpenedAt?.(reminder.sessionId) ?? null;
  }

  private async sessionOfAsync(reminder: SessionReminder): Promise<string | null> {
    const { organizationChat } = await this.callbacks.requireChatAsync(reminder.chatId);
    if (Object.isNull(reminder.teammateId) || (!Object.isNull(organizationChat) && organizationChat.teammateId !== reminder.teammateId))
      return null;
    return (await this.services.chats.findMemberAsync(new ChatMemberParams(reminder.chatId, reminder.teammateId)))?.nativeSessionId ?? null;
  }

  private async isProviderOffAsync(source: Message): Promise<boolean> {
    const provenance = ReplyProvenance.of(source);
    const provider = Object.isNull(provenance.providerId) ? await this.services.providers.findUsualAsync(provenance.requested.kind)
      : await this.services.providers.findAsync(provenance.providerId);
    return provider?.enabled === false;
  }

  private async canGoOnAsync(reminder: SessionReminder, source: Message): Promise<boolean> {
    const teammate = await this.services.teammates.findAsync(source.teammateId);
    const limit = await this.callbacks.answerLimitAsync(source, undefined, [reminder.setByMessageId]);
    return !Object.isNull(teammate) && (await this.accounts.nextInAsync(teammate, source.chatId, limit)).canReply;
  }

  private async deliverAsync(reminder: SessionReminder, sourceId: string, refusal: string | null, now: number): Promise<boolean> {
    const text = ReminderClock.textOf(reminder, refusal, now);
    const waiting = ReminderClock.wakeOf(reminder, sourceId, refusal, now);
    const ready = waiting.settled(ChatWakeState.Ready, text, reminder.hop, reminder.turns);
    const isUnchanged = await this.services.context.database.connection.runInTransactionAsync(async transaction => {
      if (!await this.reminders.isUnchangedAsync(reminder, transaction))
        return false;
      await this.reminders.moveOnAsync(reminder, now, transaction, Object.isNull(refusal));
      await this.wakes.addAsync(waiting, transaction);
      if (Object.isNull(refusal))
        await this.wakes.updateAsync(ready, transaction);
      return true;
    });
    if (!isUnchanged)
      return false;
    await this.reminders.tellAsync(reminder.chatId);
    await this.callbacks.settleSafelyAsync(reminder.chatId, () => Object.isNull(refusal) ? this.callbacks.sendWakesAsync(reminder.chatId)
      : this.own.showAsync(ready, text));
    return true;
  }

  public static textOf(reminder: SessionReminder, refusal: string | null, now: number): string {
    const { prompt } = reminder.reminder;
    return Object.isNull(refusal) ? Resources.formatReminderWake(reminder.dueAt, prompt, new Date(now))
      : Resources.formatReminderShown(reminder.dueAt, prompt, refusal, new Date(now));
  }

  private async openAsync(reminder: SessionReminder, source: Message): Promise<boolean> {
    if (!await this.callbacks.isIdleAsync(reminder.chatId))
      return false;
    try {
      const opening = await this.openInAsync(await this.callbacks.requireChatAsync(reminder.chatId), reminder, source);
      if (opening === SessionOpening.Busy || this.stopped.signal.aborted)
        return false;
      if (opening === SessionOpening.Opened && !Object.isNull(this.openedAtOf(reminder)))
        this.opened.set(reminder.id, reminder.dueAt);
      else
        this.noteUnopened(reminder, opening === SessionOpening.Opened ? SessionOpening.Ended : opening);
    }
    catch (error) {
      this.services.log?.write(Resources.formatReminderSessionNotOpened(reminder.chatId, Resources.formatFailureKind(error)));
    }
    this.tried.set(reminder.id, reminder.dueAt);
    return !this.stopped.signal.aborted;
  }

  private noteUnopened(reminder: SessionReminder, opening: SessionOpening): void {
    const reason = Resources.unopenedSessions.get(opening);
    if (!Object.isUndefined(reason))
      this.services.log?.write(Resources.formatReminderSessionNotOpened(reminder.chatId, reason));
  }

  private async openInAsync(chat: Chat, reminder: SessionReminder, source: Message): Promise<SessionOpening> {
    const provenance = ReplyProvenance.of(source);
    const folder = await this.callbacks.findWorkFolderAsync(chat, true);
    if (Object.isNull(folder))
      return SessionOpening.FolderMissing;
    const provider = await this.callbacks.findProviderAsync(provenance.providerId);
    const teammate = await this.services.teammates.findAsync(source.teammateId);
    const requested = (await this.callbacks.wakeRequestedAsync(source, provenance.requested, [reminder.setByMessageId]))
      .withPlanFirst(await this.callbacks.plansFirstAsync(chat.id, reminder.kind, source.teammateId));
    const steps = this.replyHops.get(chat.id) ?? new Map<string, ReplyStep>();
    if (!steps.has(source.id))
      this.replyHops.set(chat.id, steps.set(source.id, new ReplyStep(reminder.hop, reminder.turns)));
    const item = new ReplyWork(source, provider, teammate?.role ?? null, source, reminder.hop, null, null, null, reminder.turns);
    const cancel = (): void => item.run.cancel();
    this.stopped.signal.addEventListener(Resources.abortEvent, cancel, { once: true });
    try {
      return await this.own.openSessionAsync(item, folder, requested, reminder);
    }
    finally {
      this.stopped.signal.removeEventListener(Resources.abortEvent, cancel);
    }
  }
}
