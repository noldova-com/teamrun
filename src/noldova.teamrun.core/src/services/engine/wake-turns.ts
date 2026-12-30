/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";
import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type Chat, ChatMemberParams, DetailKind, Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus,
  ObservedSettings, Provenance, RequestedSettings, Resources as ProtocolResources, SenderEnvironment, TeammateFallback } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { ChatWake } from "../../models/chat-wake.js";
import { EndedWork } from "../../models/ended-work.js";
import { Guid } from "../../models/guid.js";
import { PlacedMessage } from "../../models/placed-message.js";
import type { ReplyStep } from "../../models/reply-step.js";
import { ReplyWork } from "../../models/reply-work.js";
import type { SessionReminder } from "../../models/session-reminder.js";
import { TurnRequest } from "../../models/turn-request.js";
import type { TurnWake } from "../../models/turn-wake.js";
import { WakeTurn } from "../../models/wake-turn.js";
import { WakeLink } from "../../models/wake-link.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import { ChatWakes } from "./chat-wakes.js";
import type { ChildRuns } from "./child-runs.js";
import type { EngineServices } from "./engine-services.js";
import type { McpToolCalls } from "./mcp-tool-calls.js";
import type { OwedWakes } from "./owed-wakes.js";
import type { OwnCompactions } from "./own-compactions.js";
import { ParticipantContext } from "./participant-context.js";
import { PlanFirstGate } from "./plan-first-gate.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";
import { ReminderClock } from "./reminder-clock.js";
import type { ReplyAccounts } from "./reply-accounts.js";
import { ReplyOrder } from "./reply-order.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { ReplyRun } from "./reply-run.js";
import type { SessionReminders } from "./session-reminders.js";
import { ReplyOrigins } from "./reply-origins.js";
import type { TurnState } from "./turn-state.js";
import { WaitingMessages } from "./waiting-messages.js";

export class WakeTurns {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly places: ReplyPlaces;
  private readonly state: TurnState;
  private readonly replyHops: Map<string, Map<string, ReplyStep>>;
  private readonly followed: Map<ReplyWork, Promise<ReplyRun>>;
  private readonly toolCalls: McpToolCalls;
  private readonly childRuns: ChildRuns;
  private readonly readIdleCompaction: () => boolean;
  private readonly wakes: ChatWakes;
  private readonly waiting: WaitingMessages;
  private readonly readTurnLimit: () => number;
  private readonly ownCompactions: OwnCompactions;
  private readonly owedWakes: OwedWakes;
  private readonly reminders: SessionReminders;
  private readonly timer: ITimer;
  private readonly sustain: SustainRouter;
  private readonly accounts: ReplyAccounts;
  private readonly findWorkFolderAsync: IEngineCallbacks["findWorkFolderAsync"];
  private readonly findProviderAsync: IEngineCallbacks["findProviderAsync"];
  private readonly wakeRequestedAsync: IEngineCallbacks["wakeRequestedAsync"];
  private readonly modeCeilingRefusalAsync: IEngineCallbacks["modeCeilingRefusalAsync"];
  private readonly wakeReachAsync: IEngineCallbacks["wakeReachAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];
  private readonly adoptSender: IEngineCallbacks["adoptSender"];
  private readonly holdWake: IEngineCallbacks["holdWake"];
  private readonly interruptUnstartedAsync: IEngineCallbacks["interruptUnstartedAsync"];
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly runGroup: IEngineCallbacks["runGroup"];
  private readonly createRun: IEngineCallbacks["createRun"];
  private readonly releaseWake: IEngineCallbacks["releaseWake"];
  private readonly startedRequestedAsync: IEngineCallbacks["startedRequestedAsync"];
  private readonly isIdleAsync: IEngineCallbacks["isIdleAsync"];
  private readonly sendWakesAsync: IEngineCallbacks["sendWakesAsync"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];
  private readonly endedTaskAsync: IEngineCallbacks["endedTaskAsync"];
  private readonly runningTasksAsync: IEngineCallbacks["runningTasksAsync"];
  private readonly taskOwnersOf: IEngineCallbacks["taskOwnersOf"];
  private readonly answerLimitAsync: IEngineCallbacks["answerLimitAsync"];
  private readonly limitRefusalAsync: IEngineCallbacks["limitRefusalAsync"];
  private readonly sharedOfAsync: IEngineCallbacks["sharedOfAsync"];
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly extraFoldersOfAsync: IEngineCallbacks["extraFoldersOfAsync"];
  private readonly isSessionLeft: IEngineCallbacks["isSessionLeft"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, replyHops: Map<string, Map<string, ReplyStep>>,
    followed: Map<ReplyWork, Promise<ReplyRun>>, toolCalls: McpToolCalls, childRuns: ChildRuns, readIdleCompaction: () => boolean, wakes: ChatWakes,
    readTurnLimit: () => number, ownCompactions: OwnCompactions, owedWakes: OwedWakes, reminders: SessionReminders, timer: ITimer,
    sustain: SustainRouter, accounts: ReplyAccounts) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.places = services.places;
    this.state = state;
    this.replyHops = replyHops;
    this.followed = followed;
    this.toolCalls = toolCalls;
    this.childRuns = childRuns;
    this.readIdleCompaction = readIdleCompaction;
    this.wakes = wakes;
    this.waiting = new WaitingMessages(services.context, services.log);
    this.readTurnLimit = readTurnLimit;
    this.ownCompactions = ownCompactions;
    this.owedWakes = owedWakes;
    this.reminders = reminders;
    this.timer = timer;
    this.sustain = sustain;
    this.accounts = accounts;
    this.findWorkFolderAsync = callbacks.findWorkFolderAsync;
    this.findProviderAsync = callbacks.findProviderAsync;
    this.wakeRequestedAsync = callbacks.wakeRequestedAsync;
    this.modeCeilingRefusalAsync = callbacks.modeCeilingRefusalAsync;
    this.wakeReachAsync = callbacks.wakeReachAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.restrictionEpochOf = callbacks.restrictionEpochOf;
    this.adoptSender = callbacks.adoptSender;
    this.holdWake = callbacks.holdWake;
    this.interruptUnstartedAsync = callbacks.interruptUnstartedAsync;
    this.findGroup = callbacks.findGroup;
    this.runGroup = callbacks.runGroup;
    this.createRun = callbacks.createRun;
    this.releaseWake = callbacks.releaseWake;
    this.startedRequestedAsync = callbacks.startedRequestedAsync;
    this.isIdleAsync = callbacks.isIdleAsync;
    this.sendWakesAsync = callbacks.sendWakesAsync;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
    this.endedTaskAsync = callbacks.endedTaskAsync;
    this.runningTasksAsync = callbacks.runningTasksAsync;
    this.taskOwnersOf = callbacks.taskOwnersOf;
    this.answerLimitAsync = callbacks.answerLimitAsync;
    this.limitRefusalAsync = callbacks.limitRefusalAsync;
    this.sharedOfAsync = callbacks.sharedOfAsync;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.extraFoldersOfAsync = callbacks.extraFoldersOfAsync;
    this.isSessionLeft = callbacks.isSessionLeft;
  }

  public async startWakeAsync(source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>, planAccount: number): Promise<WakeTurn | null> {
    const leaveScratch = await this.context.scratchActivity.enterAsync(source.chatId);
    const item = await this.openWakeAsync(source, wake, stoppedTaskIds, planAccount).catch((error: unknown) => {
      leaveScratch();
      throw error;
    });
    if (Object.isNull(item)) {
      leaveScratch();
      return null;
    }
    void item.ended.then(leaveScratch);
    return item.wake;
  }

  private async openWakeAsync(source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>, planAccount: number): Promise<ReplyWork | null> {
    const agentStops = this.state.agentStops;
    if (this.isSessionLeft(source)) {
      if (!WakeTurns.isUnexplained(wake))
        await this.keepLeftAsync(source, wake, stoppedTaskIds);
      return null;
    }
    const due = WakeTurns.isUnexplained(wake) ? await this.reminders.dueAsync(source, this.timer.now()) : [];
    const reminder = due.at(0) ?? null;
    if (agentStops.isStopped) {
      await (Object.isNull(reminder) ? this.keepForLaterAsync(source, wake, stoppedTaskIds, this.stoppedEnding)
        : this.reminders.updateAsync(reminder.missed()));
      return null;
    }
    if (reminder?.isHeld === true) {
      await this.reminders.updateAsync(reminder.missed());
      return null;
    }
    const chat = await this.chats.findAsync(source.chatId);
    if (Object.isNull(chat) || (wake.compaction && !await this.compactsWhenIdleAsync(chat)))
      return null;
    const folder = await this.findWorkFolderAsync(chat, true);
    const teammate = await this.teammates.findAsync(source.teammateId);
    const provenance = source.provenance;
    if (this.state.closing || Object.isNull(folder) || Object.isNull(provenance) || Object.isNull(teammate))
      return null;
    const member = await this.chats.findMemberAsync(new ChatMemberParams(source.chatId, teammate.id));
    if (Object.isNull(member) || (wake.compaction && Object.isNull(member.nativeSessionId)))
      return null;
    const starterIds = Object.isNull(reminder) ? this.ownerIdsOf(source, wake.endedTaskIds) : [reminder.setByMessageId];
    const possibleIds = wake.compaction ? [] : await this.reminders.possibleOwnerIdsAsync(source, this.timer.now());
    const ownerIds = [...starterIds.length === 0 ? [source.id] : starterIds, ...possibleIds];
    const limit = await this.answerLimitAsync(source, undefined, ownerIds);
    const provider = await this.findProviderAsync(provenance.providerId);
    const isOff = provider?.enabled === false;
    if (isOff && !Object.isNull(reminder) && !(await this.accounts.nextInAsync(teammate, source.chatId, limit)).canReply) {
      for (const each of due)
        await this.reminders.updateAsync(each.missed());
      return null;
    }
    if ((!Object.isNull(reminder) || !WakeTurns.isUnexplained(wake)) && (isOff
      || !Object.isNull(await this.limitRefusalAsync(teammate, source.chatId, limit))
      || await this.hasOutlivedLaunchAsync(source, provenance, wake, ownerIds))) {
      if (Object.isNull(reminder))
        await this.keepForLaterAsync(source, wake, stoppedTaskIds, null);
      for (const each of due)
        await this.deliverAsync(source, each);
      return null;
    }
    if (isOff)
      return null;
    if (wake.compaction && !Object.isNull(provider) && await this.sustain.isEntryOutAsync(new TeammateFallback(provider.id, provenance.requested.model)))
      return null;
    const now = new Date().toISOString();
    const payload = {
      source: Resources.wakeSource,
      ...wake.compaction ? { [Resources.idleCompactionField]: true } : {},
      ...Object.isNull(wake.taskId) ? {} : { [ProtocolResources.taskIdField]: wake.taskId },
      ...Object.isNull(wake.command) ? {} : { [ProtocolResources.commandField]: wake.command },
      ...wake.isSubAgent ? { [ProtocolResources.kindField]: ProtocolResources.wakeSubAgentTask } : {},
      ...Object.isNull(wake.description) ? {} : { [ProtocolResources.descriptionField]: wake.description },
      ...ChatWakes.startedByOf(source.id, starterIds, ownerIds)
    };
    const text = wake.compaction ? Resources.idleCompactionNote : !Object.isNull(reminder) ? Resources.reminderNote
      : Resources.formatWakeNote(wake.description, wake.command, wake.isSubAgent);
    const note = new MessageDetail(0, DetailKind.Note, text, payload, now);
    const token = randomBytes(Resources.senderTokenBytes).toString("base64url");
    const requested = await this.wakeRequestedAsync(source, provenance.requested, ownerIds);
    const plansFirst = (): Promise<boolean> => this.plansFirstAsync(source.chatId, requested.kind, source.teammateId);
    const planFirst = await plansFirst();
    const checked = requested.withPlanFirst(planFirst);
    if (!Object.isNull(await this.modeCeilingRefusalAsync(source, checked, ModeGatePath.Wake, ownerIds)))
      return null;
    const turn = new WakeTurn(SenderEnvironment.of(token), planFirst, t => this.adoptSender(t, token), requested.mode,
      () => this.wakeReachAsync(source, provenance, ownerIds), plansFirst, () => this.context.instructionEdits.readTextsAsync(), planAccount);
    const steps = this.replyHops.get(source.chatId);
    const step = steps?.get(source.id);
    if (Object.isUndefined(steps) || Object.isUndefined(step) || this.state.closing)
      return null;
    const activity = this.context.projectActivity;
    const lease = activity.tryEnterTurn(folder.path);
    if (Object.isNull(lease)) {
      const release = this.holdWake(source.id, source.chatId, folder.path);
      try {
        await activity.whenReleasedAsync();
      }
      finally {
        release();
      }
      return this.openWakeAsync(source, wake, stoppedTaskIds, planAccount);
    }
    const wakeId = Guid.createVersion7().toString();
    const placed = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.chats.findAsync(source.chatId, transaction);
      if (Object.isNull(current) || current.projectId !== chat.projectId || Object.isNull(await this.messages.findAsync(source.id, transaction))
        || (wake.followsStop && (wake.precedesReply || await this.isMessageNextAsync(current, source, transaction))))
        return null;
      if (!wake.waitsItsTurn)
        this.places.letAhead(source, wake.precedesReply, wakeId);
      const place = wake.waitsItsTurn ? await this.places.lastAsync(source.chatId, transaction) : await this.places.beforeWaitingAsync(source.chatId, transaction);
      const created = new Message(wakeId, source.chatId, place.sequence,
        MessageAuthor.Provider, source.id, MessageStatus.Pending, [note],
        new Provenance(provider?.id ?? null, requested, new ObservedSettings(null, null, null, null), null, false),
        now, null, null, [], teammate.id, teammate.name, [], null, false, null, false, source.isChatStarted);
      const isAwaited = await this.followLeadsAsync(this.continuedIdsOf(source, wake), created, wake.compaction, now, transaction);
      const stored = isAwaited ? created.withAwaited() : created;
      const moved = await this.places.makeRoomAsync(place, 1, transaction);
      await this.messages.insertAsync(stored, transaction);
      if (!Object.isNull(reminder)) {
        await this.reminders.moveOnAsync(reminder, this.timer.now(), transaction);
        await this.chats.unarchiveAsync(source.chatId, transaction);
      }
      return new PlacedMessage(stored, moved);
    }).catch(async (error: unknown) => {
      activity.leave(lease);
      await this.settleSafelyAsync(source.chatId, () => this.places.letGoOnAsync(wakeId));
      throw error;
    });
    if (Object.isNull(placed)) {
      activity.leave(lease);
      return null;
    }
    this.places.tell(placed.moved, [placed.message]);
    const item = new ReplyWork(placed.message, provider, teammate.role, source, step.hop, turn, null, null, step.turns);
    this.state.opening.add(item);
    if (!wake.waitsItsTurn)
      this.places.openWake(item);
    const refused = await this.checkOpeningAsync(item, source, checked, reminder, ownerIds).catch(async (error: unknown) => {
      activity.leave(lease);
      await this.settleSafelyAsync(source.chatId, () => this.abandonAsync(item));
      throw error;
    }).finally(() => this.state.opening.delete(item));
    const heldByStop = Object.isNull(refused) && agentStops.isStopped;
    if (this.state.closing || heldByStop || !Object.isNull(refused)) {
      activity.leave(lease);
      await this.abandonAsync(item);
      if (heldByStop)
        await (Object.isNull(reminder) ? this.keepForLaterAsync(source, wake, stoppedTaskIds, this.stoppedEnding) : this.reminders.keepMissedAsync(reminder));
      return null;
    }
    const reply = item.message;
    this.state.follow(item);
    this.state.turns.set(token, item);
    this.events.publish(new Event(EventName.MessageCreated, reply.toJson()));
    const group = this.findGroup(source.chatId);
    if (!Object.isNull(group)) {
      this.state.join(group, [item]);
      activity.leave(lease);
      if (!wake.waitsItsTurn) {
        steps.set(reply.id, step);
        this.followAhead(item, turn, folder);
      }
      return item;
    }

    this.runGroup(reply.id, item, folder, lease);
    await this.places.endWakeAsync(item);
    return item;
  }

  private ownerIdsOf(source: Message, taskIds: readonly string[]): readonly string[] {
    return taskIds.flatMap(t => {
      const owners = this.taskOwnersOf(source.chatId, [t]);
      const owed = owners.length === 0 ? this.owedWakes.ownersOf(source.chatId, t) : owners;
      return owed.length === 0 ? [source.id] : owed;
    });
  }

  private async checkOpeningAsync(item: ReplyWork, source: Message, checked: RequestedSettings, reminder: SessionReminder | null,
    ownerIds: readonly string[]): Promise<string | null> {
    await this.places.showWaitingAsync(item);
    if (!Object.isNull(reminder))
      await this.reminders.tellAsync(source.chatId);
    return this.modeCeilingRefusalAsync(source, checked, ModeGatePath.Wake, ownerIds);
  }

  private async abandonAsync(item: ReplyWork): Promise<void> {
    try {
      await this.interruptUnstartedAsync(item.message);
    }
    finally {
      await this.places.endWakeAsync(item);
    }
  }

  private async isMessageNextAsync(chat: Chat, source: Message, transaction: SqlTransaction): Promise<boolean> {
    const later = await this.messages.listOutlinesAsync(chat.id, source.sequence, transaction);
    if (later.some(t => t.author === MessageAuthor.Provider && t.teammateId === source.teammateId && t.inReplyTo !== source.id
      && (t.status === MessageStatus.Pending || t.status === MessageStatus.Running)))
      return true;
    const waiting = await this.waiting.listAsync(chat.id, transaction);
    const answered = await this.context.personFlags.answeredAsync(chat.id, waiting.flatMap(t => t.message.answeredFlagIds), transaction);
    return waiting.some(t => ReplyOrder.addresses(t, source.teammateId, chat, answered));
  }

  private async compactsWhenIdleAsync(chat: Chat): Promise<boolean> {
    if (!this.readIdleCompaction() || !await this.isIdleAsync(chat.id))
      return false;
    return (await this.runningTasksAsync(chat.id)).length === 0;
  }

  private followAhead(item: ReplyWork, wake: WakeTurn, folder: WorkFolder): void {
    item.start();
    const following = this.followWithToolsAsync(item, wake, folder).finally(async () => {
      this.releaseWake(item);
      await this.settleSafelyAsync(item.message.chatId, () => this.places.endWakeAsync(item));
    });
    following.catch(WakeTurns.ignore);
    this.followed.set(item, following);
  }

  public async followWithToolsAsync(item: ReplyWork, wake: WakeTurn, folder: WorkFolder): Promise<ReplyRun> {
    const requested = await this.startedRequestedAsync(item.message);
    const run = this.createRun(item, folder, requested, item.message, new RequestedSettings(requested.kind, requested.model, requested.effort,
      requested.speed, wake.mode, wake.planFirst || requested.planFirst, requested.contextWindow));
    run.beginOn(wake.planAccount);
    run.guardLaunch(new PlanFirstGate(item.message.chatId, item.message.teammateId, new RequestedSettings(requested.kind, requested.model, requested.effort,
      requested.speed, wake.mode, wake.planFirst, requested.contextWindow), null, this.registry, this.restrictionEpochOf, this.plansFirstAsync, this.log));
    wake.selectServersWith((provider, signal) => ReadOnlyLaunch.wokenServersAsync(run, wake, signal, () => this.sharedOfAsync(provider,
      item.message.teammateId, folder.path, item.message.chatId, run, AbortSignal.any([item.run.signal, signal]))));
    const tools = await this.toolCalls.openToolsAsync(item.message, run, SenderEnvironment.read(wake.environment), folder, requested);
    this.state.beginReply(item, run);
    for (const resume of this.state.runWaits.get(item) ?? [])
      resume();
    try {
      await wake.useToolsAsync(tools);
      const extraFolders = await this.extraFoldersOfAsync(await this.requireChatAsync(item.message.chatId), folder.path);
      const resume = async (session: string): Promise<TurnRequest> => new TurnRequest(item.provider, folder.path, Resources.continueAfterExit,
        run.requested, session, [], item.instructions,
        null, wake.environment, false, tools, [], null, token => wake.adoptSender(token), undefined, null,
        false, null, false, null, extraFolders, null, true, await wake.instructionEditsNowAsync(), signal => wake.selectServersAsync(item.provider, signal),
        null, false, false, null, true);
      await run.followAsync(wake, this.registry.get(requested.kind), extraFolders, ReplyOrigins.isCompaction(item.message) ? null : resume);
      if ((await this.messages.findAsync(item.message.id))?.status === MessageStatus.Completed)
        await this.reminders.releaseAsync(item.message.chatId, item.message.teammateId);
      const participants = new ParticipantContext(this.messages, this.teammates, this.chats, this.context.instructionEdits, this.context.personFlags);
      this.ownCompactions.afterTurn(item.message, item.provider, requested, folder.path, participants);
      return run;
    }
    finally {
      try {
        this.toolCalls.closeTools(tools);
      }
      finally {
        await this.childRuns.forgetChildrenAsync(item);
      }
    }
  }

  private async keepLeftAsync(source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>): Promise<void> {
    const dropped = new Set(stoppedTaskIds);
    let starter = wake.endedTaskIds.length === 0 ? await this.messages.findAsync(source.id) : null;
    for (const taskId of wake.endedTaskIds)
      for (const owner of this.ownerIdsOf(source, [taskId]).slice(0, 1)) {
        const started = await this.messages.findAsync(owner);
        if (Object.isNull(started))
          dropped.add(taskId);
        starter ??= started;
      }
    if (!Object.isNull(starter))
      await this.keepForLaterAsync(starter, wake, dropped, Resources.leftTaskEnding);
  }

  private get stoppedEnding(): string {
    return this.state.agentStops.isUpdating ? Resources.updatedTaskEnding : Resources.stoppedTaskEnding;
  }

  private async hasOutlivedLaunchAsync(source: Message, provenance: Provenance, wake: TurnWake, ownerIds: readonly string[]): Promise<boolean> {
    try {
      const reach = await this.wakeReachAsync(source, provenance, ownerIds);
      const hasMoved = !Object.isNull(reach.provider) && !Object.isNull(provenance.providerId) && reach.provider.id !== provenance.providerId;
      return hasMoved || wake.exceeds(reach);
    }
    catch (error) {
      this.log?.write(Resources.formatWakeLaunchUnread(source.chatId, Resources.formatFailureKind(error)));
      return false;
    }
  }

  private async deliverAsync(source: Message, reminder: SessionReminder): Promise<void> {
    await this.settleSafelyAsync(source.chatId, async () => {
      const now = this.timer.now();
      const waiting = ReminderClock.wakeOf(reminder, source.id, null, now);
      const isDelivered = await this.context.database.connection.runInTransactionAsync(async transaction => {
        if (!await this.reminders.isUnchangedAsync(reminder, transaction))
          return false;
        await this.reminders.moveOnAsync(reminder, now, transaction, true);
        await this.wakes.addAsync(waiting, transaction);
        await this.wakes.updateAsync(waiting.settled(ChatWakeState.Ready, ReminderClock.textOf(reminder, null, now), reminder.hop, reminder.turns), transaction);
        return true;
      });
      if (!isDelivered)
        return;
      await this.reminders.tellAsync(source.chatId);
      await this.sendWakesAsync(source.chatId);
    });
  }

  private async endedOfAsync(source: Message, wake: TurnWake, taskId: string, ending: string | null, edits: ReadonlyMap<string, string>): Promise<EndedWork> {
    const name = Resources.formatWakeName(wake.endedTaskNames.get(taskId) ?? wake.description, wake.command);
    const isSubAgent = wake.endedSubAgentIds.includes(taskId);
    const task = Object.isNull(ending) ? await this.endedTaskAsync(source.chatId, taskId) : null;
    if (Object.isNull(task))
      return EndedWork.unread(name, taskId, isSubAgent, ending ?? Resources.movedTaskEnding, edits);
    return isSubAgent ? EndedWork.subAgent(name, taskId, task, await this.messages.findAsync(task.messageId), edits)
      : EndedWork.command(name, taskId, task, edits);
  }

  private async keepForLaterAsync(source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>, ending: string | null): Promise<void> {
    const step = this.replyHops.get(source.chatId)?.get(source.id);
    const taskIds = wake.endedTaskIds.length === 0 ? [Guid.createVersion7().toString()] : wake.endedTaskIds.filter(t => !stoppedTaskIds.has(t));
    if (wake.compaction || taskIds.length === 0 || this.state.closing || Object.isUndefined(step))
      return;
    await this.settleSafelyAsync(source.chatId, async () => {
      const edits = await this.context.instructionEdits.readTextsAsync();
      const ended = new Map<string, EndedWork>();
      for (const taskId of taskIds)
        ended.set(taskId, await this.endedOfAsync(source, wake, taskId, ending, edits));
      await this.context.database.connection.runInTransactionAsync(async transaction => {
        for (const [taskId, work] of ended) {
          const kept = new ChatWake(Guid.createVersion7().toString(), work.isSubAgent ? ChatWakeKind.SubAgent : ChatWakeKind.Command, source.chatId, source.id, source.chatId, [taskId],
            ChatWakeState.Waiting, null, step.hop, new Date().toISOString());
          await this.wakes.addAsync(kept, transaction);
          await this.wakes.updateAsync(kept.settled(ChatWakeState.Ready, work.text, step.hop, step.turns,
            { ...ChatWakes.taskViewOf(work.isSubAgent ? ProtocolResources.wakeSubAgentTask : ProtocolResources.wakeCommandTask, work.name, work.ending, work.quote),
              ...ChatWakes.startedByOf(source.id, this.ownerIdsOf(source, [taskId])) }), transaction);
        }
      });
      await this.sendWakesAsync(source.chatId);
    });
  }

  private continuedIdsOf(source: Message, wake: TurnWake): readonly string[] {
    if (wake.compaction && !wake.precedesReply)
      return [source.id];
    const owners = this.owedWakes.ownersOf(source.chatId, wake.taskId);
    const endsUnowed = owners.length === 0 || wake.endedTaskIds.some(t => this.owedWakes.ownersOf(source.chatId, t).length === 0);
    return endsUnowed && !wake.precedesReply ? [...new Set([...owners, source.id])] : owners;
  }

  private async followLeadsAsync(sourceIds: readonly string[], reply: Message, compaction: boolean, now: string,
    transaction: SqlTransaction): Promise<boolean> {
    let isAwaited = false;
    const watching: ChatWake[] = [];
    for (const state of [ChatWakeState.Waiting, ChatWakeState.Ready, ChatWakeState.Delivered, ChatWakeState.Undeliverable])
      watching.push(...(await this.wakes.listAsync(state, transaction)).filter(t => t.kind === ChatWakeKind.Reply && t.watchedChatId === reply.chatId));
    for (const wake of await this.followedOfEachLeadAsync(watching, sourceIds, transaction)) {
      const continuedIds = sourceIds.filter(t => wake.isContinuedFrom(t));
      if (wake.state !== ChatWakeState.Waiting && wake.turnsSoFar > this.readTurnLimit())
        continue;
      if (compaction) {
        await this.wakes.updateAsync(continuedIds.reduce((t, u) => t.compactedAfter(u, reply.id), wake), transaction);
        continue;
      }
      await (wake.state === ChatWakeState.Waiting
        ? this.wakes.updateAsync(continuedIds.reduce((t, u) => t.continuedBy(u, reply.id), wake), transaction)
        : this.wakes.addAsync(new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Reply, wake.chatId, wake.sourceMessageId, wake.watchedChatId,
          [reply.id], ChatWakeState.Waiting, null, wake.hop, now, null, wake.isQuiet ? wake.turnsSoFar : wake.turnsSoFar + 1,
          continuedIds.map(t => new WakeLink(t, reply.id)), null, null, wake.isQuiet, wake.recipientId, wake.askedId), transaction));
      isAwaited ||= !wake.isQuiet && wake.chatId !== reply.chatId;
    }
    return isAwaited;
  }

  private async followedOfEachLeadAsync(watching: readonly ChatWake[], replyIds: readonly string[], transaction: SqlTransaction): Promise<readonly ChatWake[]> {
    const continued = new Set(watching.filter(t => replyIds.some(u => t.isContinuedFrom(u))));
    const chatIds = new Set([...continued].map(t => t.chatId));
    const waiting: Map<ChatWake, string> = new Map();
    const newest: Map<string, ChatWake> = new Map();
    for (const wake of watching.filter(t => chatIds.has(t.chatId)).toSorted((t, u) => t.createdAt.localeCompare(u.createdAt)))
      if (newest.size > 0 || continued.has(wake)) {
        const lead = `${wake.chatId}:${wake.isQuiet}:${await this.leadOfAsync(wake, transaction)}`;
        newest.set(lead, wake);
        if (wake.state === ChatWakeState.Waiting && continued.has(wake))
          waiting.set(wake, lead);
      }
    const held = new Set(waiting.values());
    return [...waiting.keys(), ...[...newest].filter(([lead, wake]) => continued.has(wake) && !held.has(lead)).map(([, wake]) => wake)];
  }

  private async leadOfAsync(wake: ChatWake, transaction: SqlTransaction): Promise<string | null> {
    const chat = await this.chats.findAsync(wake.chatId, transaction);
    const known = chat?.organizationChat?.teammateId ?? wake.recipientId;
    return known ?? (await this.messages.findAsync(wake.sourceMessageId, transaction))?.teammateId ?? null;
  }

  private static isUnexplained(wake: TurnWake): boolean {
    return !wake.compaction && wake.endedTaskIds.length === 0 && Object.isNull(wake.command) && Object.isNull(wake.description);
  }

  private static ignore(): void { }
}
