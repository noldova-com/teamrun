/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type AccountOrder, AuthStatus, type ChatMember, ChatMemberParams, ChatMemberSettings, Event, EventName, type Message, MessageAuthor, type Provider,
  RequestedSettings, type Teammate, TeammateFallback, type WrittenTime } from "@noldova/teamrun.protocol";

import { SessionCarry } from "../../enums/session-carry.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ISecretWait } from "../../interfaces/i-secret-wait.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import { CarriedSession } from "../../models/carried-session.js";
import { FullAccounts } from "../../models/full-accounts.js";
import { MoveNote } from "../../models/move-note.js";
import { MovedSettings } from "../../models/moved-settings.js";
import { NextSettings } from "../../models/next-settings.js";
import { PlacedReply } from "../../models/placed-reply.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { SustainChoice } from "../../models/sustain-choice.js";
import { SustainedSettings } from "../../models/sustained-settings.js";
import { TimedText } from "../../models/timed-text.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { SecretWaitNotice } from "../secret-wait-notice.js";
import { SecretWait } from "../secret-wait.js";
import { ChatSummary } from "../sustain/chat-summary.js";
import { HandoverNote } from "../sustain/handover-note.js";
import type { HandoverPrompt } from "../sustain/handover-prompt.js";
import type { HandoverSummaries } from "../sustain/handover-summaries.js";
import type { SustainAttempts } from "../sustain/sustain-attempts.js";
import type { AccountOrders } from "../sustain/account-orders.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { ChatWakes } from "./chat-wakes.js";
import { EarlyNotes } from "./early-notes.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyAccounts } from "./reply-accounts.js";
import type { KeptSessions } from "./kept-sessions.js";
import { ParticipantContext } from "./participant-context.js";
import { ReplyOrigins } from "./reply-origins.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { ReplyRun } from "./reply-run.js";
import type { TurnState } from "./turn-state.js";

export class ReplySustain {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly places: ReplyPlaces;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly timer: ITimer;
  private readonly planUsage: IPlanUsageService | null;
  private readonly attempts: SustainAttempts;
  private readonly summaries: HandoverSummaries;
  private readonly sustain: SustainRouter;
  private readonly accounts: ReplyAccounts;
  private readonly orders: AccountOrders;
  private readonly keptSessions: KeptSessions;
  private readonly wakes: ChatWakes;
  private readonly startedRequestedAsync: IEngineCallbacks["startedRequestedAsync"];
  private readonly teammateSettingsOfAsync: IEngineCallbacks["teammateSettingsOfAsync"];
  private readonly chatModeOfAsync: IEngineCallbacks["chatModeOfAsync"];
  private readonly unkeptFallbacksAsync: IEngineCallbacks["unkeptFallbacksAsync"];
  private readonly answerLimitAsync: IEngineCallbacks["answerLimitAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly offeredOnAsync: IEngineCallbacks["offeredOnAsync"];
  private readonly windowOnAsync: IEngineCallbacks["windowOnAsync"];
  private readonly prepareTeammateReplyAsync: IEngineCallbacks["prepareTeammateReplyAsync"];

  public constructor(services: EngineServices, state: TurnState, timer: ITimer, planUsage: IPlanUsageService | null,
    attempts: SustainAttempts, summaries: HandoverSummaries, sustain: SustainRouter, accounts: ReplyAccounts, orders: AccountOrders,
    keptSessions: KeptSessions, wakes: ChatWakes, callbacks: IEngineCallbacks) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.places = services.places;
    this.state = state;
    this.timer = timer;
    this.planUsage = planUsage;
    this.attempts = attempts;
    this.summaries = summaries;
    this.sustain = sustain;
    this.accounts = accounts;
    this.orders = orders;
    this.keptSessions = keptSessions;
    this.wakes = wakes;
    this.startedRequestedAsync = callbacks.startedRequestedAsync;
    this.teammateSettingsOfAsync = callbacks.teammateSettingsOfAsync;
    this.chatModeOfAsync = callbacks.chatModeOfAsync;
    this.unkeptFallbacksAsync = callbacks.unkeptFallbacksAsync;
    this.answerLimitAsync = callbacks.answerLimitAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.offeredOnAsync = callbacks.offeredOnAsync;
    this.windowOnAsync = callbacks.windowOnAsync;
    this.prepareTeammateReplyAsync = callbacks.prepareTeammateReplyAsync;
  }

  private async chosenAsync(item: ReplyWork): Promise<SustainChoice | null> {
    const reply = item.message;
    const teammate = await this.teammates.findAsync(reply.teammateId);
    if (Object.isNull(teammate) || !(await this.followingAsync(teammate, reply.chatId)).sustain && Object.isNull(await this.renewedOfAsync(item, teammate)))
      return null;
    const prepared = await this.preparedOfAsync(item, teammate);
    const limit = await this.answerLimitAsync(reply);
    const tried = await this.attempts.triedAsync(item.chain, teammate.id);
    const choice = await this.choiceOfAsync(teammate, prepared, reply.chatId, limit, tried);
    return await this.staysOnAsync(choice, reply.chatId) || !await this.renewUsageAsync(choice.teammate) ? choice
      : this.choiceOfAsync(teammate, prepared, reply.chatId, limit, tried);
  }

  private async claimedAsync(item: ReplyWork): Promise<SustainChoice | null> {
    const { chatId, teammateId } = item.message;
    for (;;) {
      const called = await this.teammates.findAsync(teammateId);
      const order = Object.isNull(called) ? null : await this.orders.followedByAsync(await this.chats.teammateInAsync(called, chatId));
      const choice = await this.chosenAsync(item);
      if (Object.isNull(choice) || Object.isNull(order) || await this.claimAsync(choice, order, chatId))
        return choice;
    }
  }

  private async claimAsync({ teammate, entry }: SustainChoice, order: AccountOrder, chatId: string): Promise<boolean> {
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id));
    return await this.sustain.isPinnedAsync(teammate, member, entry) || !await this.sustain.hasRoomAsync(entry)
      || this.moveOrderAsync(teammate, order, entry);
  }

  private async moveOrderAsync(teammate: Teammate, order: AccountOrder, to: TeammateFallback): Promise<boolean> {
    const { kind, inUse } = order;
    if (inUse === to.providerId || !order.accounts.includes(to.providerId) || teammate.passedOver.includes(to.providerId)
      || !Object.isNull(inUse) && await this.sustain.hasRoomAsync(new TeammateFallback(inUse, to.model)))
      return true;
    const isMoved = await this.orders.moveOnAsync(kind, inUse, to.providerId);
    if (isMoved)
      this.events.publish(new Event(EventName.StateInvalidated, null));
    return isMoved;
  }

  private async staysOnAsync({ teammate, entry }: SustainChoice, chatId: string): Promise<boolean> {
    const current = await this.sustain.currentOfAsync(teammate, await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id)));
    return entry.providerId === current || (await this.sustain.accountOfAsync(entry)).key === current;
  }

  private async renewUsageAsync(teammate: Teammate): Promise<boolean> {
    return teammate.takeOvers.length > 0
      && await this.planUsage?.renewAsync([teammate.providerId, ...teammate.takeOvers.map(t => t.providerId)]) === true;
  }

  private async preparedOfAsync(item: ReplyWork, teammate: Teammate): Promise<RequestedSettings> {
    return this.offeredHereAsync(await this.chats.teammateInAsync(teammate, item.message.chatId),
      await this.renewedOfAsync(item, teammate) ?? item.provenance.requested);
  }

  public async offeredHereAsync(teammate: Teammate, requested: RequestedSettings): Promise<RequestedSettings> {
    const wanted = new ChatMemberSettings(requested.model, requested.effort, requested.speed);
    const offered = await this.offeredOnOwnAsync(teammate, wanted);
    if (offered === wanted)
      return requested;
    const { model, effort, speed } = offered ?? ReplySustain.standingOf(teammate);
    return new RequestedSettings(requested.kind, model, effort, speed, requested.mode, requested.planFirst,
      Object.isNull(offered) ? teammate.contextWindow : requested.contextWindow);
  }

  private async offeredOnOwnAsync(teammate: Teammate, wanted: ChatMemberSettings): Promise<ChatMemberSettings | null> {
    const { model, effort, speed } = ReplySustain.standingOf(teammate);
    const isOwn = wanted.model === model && wanted.effort === effort && wanted.speed === speed;
    const provider = isOwn ? null : await this.providers.findAsync(teammate.providerId);
    return Object.isNull(provider) ? wanted : this.offeredOnAsync(provider, wanted);
  }

  private static standingOf(teammate: Teammate): ChatMemberSettings {
    return Object.isNull(teammate.ownEntry) ? teammate.settingsWith(null) : new ChatMemberSettings(null, null);
  }

  private async followingAsync(called: Teammate, chatId: string): Promise<Teammate> {
    return this.orders.followingAsync(await this.chats.teammateInAsync(called, chatId));
  }

  private async renewedOfAsync(item: ReplyWork, chosen: Teammate): Promise<RequestedSettings | null> {
    const { chatId } = item.message;
    const { providerId } = item.provenance;
    if (Object.isNull(providerId) || !Object.isNull(await this.providers.findAsync(providerId)))
      return null;
    const teammate = await this.chats.teammateInAsync(chosen, chatId);
    const provider = await this.providers.findAsync(teammate.providerId);
    return Object.isNull(provider) ? null
      : (await this.teammateSettingsOfAsync(teammate, provider.kind, chatId, await this.answerLimitAsync(item.message)))
        .withPlanFirst(await this.plansFirstAsync(chatId, provider.kind, teammate.id));
  }

  private async startedOfAsync(item: ReplyWork, choice: SustainChoice | null): Promise<RequestedSettings> {
    if (!Object.isNull(choice))
      return this.offeredHereAsync(choice.teammate, await this.renewedOfAsync(item, choice.teammate) ?? await this.startedRequestedAsync(item.message));
    const started = await this.startedRequestedAsync(item.message);
    const teammate = await this.teammates.findAsync(item.message.teammateId);
    if (Object.isNull(teammate) || !item.isChosenHere)
      return started;
    return this.offeredHereAsync(teammate.inChat(new ChatMemberSettings(null, null, null, item.provenance.providerId)), started);
  }

  private async choiceOfAsync(chosen: Teammate, prepared: RequestedSettings, chatId: string, limit: AnswerLimit,
    tried: Iterable<string>): Promise<SustainChoice> {
    return this.accounts.choiceInAsync(chosen, chatId, limit, new ChatMemberSettings(prepared.model, prepared.effort), tried);
  }

  public async turnedOffAsync(item: ReplyWork): Promise<Provider | null> {
    const { providerId, requested } = item.provenance;
    const prepared = Object.isNull(providerId) ? await this.providers.findUsualAsync(requested.kind) : await this.providers.findAsync(providerId);
    if (prepared?.enabled === true)
      return null;
    const choice = await this.chosenAsync(item);
    if (Object.isNull(choice))
      return prepared;
    const stopped = prepared ?? await this.providers.findAsync(choice.own.providerId);
    return stopped?.enabled === false && !(await this.accounts.accountOfAsync(choice)).canReply ? stopped : null;
  }

  public async nextOfKindAsync(called: Teammate, chosen: ChatMemberSettings, chatId: string): Promise<TeammateFallback | null> {
    const teammate = await this.orders.followingAsync(called);
    if (!teammate.sustain)
      return null;
    const { model, effort } = await this.offeredOnOwnAsync(teammate, teammate.settingsWith(chosen)) ?? ReplySustain.standingOf(teammate);
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id));
    const { own, entry } = await this.accounts.chooseInAsync(teammate, new TeammateFallback(teammate.providerId, model, effort), member, chatId, AnswerLimit.none, []);
    const [there, next] = [await this.providers.findAsync(own.providerId), await this.providers.findAsync(entry.providerId)];
    return own.providerId === entry.providerId || there?.kind !== next?.kind ? null : entry;
  }

  private async fallbackSettingsAsync(
    teammate: Teammate, entry: TeammateFallback, provider: Provider, chatId: string, limit: AnswerLimit
  ): Promise<NextSettings> {
    const { kind } = provider;
    const mode = await this.chatModeOfAsync(teammate, kind, chatId, limit);
    const held = await this.heldOnAsync(teammate, entry, provider, chatId);
    const { model, effort, speed } = held ?? new ChatMemberSettings(entry.model, entry.effort);
    const chooser = await this.windowChooserAsync(teammate.id, chatId, !Object.isNull(held));
    const window = Object.isNull(chooser) ? null : await this.windowOnAsync(chooser, provider, model);
    const requested = new RequestedSettings(kind, model, effort, speed, mode, false, window);
    return new NextSettings(provider.id, requested.withPlanFirst(await this.plansFirstAsync(chatId, kind, teammate.id)), true, !Object.isNull(held));
  }

  private async windowChooserAsync(teammateId: string, chatId: string, isHeld: boolean): Promise<Teammate | null> {
    const teammate = await this.teammates.findAsync(teammateId);
    const picked = isHeld ? (await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammateId)))?.settings?.model ?? null : null;
    return Object.isNull(picked) || picked === teammate?.model ? teammate : null;
  }

  private async heldOnAsync(teammate: Teammate, entry: TeammateFallback, provider: Provider, chatId: string): Promise<ChatMemberSettings | null> {
    const chosen = (await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id)))?.settings ?? null;
    const there = teammate.inChat(chosen);
    if (Object.isNull(chosen) || (await this.providers.findAsync(there.providerId))?.kind !== provider.kind)
      return null;
    const wanted = Object.isNull(chosen.model) ? chosen.filledFrom(new ChatMemberSettings(entry.model, entry.effort)) : there.settingsWith(chosen);
    return await this.sustain.sharesLimitsAsync(entry, new TeammateFallback(entry.providerId, wanted.model)) ? this.offeredOnAsync(provider, wanted) : null;
  }

  public async nextFallbackAsync(teammate: Teammate, prepared: RequestedSettings, chatId: string): Promise<NextSettings | null> {
    const { own, entry } = await this.choiceOfAsync(teammate, prepared, chatId, AnswerLimit.none, []);
    const provider = entry === own ? null : await this.providers.findAsync(entry.providerId);
    return Object.isNull(provider) ? null
      : this.fallbackSettingsAsync(teammate, entry, provider, chatId, AnswerLimit.none);
  }

  private async sustainedAsync(item: ReplyWork, choice: SustainChoice | null, carry: SessionCarry | null,
    isKept: boolean = false): Promise<SustainedSettings | null> {
    if (Object.isNull(choice))
      return null;
    const { teammate, own, entry } = choice;
    const reply = item.message;
    const ran = item.continued?.provenance ?? null;
    const session = ReplySustain.sessionOf(carry, isKept);
    const provider = await this.providers.findAsync(entry.providerId);
    const member = await this.chats.findMemberAsync(new ChatMemberParams(reply.chatId, teammate.id));
    const from = Object.isNull(member) || Object.isNull(member.nativeSessionId) ? null : member.sessionProviderId ?? teammate.providerId;
    if (!Object.isNull(provider))
      item.moveTo(provider);
    if (Object.isNull(provider) || (entry === own && Object.isNull(ran) && (Object.isNull(from) || from === own.providerId)))
      return null;
    const requested = entry === own ? await this.startedOfAsync(item, choice)
      : (await this.fallbackSettingsAsync(teammate, entry, provider, reply.chatId, await this.answerLimitAsync(reply))).requested;
    const left = await this.providers.findAsync(ran?.providerId ?? from ?? own.providerId);
    const listed = entry === own ? null : entry;
    if (!Object.isNull(ran))
      return new SustainedSettings(requested, Object.isNull(left) ? null
        : await this.orderNoteAsync(teammate, member, left, ran.requested.model, provider, session)
          ?? await this.moveNoteAsync(teammate, left, ran.requested.model, provider, entry, session, Resources.sustainLimitReached), listed);
    const isAllOut = await this.sustain.isOutAsync(teammate,
      await this.unkeptFallbacksAsync(teammate, reply.chatId, await this.answerLimitAsync(reply)), this.sustain.pinnedOf(teammate, member));
    return new SustainedSettings(requested, from === entry.providerId || Object.isNull(left) || isAllOut ? null
      : await this.changeNoteAsync(teammate, member, left, await this.leftModelAsync(reply, left, own), provider, entry, session), listed);
  }

  private async changeNoteAsync(teammate: Teammate, member: ChatMember | null, left: Provider, model: string | null, provider: Provider,
    entry: TeammateFallback, session: string): Promise<MoveNote> {
    const orderNote = await this.orderNoteAsync(teammate, member, left, model, provider, session);
    if (!Object.isNull(orderNote))
      return orderNote;
    const account = this.accountBeside(provider, left);
    const why = this.leftWhyOf(left);
    const isLimit = why === Resources.sustainLimitReached;
    const isPinned = await this.sustain.isPinnedAsync(teammate, member, entry);
    if (isLimit && !isPinned && left.kind !== provider.kind && provider.kind === (await this.providers.findAsync(teammate.providerId))?.kind)
      return new MoveNote(Resources.formatSustainReturned(account, teammate.name), session, null, null);
    return isLimit && !await this.sustain.isEntryOutAsync(new TeammateFallback(left.id, model))
      ? new MoveNote(Resources.formatSustainFollowed(account, teammate.name), session, null, null)
      : this.moveNoteAsync(teammate, left, model, provider, entry, session, why);
  }

  private async orderNoteAsync(teammate: Teammate, member: ChatMember | null, left: Provider, model: string | null, provider: Provider,
    session: string): Promise<MoveNote | null> {
    const order = Object.isNull(member?.worksOn ?? null) && !teammate.worksOnChosen ? await this.orders.followedByAsync(teammate) : null;
    if (Object.isNull(order) || left.id === provider.id || !order.accounts.includes(left.id) || !order.accounts.includes(provider.id))
      return null;
    if (provider.id !== order.inUse && !Object.isNull(order.inUse) && await this.sustain.hasRoomAsync(new TeammateFallback(order.inUse, model)))
      return null;
    const from = new TeammateFallback(left.id, model);
    const isOut = await this.sustain.isEntryOutAsync(from);
    const state = this.leftWhyOf(left);
    const why = isOut ? Resources.accountReachedLimit : state === Resources.sustainLimitReached ? null : state;
    return new MoveNote(Resources.formatOrderMoved(this.kindNameOf(provider), provider.label, Object.isNull(why) ? null : `${left.label} ${why}`), session,
      isOut ? left.label : null, isOut ? await this.sustain.resetOfAsync(from) : null);
  }

  public async worksOnOfAsync(item: ReplyWork): Promise<TeammateFallback | null> {
    return (await this.teammates.findAsync(item.message.teammateId))?.worksOn ?? null;
  }

  public async keepWorksOnAsync(item: ReplyWork, worksOn: TeammateFallback | null, listed: TeammateFallback | null,
    model: string | null): Promise<void> {
    const teammate = await this.teammates.findAsync(item.message.teammateId);
    const provider = item.provider;
    if (Object.isNull(teammate) || Object.isNull(provider))
      return;
    const place = new ChatMemberParams(item.message.chatId, teammate.id);
    const here = await this.chats.teammateInAsync(teammate, item.message.chatId);
    const order = await this.orders.followedByAsync(here);
    const called = await this.orders.followingAsync(here);
    if (!called.sustain)
      return;
    const pinned = (await this.chats.findMemberAsync(place))?.worksOn ?? null;
    if (!Object.isNull(pinned)) {
      if (await this.sustain.holdsChoiceAsync(called, pinned) || !await this.dropChoiceAsync(place, pinned))
        return;
      this.events.publish(new Event(EventName.StateInvalidated, null));
    }
    if (!Object.isNull(order)) {
      await this.keepOrderAsync(teammate, called, order, provider, listed, model);
      return;
    }
    if (!teammate.isWorkingOn(worksOn) || !Object.isNull(called.ownEntry) || teammate.fallbacks.length === 0 && !teammate.worksOnChosen)
      return;
    if (teammate.worksOnChosen && !Object.isNull(teammate.worksOn) && await this.sustain.holdsChoiceAsync(teammate, teammate.worksOn))
      return;
    const entry = teammate.fallbacks.find(t => !Object.isNull(listed) && t.equals(listed))
      ?? new TeammateFallback(teammate.providerId, teammate.model, teammate.effort);
    if (!await this.sustain.isEntryOutAsync(entry) && await this.teammates.setWorksOnAsync(teammate, entry))
      this.events.publish(new Event(EventName.StateInvalidated, null));
  }

  private async keepOrderAsync(teammate: Teammate, called: Teammate, order: AccountOrder, provider: Provider, listed: TeammateFallback | null,
    model: string | null): Promise<void> {
    let current = teammate;
    if (teammate.worksOnChosen && !Object.isNull(teammate.worksOn)) {
      if (await this.sustain.holdsChoiceAsync(called, teammate.worksOn))
        return;
      if (await this.teammates.setWorksOnAsync(teammate, null))
        this.events.publish(new Event(EventName.StateInvalidated, null));
      current = teammate.withWorksOn(null);
    }
    const isSkipping = !Object.isNull(order.inUse) && called.passedOver.includes(order.inUse);
    const isOnAnother = isSkipping && order.inUse !== provider.id && order.accounts.includes(provider.id);
    const held = called.ownListEntry(listed) ?? (isOnAnother ? new TeammateFallback(provider.id, teammate.model, teammate.effort) : null);
    await this.keepEntryAsync(current, held, called.ownListEntry(current.worksOn) ?? (isSkipping ? current.worksOn : null));
    await this.moveOrderAsync(called, order, new TeammateFallback(provider.id, model));
  }

  private async keepEntryAsync(teammate: Teammate, entry: TeammateFallback | null, kept: TeammateFallback | null): Promise<void> {
    const isKept = Object.isNull(entry) || Object.isNull(kept) ? entry === kept : entry.equals(kept);
    if (isKept || !Object.isNull(entry) && await this.sustain.isEntryOutAsync(entry))
      return;
    if (await this.teammates.setWorksOnAsync(teammate, entry))
      this.events.publish(new Event(EventName.StateInvalidated, null));
  }

  private async dropChoiceAsync(place: ChatMemberParams, ended: TeammateFallback): Promise<boolean> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const now = (await this.chats.findMemberAsync(place, transaction))?.worksOn ?? null;
      if (Object.isNull(now) || !now.equals(ended))
        return false;
      await this.chats.setMemberWorksOnAsync(place, null, transaction);
      return true;
    });
  }

  private async leftModelAsync(reply: Message, left: Provider, own: TeammateFallback): Promise<string | null> {
    const last = (await this.messages.findLastReplyAsync(reply.chatId, reply.teammateId, reply.sequence))?.provenance;
    return last?.providerId === left.id ? last.requested.model : own.model;
  }

  private async moveNoteAsync(teammate: Teammate, left: Provider, model: string | null, provider: Provider, entry: TeammateFallback, session: string,
    why: string): Promise<MoveNote> {
    const isSame = left.id === provider.id;
    const full = isSame ? this.stoppedAccountOf(left, model) : this.accountBeside(left, provider);
    const next = isSame ? this.stoppedAccountOf(provider, entry.model) : this.accountBeside(provider, left);
    return new MoveNote(Resources.formatSustainMoved(full, next, teammate.name, why), session, full,
      why === Resources.sustainLimitReached ? await this.sustain.resetOfAsync(new TeammateFallback(left.id, model)) : null);
  }

  private accountBeside(provider: Provider, other: Provider | null): string {
    return Object.isNull(other) || other.kind === provider.kind ? provider.label : Resources.formatStoppedAccount(this.kindNameOf(provider), provider.label);
  }

  public async movedOfAsync(item: ReplyWork, member: ChatMember | null, context: ParticipantContext,
    approveAsync: (requested: RequestedSettings) => Promise<boolean>): Promise<MovedSettings> {
    let summary: Promise<ChatSummary | null> | null = null;
    let noted: number | null = null;
    const notes = new EarlyNotes(item.message, t => this.saveEarlyAsync(t), this.timer);
    const notice = new SecretWaitNotice(async t => {
      await notes.addAsync(t, null);
    }, this.log, this.timer);
    for (;;) {
      const choice = await this.claimedAsync(item);
      const first = await this.sustainedAsync(item, choice, null);
      const reply = item.message;
      const requested = first?.requested ?? await this.startedOfAsync(item, choice);
      const provider = item.provider;
      const teammateId = reply.teammateId;
      const isUnmoved = Object.isNull(first) && Object.isNull(item.continued);
      if (Object.isNull(teammateId) || Object.isNull(provider)
        || (Object.isNull(item.continued) && !Object.isNull(await this.sessionOnAsync(member, provider))))
        return new MovedSettings(first, requested, null, await notes.settledAsync(), noted, null);
      const carried = isUnmoved ? null : await this.carryOfAsync(member, provider);
      const moved = Object.isNull(carried) ? first : await this.sustainedAsync(item, choice, carried.carry);
      if (carried?.carry === SessionCarry.Carried)
        return new MovedSettings(moved, requested, null, await notes.settledAsync(), noted, carried.sessionId);
      const kept = member?.keptSessionOn(provider.id) ?? null;
      if (isUnmoved && Object.isNull(kept))
        return new MovedSettings(first, requested, null, await notes.settledAsync(), noted, null);
      const keptPrompt = Object.isNull(kept) || !await this.keptSessions.hasSessionAsync(this.registry.get(provider.kind), provider, kept, provider.kind) ? null
        : await context.createKeptAsync(reply, item.trigger, kept, provider.kind, item.handOffs, item.continued);
      const goesOn = !Object.isNull(keptPrompt);
      const sustained = goesOn ? await this.sustainedAsync(item, choice, null, true) : moved;
      const note = sustained?.note ?? null;
      if (Object.isNull(summary) && !goesOn) {
        const compacted = await context.compactedAsync(reply, item.continued);
        if (compacted && !await approveAsync(requested))
          return new MovedSettings(sustained, requested, null, await notes.settledAsync(), noted, null);
        summary = compacted ? this.summaryOfAsync(item, teammateId, member, provider, requested, context, notice, async () => {
          if (!Object.isNull(note))
            noted = await notes.addAsync(note.text, note.toJson());
        }) : Promise.resolve(null);
      }
      const handover = await context.createHandoverAsync(reply, item.trigger, item.continued, item.handOffs,
        await this.windowOfAsync(provider.id, requested.model, requested.contextWindow), item.instructions, await summary,
        await this.promptBytesOfAsync(provider.id));
      if (goesOn)
        return new MovedSettings(sustained, requested, handover, await notes.settledAsync(), noted, kept, keptPrompt);
      if (!Object.isNull(handover) || isUnmoved || await this.triedElseRecordNoRoomAsync(item, teammateId, new TeammateFallback(provider.id, requested.model)))
        return new MovedSettings(sustained, requested, handover, await notes.settledAsync(), noted, null);
    }
  }

  private async triedElseRecordNoRoomAsync(item: ReplyWork, teammateId: string, entry: TeammateFallback): Promise<boolean> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const account = await this.sustain.accountOfAsync(entry, transaction);
      const tried = account.isIn(await this.attempts.triedAsync(item.chain, teammateId, transaction));
      if (!tried)
        await this.attempts.recordAsync(item.message.chatId, item.chain, teammateId, account, Resources.sustainAttemptNoRoom, transaction);
      return tried;
    });
  }

  public async continueAfterLimitAsync(item: ReplyWork, run: ReplyRun): Promise<ReplyWork | null> {
    const reply = item.message;
    const called = await this.teammates.findAsync(reply.teammateId);
    const failed = await this.messages.findAsync(reply.id);
    const provider = item.provider;
    if (Object.isNull(called) || Object.isNull(provider) || Object.isNull(run.limit) || item.run.isCancelled || Object.isNull(failed)
      || ReplyOrigins.isCompaction(failed))
      return null;
    const asked = await this.askedOfAsync(item);
    if (Object.isNull(asked))
      return null;
    const teammate = await this.followingAsync(called, reply.chatId);
    if (!teammate.sustain)
      return null;
    const stopped = ParticipantContext.keepingWakeOf(failed, item.continued);
    const ran = new TeammateFallback(provider.id, run.requested.model);
    const tried = new Set(await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.attempts.recordAsync(reply.chatId, item.chain, teammate.id, await this.sustain.accountOfAsync(ran, transaction),
        Resources.sustainAttemptLimit, transaction);
      return this.attempts.triedAsync(item.chain, teammate.id, transaction);
    }));
    const limit = await this.answerLimitAsync(reply);
    const unkept = await this.unkeptFallbacksAsync(teammate, reply.chatId, limit);
    for (const id of unkept)
      tried.add(id);
    const prepared = await this.preparedOfAsync(item, called);
    const own = new TeammateFallback(teammate.providerId, prepared.model, prepared.effort);
    const context = new ParticipantContext(this.messages, this.teammates, this.chats, this.context.instructionEdits, this.context.personFlags);
    const summary = await context.compactedAsync(failed, failed)
      ? await this.compactionOfAsync(await this.chats.findMemberAsync(new ChatMemberParams(reply.chatId, teammate.id)), run.secretWait) : null;
    const { key: current } = await this.sustain.accountOfAsync(teammate.worksOn ?? ran);
    const pinned = this.sustain.pinnedOf(teammate, await this.chats.findMemberAsync(new ChatMemberParams(reply.chatId, teammate.id)));
    await this.renewUsageAsync(teammate);
    for (;;) {
      const entry = await this.sustain.nextAsync(teammate, own, tried, current, undefined, pinned);
      if (Object.isNull(entry)) {
        await this.noteAllOutAsync(run, teammate, own, tried, await this.attempts.recordedForAsync(item.chain, teammate.id, Resources.sustainAttemptNoRoom), unkept);
        return null;
      }
      const next = entry.equals(own) ? null : await this.providers.findAsync(entry.providerId);
      const { model, contextWindow } = Object.isNull(next) ? prepared
        : (await this.fallbackSettingsAsync(teammate, entry, next, reply.chatId, limit)).requested;
      const window = await this.windowOfAsync(entry.providerId, model, contextWindow);
      const most = await this.promptBytesOfAsync(entry.providerId);
      if (!Object.isNull(await context.createHandoverAsync(stopped, asked, stopped, item.handOffs, window, item.instructions, summary, most)))
        break;
      const account = await this.sustain.accountOfAsync(entry);
      await this.attempts.recordAsync(reply.chatId, item.chain, teammate.id, account, Resources.sustainAttemptNoRoom);
      tried.add(account.key);
    }
    const placed = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const place = await this.places.beforeWaitingAsync(reply.chatId, transaction);
      const continued = await this.prepareTeammateReplyAsync(teammate, asked, place.sequence,
        new Date().toISOString(), item.hop, item.turns, item.chain, stopped, transaction);
      const held = await this.messages.findAsync(reply.id, transaction);
      if (Object.isNull(continued) || Object.isNull(held) || item.run.isCancelled)
        return null;
      const moved = await this.places.makeRoomAsync(place, 1, transaction);
      await this.messages.insertAsync(continued.message, transaction);
      await this.wakes.continueAsync(reply.id, continued.message.id, transaction);
      await run.endMovedAsync(held, transaction);
      return new PlacedReply(continued, moved);
    });
    if (Object.isNull(placed))
      return null;
    const next = placed.work;
    this.places.tell(placed.moved, [next.message]);
    this.state.follow(next);
    item.run.passStopTo(next.run);
    this.events.publish(new Event(EventName.MessageCreated, next.message.toJson()));
    run.tellMoved();
    return next;
  }

  private async askedOfAsync(item: ReplyWork): Promise<Message | null> {
    let asked: Message | null = item.trigger;
    while (!Object.isNull(item.wake) && asked?.author === MessageAuthor.Provider && asked.teammateId === item.message.teammateId)
      asked = Object.isNull(asked.inReplyTo) ? null : await this.messages.findAsync(asked.inReplyTo);
    return asked;
  }

  private async noteAllOutAsync(run: ReplyRun, teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string>, skipped: ReadonlySet<string>,
    unkept: ReadonlySet<string>): Promise<void> {
    const now = new Date(this.timer.now());
    const providers = await this.providers.listAsync();
    const entries: string[] = [];
    const times: WrittenTime[] = [];
    const named = new Set<string>();
    const full = new Map<string, string>();
    let isOnlyFull = true;
    let first: string | null = null;
    let isDated = false;
    for (const entry of [own, ...teammate.takeOvers]) {
      if (teammate.passesOver(entry) && !await this.sustain.isTriedAsync(entry, tried))
        continue;
      const { key } = await this.sustain.accountOfAsync(entry);
      if (!Object.isNull(teammate.ownEntry) && named.has(key))
        continue;
      named.add(key);
      for (const provider of providers.filter(t => t.id === entry.providerId)) {
        const account = this.stoppedAccountOf(provider, entry.model);
        const isOut = await this.sustain.isEntryOutAsync(entry);
        isOnlyFull &&= isOut;
        if (isOut) {
          const reset = await this.sustain.resetOfAsync(entry);
          entries.push(Resources.formatSustainEntryReset(account, reset, now, !isDated && !Object.isNull(reset)));
          full.set(key, account);
          isDated ||= !Object.isNull(reset);
          first = ReplySustain.earlierOf(first, reset);
          if (!Object.isNull(reset))
            times.push(...TimedText.endingWith(Resources.formatSustainAllOut(entries), Resources.formatSustainResetTime(reset, now), reset).times);
        }
        else if (unkept.has(provider.id))
          entries.push(Resources.formatSustainEntryModeUnkept(account, teammate.name));
        else if (await this.sustain.isTriedAsync(entry, skipped))
          entries.push(Resources.formatSustainEntryNoRoom(account));
        else
          entries.push(await this.sustain.isTriedAsync(entry, tried) ? Resources.formatSustainEntryTried(account) : Resources.formatSustainEntryUnavailable(account));
      }
    }
    run.noteAllOut(new TimedText(Resources.formatSustainAllOut(entries), times), !isOnlyFull ? null
      : FullAccounts.of(full, this.wholeKindOf(providers, [own, ...teammate.takeOvers].filter(t => !teammate.passesOver(t))), first, now));
  }

  private static earlierOf(first: string | null, reset: string | null): string | null {
    return Object.isNull(first) || !Object.isNull(reset) && Date.parse(reset) < Date.parse(first) ? reset : first;
  }

  private wholeKindOf(providers: readonly Provider[], entries: readonly TeammateFallback[]): string | null {
    const used = providers.filter(t => entries.some(u => u.providerId === t.id));
    const [only] = used;
    if (Object.isUndefined(only) || used.length < 2 || !this.registry.has(only.kind) || this.registry.get(only.kind).descriptor.limitPools.length > 0)
      return null;
    return used.every(t => t.kind === only.kind) && providers.every(t => t.kind !== only.kind || !t.enabled || used.includes(t)) ? this.kindNameOf(only) : null;
  }

  public async sessionOnAsync(member: ChatMember | null, provider: Provider | null): Promise<string | null> {
    if (Object.isNull(member) || Object.isNull(member.nativeSessionId))
      return null;
    const session = member.nativeSessionId;
    return await this.accountOfSessionAsync(member) === provider?.id ? session : null;
  }

  private static sessionOf(carry: SessionCarry | null, isKept: boolean): string {
    if (isKept)
      return Resources.sustainSessionResumed;
    if (carry === SessionCarry.Carried)
      return Resources.sustainSessionKept;
    return carry === SessionCarry.Held ? Resources.sustainSessionHeld : Resources.sustainSessionNew;
  }

  private leftWhyOf(left: Provider): string {
    if (!left.enabled)
      return Resources.sustainTurnedOff;
    if (left.authStatus === AuthStatus.LoggedOut)
      return Resources.sustainSignedOut;
    return this.registry.has(left.kind) ? Resources.sustainLimitReached : Resources.sustainKindMissing;
  }

  private async carryOfAsync(member: ChatMember | null, provider: Provider): Promise<CarriedSession | null> {
    if (Object.isNull(member) || Object.isNull(member.nativeSessionId))
      return null;
    const session = member.nativeSessionId;
    const account = await this.accountOfSessionAsync(member);
    const from = (await this.providers.listAsync()).find(t => t.id === account);
    const adapter = this.registry.get(provider.kind);
    if (Object.isUndefined(from) || from.id === provider.id || from.kind !== provider.kind || !adapter.descriptor.carriesSessions
      || Object.isUndefined(adapter.carrySession))
      return null;
    return new CarriedSession(await adapter.carrySession(from, provider, session), session);
  }

  private async accountOfSessionAsync(member: ChatMember): Promise<string | undefined> {
    return member.sessionProviderId ?? (await this.teammates.findAsync(member.teammateId))?.providerId;
  }

  private async summaryOfAsync(item: ReplyWork, teammateId: string, member: ChatMember | null, provider: Provider, requested: RequestedSettings,
    context: ParticipantContext, notice: SecretWaitNotice, askingAsync: () => Promise<void>): Promise<ChatSummary | null> {
    const read = await this.compactionOfAsync(member, new SecretWait(item.run.signal, notice));
    if (item.run.isCancelled)
      return null;
    const chatId = item.message.chatId;
    const window = await this.windowOfAsync(provider.id, requested.model, requested.contextWindow);
    const asked = Object.isNull(read)
      ? await context.createSummaryPromptAsync(item.message, item.trigger, item.continued, window, await this.promptBytesOfAsync(provider.id)) : null;
    if (Object.isNull(asked))
      return read;
    const kept = await this.summaries.findAsync(chatId, teammateId, asked.through);
    if (!Object.isNull(kept))
      return kept;
    await askingAsync();
    return await this.summaries.writeAsync(chatId, teammateId, asked.through, provider, requested, asked.text, item.run.signal, notice);
  }

  private async windowOfAsync(providerId: string, model: string | null, chosen: number | null): Promise<number | null> {
    const reported = await this.messages.findWindowTokensAsync(providerId, model);
    return Object.isNull(chosen) ? reported : Math.min(reported ?? Resources.handoverDefaultWindowTokens, chosen);
  }

  private async promptBytesOfAsync(providerId: string): Promise<number | undefined> {
    const kind = (await this.providers.findAsync(providerId))?.kind;
    return this.registry.all().find(t => t.descriptor.id === kind)?.promptMaximumBytes;
  }

  private async saveEarlyAsync(message: Message): Promise<void> {
    await this.messages.updateAsync(message);
    this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
  }

  private async compactionOfAsync(member: ChatMember | null, wait: ISecretWait): Promise<ChatSummary | null> {
    if (Object.isNull(member) || Object.isNull(member.nativeSessionId))
      return null;
    const session = member.nativeSessionId;
    const account = await this.accountOfSessionAsync(member);
    const provider = (await this.providers.listAsync()).find(t => t.id === account);
    if (Object.isUndefined(provider))
      return null;
    try {
      const text = await this.registry.get(provider.kind).readCompaction?.(provider, session, wait) ?? null;
      return Object.isNull(text) ? null : new ChatSummary(text, this.kindNameOf(provider), true);
    }
    catch (error) {
      this.log?.write(Resources.formatCompactionUnread(provider.id, Resources.formatFailureKind(error)));
      return null;
    }
  }

  public async noteLimitAsync(run: ReplyRun): Promise<void> {
    if (!Object.isNull(run.limit))
      await this.planUsage?.whenKeptAsync();
  }

  public stoppedAccountOf(provider: Provider, model: string | null): string {
    const account = Resources.formatStoppedAccount(this.kindNameOf(provider), provider.label);
    const kind = this.registry.has(provider.kind) ? this.registry.get(provider.kind).descriptor : null;
    const pool = kind?.limitPools.find(t => t.id === kind.limitPoolOf(model));
    return Object.isUndefined(pool) ? account : Resources.formatStoppedPool(account, pool.displayName);
  }

  public handoverNoteOf(prompt: string, handover: HandoverPrompt | null, provider: Provider | null): HandoverNote | null {
    return Object.isNull(handover) ? null : new HandoverNote(prompt, handover.carried,
      handover.leftOut && !Object.isNull(provider) ? Resources.formatHandoverReads(this.kindNameOf(provider)) : null);
  }

  private kindNameOf(provider: Provider): string {
    return this.registry.has(provider.kind) ? this.registry.get(provider.kind).descriptor.displayName : provider.kind;
  }
}
