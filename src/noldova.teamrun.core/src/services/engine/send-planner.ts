/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import type { JsonObject, JsonValue } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { AuthStatus, type Chat, type ChatMember, ChatMemberParams, ChatResponder, type Department, DetailKind, ErrorCode, Event, EventName, MentionResolver, Message,
  type MessageAttachment, MessageAuthor, MessageDetail, MessageListParams, MessageSender, type MessageSendParams, MessageSendResult, MessageStatus,
  type Organization, OrganizationParent, type PersonFlag, type Provider, type RequestedSettings, Resources as ProtocolResources, type Teammate, TeammateFallback, TeammateMention,
  UrgentDelivery } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ISendPlannerCallbacks } from "../../interfaces/i-send-planner-callbacks.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { ChatWake } from "../../models/chat-wake.js";
import { ChatTitle } from "../../models/chat-title.js";
import type { GroupPlace } from "../../models/group-place.js";
import { Guid } from "../../models/guid.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { SavingSend } from "../../models/saving-send.js";
import type { SendAllowance } from "../../models/send-allowance.js";
import { SendAsk } from "../../models/send-ask.js";
import { StoredSend } from "../../models/stored-send.js";
import { TitleModel } from "../../models/title-model.js";
import { UsableResponder } from "../../models/usable-responder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { OrganizationService } from "../organization/organization.service.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { AttachmentStore } from "./attachment-store.js";
import type { ChatTitles } from "./chat-titles.js";
import type { ChatWakes } from "./chat-wakes.js";
import { CommandWrites } from "./command-writes.js";
import type { EngineServices } from "./engine-services.js";
import { MentionCheck } from "./mention-check.js";
import type { PermissionAsks } from "./permission-asks.js";
import { ReplyOrder } from "./reply-order.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { SavingSends } from "./saving-sends.js";
import { SendPlan } from "./send-plan.js";
import { SentMessageSave } from "./sent-message-save.js";
import type { TeammateReplies } from "./teammate-replies.js";
import { ToolPaths } from "./tool-paths.js";
import type { TurnState } from "./turn-state.js";

export class SendPlanner {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly places: ReplyPlaces;
  private readonly attachments: AttachmentStore;
  private readonly removals: AttachmentRemovals;
  private readonly savingSends: SavingSends;
  private readonly state: TurnState;
  private readonly teammateReplies: TeammateReplies;
  private readonly permissions: PermissionAsks;
  private readonly titles: ChatTitles;
  private readonly organization: OrganizationService;
  private readonly wakes: ChatWakes;
  private readonly sustain: SustainRouter;
  private readonly completions: Map<string, Promise<void>>;
  private readonly followed: Map<ReplyWork, Promise<void>>;
  private readonly readHopLimit: () => number;
  private readonly readTurnLimit: () => number;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly chatModeOfAsync: IEngineCallbacks["chatModeOfAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly findProviderAsync: IEngineCallbacks["findProviderAsync"];
  private readonly releaseWake: IEngineCallbacks["releaseWake"];
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly requireTeammateAsync: IEngineCallbacks["requireTeammateAsync"];
  private readonly requireTurn: IEngineCallbacks["requireTurn"];
  private readonly requireWorkFolderAsync: IEngineCallbacks["requireWorkFolderAsync"];
  private readonly resolveProviderAsync: IEngineCallbacks["resolveProviderAsync"];
  private readonly closeRun: ISendPlannerCallbacks["closeRun"];
  private readonly executeRepliesAsync: ISendPlannerCallbacks["executeRepliesAsync"];
  private readonly failPendingRepliesAsync: ISendPlannerCallbacks["failPendingRepliesAsync"];
  private readonly requireUnmovedAsync: ISendPlannerCallbacks["requireUnmovedAsync"];
  private readonly sendQueuedAsync: ISendPlannerCallbacks["sendQueuedAsync"];
  private readonly settleWakesAsync: ISendPlannerCallbacks["settleWakesAsync"];
  private readonly deliverUrgentAsync: ISendPlannerCallbacks["deliverUrgentAsync"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, sends: ISendPlannerCallbacks, teammateReplies: TeammateReplies,
    permissions: PermissionAsks, titles: ChatTitles, organization: OrganizationService, wakes: ChatWakes, sustain: SustainRouter, completions: Map<string, Promise<void>>,
    followed: Map<ReplyWork, Promise<void>>, savingSends: SavingSends, readHopLimit: () => number, readTurnLimit: () => number) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.events = services.events;
    this.attachments = services.attachments;
    this.removals = new AttachmentRemovals(services.context, services.attachments, services.log);
    this.savingSends = savingSends;
    this.places = services.places;
    this.state = state;
    this.teammateReplies = teammateReplies;
    this.permissions = permissions;
    this.titles = titles;
    this.organization = organization;
    this.wakes = wakes;
    this.sustain = sustain;
    this.completions = completions;
    this.followed = followed;
    this.readHopLimit = readHopLimit;
    this.readTurnLimit = readTurnLimit;
    this.canReply = callbacks.canReply;
    this.chatModeOfAsync = callbacks.chatModeOfAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.findGroup = callbacks.findGroup;
    this.findProviderAsync = callbacks.findProviderAsync;
    this.releaseWake = callbacks.releaseWake;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.requireTeammateAsync = callbacks.requireTeammateAsync;
    this.requireTurn = callbacks.requireTurn;
    this.requireWorkFolderAsync = callbacks.requireWorkFolderAsync;
    this.resolveProviderAsync = callbacks.resolveProviderAsync;
    this.closeRun = sends.closeRun;
    this.executeRepliesAsync = sends.executeRepliesAsync;
    this.failPendingRepliesAsync = sends.failPendingRepliesAsync;
    this.requireUnmovedAsync = sends.requireUnmovedAsync;
    this.sendQueuedAsync = sends.sendQueuedAsync;
    this.settleWakesAsync = sends.settleWakesAsync;
    this.deliverUrgentAsync = sends.deliverUrgentAsync;
  }

  private async organizationRoleAsync(chat: Chat, sender: MessageSender | null, transaction: SqlTransaction): Promise<JsonObject | null> {
    const organizationChat = chat.organizationChat;
    if (Object.isNull(organizationChat) || !Object.isNull(sender))
      return null;
    const organization = await this.organization.findAsync(organizationChat.organizationId, transaction);
    if (Object.isNull(organization) || Object.isNull(organization.parentOf(OrganizationParent.teammate(organizationChat.teammateId))))
      return null;
    const teammates = await this.teammates.listAsync(transaction);
    const department = organization.departments.find(t => t.id === organization.departmentOf(organizationChat.teammateId));
    const place = Object.isUndefined(department) ? Resources.organizationNoDepartment
      : department.leaderId === organizationChat.teammateId ? Resources.formatOrganizationLeader(department.name) : Resources.formatOrganizationMember(department.name);
    const managerId = organization.managerOf(organizationChat.teammateId);
    const manager = teammates.find(t => t.id === managerId)?.name ?? Resources.organizationReportsToPerson;
    return {
      [Resources.organizationRoleField]: Resources.formatOrganizationRole(place, manager, SendPlanner.reportsOf(organization, organizationChat.teammateId, teammates),
        await this.context.instructionEdits.readTextsAsync(transaction)),
      [Resources.organizationRoleTeammateIdField]: organizationChat.teammateId
    };
  }

  private static reportsOf(organization: Organization, teammateId: string, teammates: readonly Teammate[]): readonly string[] {
    const reports = teammates.filter(t => organization.managerOf(t.id) === teammateId);
    const departmentOf = (id: string): Department | undefined => organization.departments.find(t => t.id === organization.departmentOf(id));
    return reports.flatMap(t => {
      const department = departmentOf(t.id);
      if (!Object.isUndefined(department) && department.leaderId === t.id)
        return [Resources.formatOrganizationDepartmentReport(department.name, t.name)];
      if (Object.isUndefined(department) || !Object.isNull(department.leaderId))
        return [t.name];
      const members = reports.filter(u => departmentOf(u.id)?.id === department.id);
      return members.indexOf(t) === 0 ? [Resources.formatOrganizationUnledReport(department.name, members.map(u => u.name))] : [];
    });
  }

  public sendMessageAsync(params: MessageSendParams, prompt: string | null, allowed: SendAllowance | null,
    signal: AbortSignal | undefined, outside: MessageSender | null = null, commandLine: boolean = false,
    revoked: AbortSignal | null = null, queued: SavingSend | null = null, place: GroupPlace | null = null): Promise<MessageSendResult> {
    const isFromPerson = Object.isNull(params.senderToken) && Object.isNull(outside) && Object.isNull(prompt);
    const send = queued ?? new SavingSend(params.chatId, null, isFromPerson);
    const runAsync = (): Promise<MessageSendResult> =>
      this.sendFollowedAsync(send, params, prompt, allowed, signal, outside, commandLine, revoked, place);
    return Object.isNull(queued) ? this.savingSends.followAsync(send, isFromPerson ? signal : undefined, runAsync) : runAsync();
  }

  private async sendFollowedAsync(send: SavingSend, params: MessageSendParams, prompt: string | null, allowed: SendAllowance | null,
    signal: AbortSignal | undefined, outside: MessageSender | null, commandLine: boolean, revoked: AbortSignal | null,
    place: GroupPlace | null): Promise<MessageSendResult> {
    const waitingId = send.queued?.waitingId ?? null;
    const marked = commandLine && Object.isNull(params.senderToken) ? MessageSender.fromCommandLine(params.chatId) : outside;
    const isAsked = this.state.agentStops.isStopped && Object.isNull(params.senderToken)
      && (Object.isNull(waitingId) ? Object.isNull(marked) : this.state.agentStops.lets(waitingId));
    if (!Object.isNull(params.senderToken) && !Object.isNull(params.requested) && !Object.isNull(params.requested.mode)) {
      this.requireTurn(params.senderToken);
      await this.refuseUnrestrictedAsync(params.requested, params.requested.mode, params.providerId);
    }
    let plan = await this.planSendAsync(params, true, null, outside, undefined, place);
    for (let round = 1; ; round++) {
      let shown: string | null = null;
      if (!Object.isNull(plan.origin)) {
        shown = Object.isNull(allowed) ? await this.permissions.askSendAsync(plan.origin, await this.askOfAsync(plan, params), params.text, signal) : allowed.binding;
        plan = await this.planSendAsync(params, true, plan.origin);
      }
      try {
        return await this.storeAsync(plan, shown, params, prompt, marked, outside, revoked, waitingId, place, isAsked, send);
      }
      catch (error) {
        if (!Object.isNull(allowed) || round >= Resources.sendAskRounds || !SendPlanner.isChanged(error))
          throw error;
      }
      plan = await this.planSendAsync(params, true, plan.origin);
    }
  }

  private static isChanged(error: unknown): boolean {
    return error instanceof ServiceException && error.info.name === ErrorCode.Conflict && error.info.message === Resources.sendChangedBeforeAllowed;
  }

  private async storeAsync(plan: SendPlan, shown: string | null, params: MessageSendParams, prompt: string | null, marked: MessageSender | null,
    outside: MessageSender | null, revoked: AbortSignal | null, waitingId: string | null, place: GroupPlace | null,
    isAsked: boolean, send: SavingSend): Promise<MessageSendResult> {
    const { chat, folder, origin, sender, group } = plan;
    let used = plan;
    const sending = Object.isNull(origin) ? undefined : this.state.replyRuns.get(origin);
    const generation = Object.isUndefined(sending) ? null : await sending.requireSendAsync(chat.id);
    const projectLease = this.context.projectActivity.enterTurn(folder.path);
    let sent: Message | null = null;
    let work: readonly ReplyWork[] = [];
    const completion = Promise.withResolvers<void>();
    void completion.promise.catch(SendPlanner.ignore);
    try {
      const now = new Date().toISOString();
      const attachments = this.attachments.save(params.attachments);
      let answered: readonly PersonFlag[] = [];
      const storeAsync = async (transaction: SqlTransaction): Promise<StoredSend> => {
        await this.requireUnmovedAsync(chat, transaction);
        const busy = !Object.isNull(await this.savingSends.findOpenReplyAsync(chat.id, transaction)) || !Object.isNull(this.findGroup(chat.id));
        const joining = Object.isNull(sender) && Object.isNull(place) ? null : this.findGroup(chat.id);
        if (busy && Object.isNull(joining))
          throw new ReplyInProgressException(chat);
        if (!Object.isNull(origin) && (Object.isNull(params.senderToken) || this.state.turns.get(params.senderToken) !== origin))
          throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
        if (!Object.isUndefined(sending) && sending.modeGeneration !== generation)
          throw new ServiceException(ErrorCode.Unauthorized, Resources.sendNotAllowed, [chat.id]);
        if (!Object.isNull(group) && joining !== group)
          throw new ServiceException(ErrorCode.Conflict, Resources.replyEndedWhileSent, [chat.id]);
        used = Object.isNull(origin) ? plan : await this.planSendAsync(params, false, origin, null, transaction);
        if (!Object.isNull(origin) && (await this.askOfAsync(used, params, transaction)).binding !== shown)
          throw new ServiceException(ErrorCode.Conflict, Resources.sendChangedBeforeAllowed, [chat.id]);
        const { mentions, participants, called, defaultReply, providerId, hop, stopped } = used;
        const room = Object.isNull(place) ? await this.places.lastAsync(chat.id, transaction) : await this.places.beforeWaitingAsync(chat.id, transaction);
        const sequence = room.sequence;
        const opening = SendPlanner.openingOf(chat, sequence, params.text, attachments);
        const told = params.urgent ? { [ProtocolResources.urgentField]: true }
          : Object.isNull(prompt) ? await this.organizationRoleAsync(chat, sender ?? outside, transaction) : { [Resources.promptField]: prompt };
        const question = new MessageDetail(0, DetailKind.Text, params.text, told, now);
        const details = String.isNullOrEmpty(params.text) ? [] : [question];
        const note = new MessageDetail(details.length, DetailKind.Note, used.stopNote, { source: Resources.handOffSource }, now);
        const message = new Message(Guid.createVersion7().toString(), chat.id, sequence, MessageAuthor.User, null,
          MessageStatus.Completed, stopped ? [...details, note] : details, null, now, null, now, attachments,
          null, null, mentions.map(t => new TeammateMention(t.id, t.name)), sender ?? marked);
        const prepared: ReplyWork[] = [];
        for (const participant of stopped ? [] : participants) {
          const item = await this.teammateReplies.prepareTeammateReplyAsync(participant, message, sequence + prepared.length + 1, now, hop, used.turns,
            null, null, transaction, Object.isNull(sender) && !used.signedOut.has(participant.providerId));
          if (!Object.isNull(item))
            prepared.push(item);
        }
        if (!stopped && !Object.isNull(defaultReply))
          prepared.push(await this.teammateReplies.prepareDefaultReplyAsync(defaultReply, providerId, message, sequence + prepared.length + 1, now, hop,
            used.turns, transaction));
        const isAwaited = params.wakeWhenDone && !Object.isNull(origin) && origin.message.chatId !== chat.id;
        const pending = isAwaited ? prepared.map(t => t.withAwaited()) : prepared;
        const watchOf = (origin: ReplyWork, watched: readonly ReplyWork[], isQuiet: boolean): ChatWake =>
          new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Reply, origin.message.chatId, origin.message.id, chat.id,
            watched.map(t => t.message.id), ChatWakeState.Waiting, null, origin.hop, now, null, isQuiet ? used.turns + 1 : null,
            [], null, null, isQuiet);
        const wake = params.wakeWhenDone && !Object.isNull(origin) && pending.length > 0 ? watchOf(origin, pending, false) : null;
        const quiet = params.wakeWhenDone || Object.isNull(origin) || origin.message.chatId === chat.id ? [] : pending.map(t => watchOf(origin, [t], true));
        const joined: ChatMember[] = [];
        for (const participant of Object.isNull(chat.organizationChat) ? called : participants) {
          const member = new ChatMemberParams(chat.id, participant.id);
          if (Object.isNull(await this.chats.findMemberAsync(member, transaction)))
            joined.push(await this.chats.addMemberAsync(member, transaction));
        }
        const moved = await this.places.makeRoomAsync(room, pending.length + 1, transaction);
        await this.messages.insertAsync(message, transaction);
        for (const item of pending)
          await this.messages.insertAsync(item.message, transaction);
        answered = await this.context.personFlags.answeredAsync(chat.id, params.answeredFlagIds, transaction);
        const flags = await this.context.personFlags.removeAnsweredAsync(chat.id, params.answeredFlagIds,
          Object.isNull(chat.organizationChat) || pending.length === 0 ? pending.map(t => t.message.teammateId) : answered.map(t => t.teammateId), transaction);
        for (const watch of Object.isNull(wake) ? quiet : [wake])
          await this.wakes.addAsync(watch, transaction);
        if (!Object.isNull(opening))
          await this.chats.giveTitleAsync(chat.id, new ChatTitle(opening).text, transaction);
        if (!Object.isNull(waitingId)) {
          await transaction.executeAsync(new SqlQuery(Resources.deleteWaitingMessage, [waitingId]));
          await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, [AttachmentNames.waitingFolder(chat.id, waitingId)], transaction);
        }
        if (revoked?.aborted === true)
          throw new ServiceException(ErrorCode.Unauthorized, Resources.outsideSendRevoked, []);
        return new StoredSend(message, pending, wake, opening, joined, joining, flags, moved);
      };
      const { message, pending, wake, opening, joined, joining, flags, moved } = await this.savingSends.saveAsync(send, new SentMessageSave(chat.id,
        storeAsync,
        (stored, transaction) => this.takeBackAsync(stored, answered, transaction),
        () => this.attachments.discard(attachments),
        () => this.removals.finishAsync(AttachmentNames.sent(attachments.map(t => t.path)),
          t => Resources.formatSentFilesNotRemoved(chat.id, Resources.formatFailureReason(t)))));
      sent = message;
      work = pending;
      this.places.tell(moved, [message, ...pending.map(t => t.message)]);
      if (isAsked)
        this.state.agentStops.start(pending);
      if (!Object.isNull(origin))
        for (const item of pending)
          item.sendFrom(origin);
      const into = Object.isNull(joining) ? null : this.findGroup(chat.id);
      if (!Object.isNull(into) && params.urgent)
        for (const item of pending)
          item.moveToPlace(0);
      if (!Object.isNull(into))
        this.state.join(into, pending, place?.before ?? (params.urgent ? ReplyOrder.firstAfterUrgent(into) : null));
      origin?.recordSend(used.participants.map(t => t.id));
      const addressed = Object.isNull(origin) ? null : used.called.map(t => t.id);
      if (Object.isNull(into) && pending.length > 0) {
        this.state.groups.set(message.id, pending);
        this.completions.set(message.id, completion.promise);
      }
      for (const item of pending) {
        this.state.follow(item, Resources.replyNotSent);
        if (!Object.isNull(send.stop)) {
          item.run.noteStopper(send.stop);
          item.run.cancel();
        }
      }
      this.events.publish(new Event(EventName.MessageCreated, message.toJson()));
      for (const item of pending)
        this.events.publish(new Event(EventName.MessageCreated, item.message.toJson()));
      send.queued?.endSend();
      if (!Object.isNull(flags))
        this.events.publish(new Event(EventName.PersonFlagsChanged, flags.toJson()));
      if (joined.length > 0 || !Object.isNull(opening))
        this.events.publish(new Event(EventName.StateInvalidated, null));
      if (!Object.isNull(opening))
        await this.titles.beginAsync(chat.id, opening,SendPlanner.titleModelOf(pending[0]));
      if (pending.length === 0 || !Object.isNull(into)) {
        this.titles.end(chat.id);
        this.context.projectActivity.leave(projectLease);
        return new MessageSendResult(message, pending.map(t => t.message), wake?.id ?? null, addressed,
          params.urgent ? await this.deliverUrgentAsync(pending.filter(t => !t.run.isCancelled)) : null);
      }
      const execution = this.executeRepliesAsync(pending, folder).finally(async () => {
        for (const item of pending) {
          item.end();
          this.closeRun(item);
          this.releaseWake(item);
          this.followed.delete(item);
        }
        this.state.groups.delete(message.id);
        this.completions.delete(message.id);
        this.titles.end(message.chatId);
        this.context.projectActivity.leave(projectLease);
        await this.sendQueuedAsync(message.chatId);
        await this.settleWakesAsync(message.chatId, pending);
      });
      void execution.then(() => completion.resolve(), error => completion.reject(error));
      return new MessageSendResult(message, pending.map(t => t.message), wake?.id ?? null, addressed, params.urgent ? UrgentDelivery.NoRunningReply : null);
    }
    catch (error) {
      const chatId = sent?.chatId ?? null;
      try {
        if (!Object.isNull(chatId))
          await this.failPendingRepliesAsync(work, error);
      }
      finally {
        if (!Object.isNull(sent)) {
          this.state.groups.delete(sent.id);
          this.completions.delete(sent.id);
        }
        for (const item of work) {
          item.end();
          this.closeRun(item);
          this.releaseWake(item);
          this.followed.delete(item);
        }
        this.context.projectActivity.leave(projectLease);
        completion.resolve();
        if (!Object.isNull(chatId)) {
          await this.sendQueuedAsync(chatId);
          await this.settleWakesAsync(chatId, work);
        }
      }
      throw error;
    }
  }

  private async takeBackAsync(stored: StoredSend, answered: readonly PersonFlag[], transaction: SqlTransaction): Promise<void> {
    const { message, pending, opening, joined, flags } = stored;
    if (Object.isNull(await this.messages.findAsync(message.id, transaction)) || await this.isTakenBackAsync(pending, transaction))
      return;
    const later = await this.messages.listAsync(new MessageListParams(message.chatId, message.sequence + pending.length), transaction);
    if (later.length > 0)
      await this.cancelUnsentAsync(pending, transaction);
    else {
      await this.chats.removeFromAsync(message.chatId, message.sequence, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, AttachmentNames.sent(message.attachments.map(t => t.path)), transaction);
      await this.removeJoinedAsync(joined, transaction);
      if (!Object.isNull(opening))
        await this.chats.giveTitleAsync(message.chatId, Resources.defaultChatTitle, transaction);
    }
    const left = new Set((flags?.flags ?? answered).map(t => t.id));
    for (const flag of answered.filter(t => !left.has(t.id)))
      await this.context.personFlags.addAsync(flag, transaction);
  }

  private async isTakenBackAsync(pending: readonly ReplyWork[], transaction: SqlTransaction): Promise<boolean> {
    for (const { message } of pending)
      if ((await this.messages.findAsync(message.id, transaction))?.status === MessageStatus.Cancelled)
        return true;
    return false;
  }

  private async removeJoinedAsync(joined: readonly ChatMember[], transaction: SqlTransaction): Promise<void> {
    for (const member of joined) {
      const params = new ChatMemberParams(member.chatId, member.teammateId);
      const now = await this.chats.findMemberAsync(params, transaction);
      const answers = (await this.requireChatAsync(member.chatId, transaction)).responder?.teammateId === member.teammateId;
      if (!answers && JSON.stringify(now?.toJson()) === JSON.stringify(member.toJson()))
        await this.chats.removeMemberAsync(params, transaction);
    }
  }

  private async cancelUnsentAsync(pending: readonly ReplyWork[], transaction: SqlTransaction): Promise<void> {
    const now = new Date().toISOString();
    for (const { message } of pending)
      await this.messages.updateAsync(message.withDetail(new MessageDetail(message.details.length, DetailKind.Note, Resources.messageTakenBack, null, now))
        .withStatus(MessageStatus.Cancelled, now), transaction);
  }

  private static openingOf(chat: Chat, sequence: number, text: string, attachments: readonly MessageAttachment[]): string | null {
    const opening = [text, ...attachments.map(t => t.name)].join(Resources.lineSeparator);
    return sequence === 0 && chat.title === Resources.defaultChatTitle && !chat.titleChosen && !String.isNullOrWhitespace(opening) ? opening : null;
  }

  private static titleModelOf(item: ReplyWork | undefined): TitleModel | null {
    const provenance = item?.message.provenance ?? null;
    return Object.isUndefined(item) || Object.isNull(provenance) ? null : new TitleModel(item.provider, provenance.requested.kind, provenance.requested.model);
  }

  public async planSendAsync(params: MessageSendParams, prepare: boolean, allowedFor: ReplyWork | null = null,
    outside: MessageSender | null = null, transaction?: SqlTransaction, place: GroupPlace | null = null): Promise<SendPlan> {
    const chat = await this.requireChatAsync(params.chatId, transaction);
    const folder = await this.requireWorkFolderAsync(chat, prepare, transaction);
    const origin = Object.isNull(params.senderToken) ? null : allowedFor ?? this.requireTurn(params.senderToken);
    const sender = Object.isNull(origin) ? null : await this.senderOfAsync(origin, transaction);
    const group = this.findGroup(chat.id);
    const busy = !Object.isNull(await this.savingSends.findOpenReplyAsync(chat.id, transaction)) || !Object.isNull(group);
    if (busy && (Object.isNull(group) || (Object.isNull(sender) && Object.isNull(place))))
      throw new ReplyInProgressException(chat);

    const ownerId = chat.organizationChat?.teammateId ?? null;
    const fixedTo = Object.isNull(sender) ? ownerId : null;
    const mentions: Teammate[] = [];
    for (const id of Object.isNull(fixedTo) ? new Set(params.mentionedTeammateIds) : [])
      mentions.push(await this.requireTeammateAsync(id, transaction));
    const available = (await this.teammates.listAsync(transaction)).map(t => new TeammateMention(t.id, t.name));
    const matches = !Object.isNull(fixedTo) || (!Object.isNull(outside) ? mentions.length === 0
      : MentionCheck.matches(params.text, mentions.map(t => t.id), available, !Object.isNull(sender)));
    if (!matches)
      throw new ServiceException(ErrorCode.Conflict, Resources.mentionsChanged, []);
    const addressed = new Set(Object.isNull(sender) ? params.mentionedTeammateIds
      : MentionResolver.resolveAddressed(params.text, available).map(t => t.teammateId));
    const called = Object.isNull(ownerId) ? mentions.filter(t => addressed.has(t.id) && t.id !== sender?.teammateId) : [];
    const answered = Object.isNull(sender) ? await this.context.personFlags.answeredAsync(chat.id, params.answeredFlagIds, transaction) : [];
    for (const { teammateId } of Object.isNull(ownerId) ? answered : [])
      if (!Object.isNull(teammateId) && !called.some(t => t.id === teammateId))
        called.push(await this.requireTeammateAsync(teammateId, transaction));
    const responderId = Object.isNull(ownerId) ? params.responderTeammateId : fixedTo;
    const asker = answered.some(t => Object.isNull(t.teammateId)) ? await this.askerOfAsync(chat, params, transaction) : null;
    const answersDefault = !Object.isNull(asker);
    const responder = called.length > 0 || answersDefault || Object.isNull(responderId) ? null : await this.requireTeammateAsync(responderId, transaction);
    const answersItself = !Object.isNull(responder) && responder.id === sender?.teammateId;
    if (called.length === 0 && !Object.isNull(responder) && !answersItself && Object.isNull(ownerId)
      && Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chat.id, responder.id), transaction)))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatMemberNotFound(chat.title), [chat.id, responder.id]);
    const byChoice = called.length === 0 && !Object.isNull(sender) && Object.isNull(responder)
      && (Object.isNull(params.requested) || !Object.isNull(ownerId));
    const usable = byChoice ? await this.usableResponderOfAsync(chat, sender, transaction) : null;
    const choice = usable?.responder ?? asker;
    const replier = called.length > 0 || answersItself ? null : byChoice ? usable?.teammate ?? null : responder;
    const participants: Teammate[] = [];
    for (const participant of called.length > 0 ? called : Object.isNull(replier) ? [] : [replier])
      participants.push(await this.chats.teammateInAsync(participant, chat.id, transaction));
    const defaultReplies = answersDefault
      || (called.length === 0 && !answersItself && (byChoice ? !Object.isNull(usable) && Object.isNull(usable.teammate) : Object.isNull(responder)));
    const defaultReply = defaultReplies ? choice?.requested ?? params.requested : null;
    const providerId = Object.isNull(choice) ? params.providerId : choice.providerId;
    if (Object.isNull(sender) && Object.isNull(providerId) && !Object.isNull(defaultReply))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProviderRequired(defaultReply.kind), [defaultReply.kind]);
    let signedOut: ReadonlySet<string> = new Set();
    if (Object.isNull(sender)) {
      const responders = Object.isNull(defaultReply) ? participants : [...participants, null];
      await this.refuseDisabledAsync(responders, providerId, transaction);
      signedOut = await this.refuseSignedOutAsync(responders, providerId, folder.path, transaction);
    }
    const hop = Object.isNull(origin) ? 0 : origin.hop + 1;
    const turns = Object.isNull(origin) ? 1 : origin.turns + 1;
    const limit = Object.isNull(sender) ? Number.POSITIVE_INFINITY : this.readHopLimit();
    const turnLimit = Object.isNull(sender) ? Number.POSITIVE_INFINITY : this.readTurnLimit();
    if (!Object.isNull(sender) && !Object.isNull(defaultReply) && hop <= limit && turns <= turnLimit)
      await this.resolveProviderAsync(defaultReply, providerId, transaction);
    return new SendPlan(chat, folder, origin, sender, group, mentions, called, participants, defaultReply, providerId, hop, limit, turns, turnLimit, signedOut);
  }

  public async askOfAsync(plan: SendPlan, params: MessageSendParams, transaction?: SqlTransaction): Promise<SendAsk> {
    const starts: string[] = [];
    const responders: string[] = [];
    const folder = CommandWrites.folderKey(plan.folder.path, new ToolPaths([plan.folder.path]));
    const bound: JsonValue[] = [plan.chat.id, folder, plan.stopped];
    if (plan.stopped)
      starts.push(Resources.sendStopsAtLimit);
    else {
      if (!Object.isNull(plan.defaultReply)) {
        const settings = plan.defaultReply;
        const provider = await this.resolveProviderAsync(settings, plan.providerId, transaction);
        const planFirst = await this.plansFirstAsync(plan.chat.id, settings.kind, null, transaction);
        starts.push(Resources.sendDefaultTeammate);
        responders.push(this.responderOf(Resources.sendDefaultTeammate, settings.kind, provider, settings.mode, planFirst));
        bound.push([null, settings.kind, ...SendPlanner.accountOf(provider), settings.mode, planFirst]);
      }
      for (const participant of plan.participants) {
        const provider = await this.startingProviderOfAsync(participant, plan.chat.id, transaction);
        if (Object.isNull(provider) || !this.canReply(provider))
          continue;
        const mode = await this.chatModeOfAsync(participant, provider.kind, plan.chat.id, false, transaction);
        const planFirst = await this.plansFirstAsync(plan.chat.id, provider.kind, participant.id, transaction);
        starts.push(participant.name);
        responders.push(this.responderOf(participant.name, provider.kind, provider, mode, planFirst));
        bound.push([participant.id, provider.kind, ...SendPlanner.accountOf(provider), mode, planFirst]);
      }
    }
    bound.push(SendPlanner.digestOf(params.text));
    if (params.attachments.length > 0)
      bound.push(params.attachments.map(t => SendPlanner.digestOf(JSON.stringify([t.name, t.mediaType, t.data, t.path, t.grant]))));
    const title = plan.chat.title;
    return new SendAsk(plan.chat.id, title, Resources.formatSendMessageRequest(title),
      starts.length === 0 ? Resources.sendStartsNoOne : starts.join(Resources.sendStartsSeparator), folder,
      responders.join(Resources.lineSeparator), SendPlanner.digestOf(JSON.stringify(bound)));
  }

  public async startingProviderOfAsync(called: Teammate, chatId: string, transaction?: SqlTransaction): Promise<Provider | null> {
    const teammate = await this.chats.teammateInAsync(called, chatId, transaction);
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id), transaction);
    const current = Object.isNull(member) || Object.isNull(member.nativeSessionId) ? null : member.sessionProviderId ?? teammate.providerId;
    const entry = await this.sustain.chooseAsync(teammate, new TeammateFallback(teammate.providerId, teammate.model), new Set<string>(), current, transaction);
    return this.providers.findAsync(entry.providerId, transaction);
  }

  private responderOf(name: string, kind: string, provider: Provider | null, mode: string | null, planFirst: boolean): string {
    const adapter = this.registry.get(kind);
    const kindName = adapter.descriptor.displayName;
    const chosen = mode ?? adapter.defaultMode;
    const modeName = adapter.modes.find(t => t.id === chosen)?.name ?? chosen ?? Resources.sendDefaultMode;
    return Resources.formatSendResponder(name, Object.isNull(provider) ? kindName : Resources.formatSendProvider(provider.label, kindName), modeName, planFirst);
  }

  private static accountOf(provider: Provider | null): JsonValue[] {
    return Object.isNull(provider) ? [null] : [provider.id, provider.profileDir, provider.apiKeyId, provider.serverAddress, provider.identity?.email ?? null];
  }

  private static digestOf(text: string): string {
    return createHash("sha256").update(text).digest("hex");
  }

  private async askerOfAsync(chat: Chat, params: MessageSendParams, transaction?: SqlTransaction): Promise<ChatResponder | null> {
    if (!Object.isNull(chat.organizationChat))
      return null;
    if (!Object.isNull(params.requested))
      return new ChatResponder(null, params.requested, params.providerId);
    const kept = chat.defaultSettings;
    return Object.isNull(kept) || Object.isNull(await this.findProviderAsync(kept.providerId, transaction)) ? null : kept;
  }

  public async answeringSettingsOfAsync(params: MessageSendParams): Promise<RequestedSettings | null> {
    const answered = await this.context.personFlags.answeredAsync(params.chatId, params.answeredFlagIds);
    const asker = answered.some(t => Object.isNull(t.teammateId)) ? await this.askerOfAsync(await this.requireChatAsync(params.chatId), params) : null;
    return Object.isNull(asker) ? null : asker.requested;
  }

  private async usableResponderOfAsync(chat: Chat, sender: MessageSender, transaction?: SqlTransaction): Promise<UsableResponder | null> {
    const chosen = Object.isNull(chat.organizationChat) ? chat.responder : new ChatResponder(chat.organizationChat.teammateId);
    if (Object.isNull(chosen))
      return null;
    if (!Object.isNull(chosen.teammateId)) {
      const teammate = await this.teammates.findAsync(chosen.teammateId, transaction);
      return chosen.teammateId === sender.teammateId || Object.isNull(teammate) || (Object.isNull(chat.organizationChat)
        && Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chat.id, chosen.teammateId), transaction))) ? null : new UsableResponder(chosen, teammate);
    }
    const kind = chosen.requested?.kind;
    const provider = await this.findProviderAsync(chosen.providerId, transaction);
    return Object.isUndefined(kind) || (Object.isNull(sender.teammateId) && sender.chatId === chat.id) || !this.registry.has(kind)
      || provider?.kind !== kind || provider?.enabled !== true ? null : new UsableResponder(chosen, null);
  }

  public async senderOfAsync(turn: ReplyWork, transaction?: SqlTransaction): Promise<MessageSender> {
    const reply = turn.message;
    if (Object.isNull(reply.teammateId)) {
      const provenance = turn.provenance;
      const kind = this.registry.get(provenance.requested.kind).descriptor.displayName;
      const provider = (await this.providers.listAsync(transaction)).find(t => t.id === provenance.providerId);
      const named = Object.isUndefined(provider) ? kind : Resources.formatProviderSender(kind, provider.label);
      return new MessageSender(reply.chatId, null, MessageSender.allowsDefaultName(named) ? named : kind);
    }
    const teammate = await this.requireTeammateAsync(reply.teammateId, transaction);
    return new MessageSender(reply.chatId, teammate.id, teammate.name);
  }

  private async refuseDisabledAsync(participants: readonly (Teammate | null)[], providerId: string | null, transaction?: SqlTransaction): Promise<void> {
    for (const participant of participants) {
      const provider = await this.findProviderAsync(participant?.providerId ?? providerId, transaction);
      if (Object.isNull(provider) || provider.enabled)
        continue;
      throw Object.isNull(participant)
        ? new ServiceException(ErrorCode.Unavailable, Resources.formatProviderDisabled(provider.label), [provider.id])
        : new ServiceException(ErrorCode.Unavailable, Resources.formatTeammateProviderDisabled(participant.name, provider.label), [participant.id, provider.id]);
    }
  }

  private async refuseSignedOutAsync(responders: readonly (Teammate | null)[], providerId: string | null, folder: string,
    transaction?: SqlTransaction): Promise<ReadonlySet<string>> {
    const signedOut: Provider[] = [];
    for (const responder of responders) {
      const provider = await this.findProviderAsync(responder?.providerId ?? providerId, transaction);
      if (Object.isNull(provider) || !(signedOut.some(t => t.id === provider.id) || await this.isSignedOutAsync(provider, folder)))
        continue;
      if (Object.isNull(responder))
        throw this.signedOutRefusalOf(provider);
      signedOut.push(provider);
    }
    const first = signedOut.at(0);
    if (!Object.isUndefined(first) && signedOut.length === responders.length)
      throw this.signedOutRefusalOf(first);
    return new Set(signedOut.map(t => t.id));
  }

  private async isSignedOutAsync(provider: Provider, folder: string): Promise<boolean> {
    if (provider.authStatus !== AuthStatus.LoggedOut || !this.registry.has(provider.kind) || this.registry.uses.isHeld(provider.kind))
      return false;
    const adapter = this.registry.get(provider.kind);
    const list = await this.registry.usingAsync(adapter, () => adapter.listModels(provider, false, folder)).catch(() => null);
    return list?.saysSignedOut === true;
  }

  private signedOutRefusalOf(provider: Provider): ServiceException {
    return new ServiceException(ErrorCode.Unavailable, Resources.formatProviderNotSignedIn(this.registry.get(provider.kind).descriptor.displayName), [provider.id]);
  }

  private async refuseUnrestrictedAsync(requested: RequestedSettings, mode: string, providerId: string | null): Promise<void> {
    const adapter = this.registry.get(requested.kind);
    const provider = await this.resolveProviderAsync(requested, providerId);
    const list = await this.registry.usingAsync(adapter, () => adapter.listModels(provider));
    if (list.modes.some(t => t.id === mode && t.unrestricted))
      throw new ServiceException(ErrorCode.Unauthorized, Resources.unrestrictedModeRefused, [requested.kind, mode]);
  }

  private static ignore(): void { }
}
