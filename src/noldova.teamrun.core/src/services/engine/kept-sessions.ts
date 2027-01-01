/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { ChatIdParams, ChatRewindScope, type Chat, type ChatMember, ChatMemberParams, type ChatRewindParams, ChatRewindResult, ChatRewoundPayload,
  DetailKind, ErrorCode, Event, EventName, ForkedSession, type Message, MessageAuthor, MessageStatus, PlainReplyReader, type Project,
  type Provider, ReplyDivision } from "@noldova/teamrun.protocol";

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import { TimeoutException } from "../../exceptions/timeout.exception.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { CheckpointRestore } from "../../models/checkpoint-restore.js";
import { ForkRequest } from "../../models/fork-request.js";
import { ReplyProvenance } from "../../models/reply-provenance.js";
import { RestoreBlock } from "../../models/restore-block.js";
import { RestorePlan } from "../../models/restore-plan.js";
import { RewindStart } from "../../models/rewind-start.js";
import { RewoundChat } from "../../models/rewound-chat.js";
import { TakenBackSession } from "../../models/taken-back-session.js";
import { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";
import type { HandoverSummaries } from "../sustain/handover-summaries.js";
import type { EngineServices } from "./engine-services.js";
import { ParticipantContext } from "./participant-context.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";
import { ReplyOrigins } from "./reply-origins.js";
import { ReplyRun } from "./reply-run.js";
import type { SessionReminders } from "./session-reminders.js";

export class KeptSessions {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly removals: AttachmentRemovals;
  private readonly summaries: HandoverSummaries;
  private readonly reminders: SessionReminders;
  private readonly nativeSessions: Map<string, Map<string, Set<string>>> = new Map();
  private readonly leftSessions: Map<string, ReadonlySet<string>> = new Map();
  private readonly forgotten: Set<string> = new Set();
  private readonly requireAnswererAsync: IEngineCallbacks["requireAnswererAsync"];
  private readonly findOpenReplyAsync: IEngineCallbacks["findOpenReplyAsync"];
  private readonly requireMessageAsync: IEngineCallbacks["requireMessageAsync"];
  private readonly requireWorkFolderAsync: IEngineCallbacks["requireWorkFolderAsync"];
  private readonly nextSettingsAsync: IEngineCallbacks["nextSettingsAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks, summaries: HandoverSummaries, reminders: SessionReminders) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.checkpoints = services.checkpoints;
    this.removals = new AttachmentRemovals(services.context, services.attachments, services.log);
    this.summaries = summaries;
    this.reminders = reminders;
    this.requireAnswererAsync = callbacks.requireAnswererAsync;
    this.findOpenReplyAsync = callbacks.findOpenReplyAsync;
    this.requireMessageAsync = callbacks.requireMessageAsync;
    this.requireWorkFolderAsync = callbacks.requireWorkFolderAsync;
    this.nextSettingsAsync = callbacks.nextSettingsAsync;
  }

  public async rewindAsync(params: ChatRewindParams, stopChecksAsync: () => Promise<void>): Promise<ChatRewindResult> {
    const chat = await this.requireAnswererAsync(params.chatId);
    const folder = await this.requireWorkFolderAsync(chat, true);
    await this.requireNoReplyAsync(chat);
    const start = await this.startOfAsync(await this.requireTargetAsync(chat, params.messageId));
    await stopChecksAsync();
    await this.requireNoReplyAsync(chat);
    const target = start.message;

    const projectLease = this.context.projectActivity.enter(folder.path);
    try {
      const going = await this.messages.listOutlinesAsync(chat.id, target.sequence === 0 ? null : target.sequence - 1);
      const firstReply = await this.firstReplyAsync(going);
      const restored = params.restoreFiles && !Object.isUndefined(firstReply) ? await this.restoreAsync(folder, firstReply, going) : null;
      const rewound = await this.removeFromAsync(chat, target, folder.path, going).catch((error: unknown) => {
        throw Object.isNullOrUndefined(restored?.files) ? error
          : new ServiceException(ErrorCode.Internal,
            Resources.formatRewindNotSavedAfterRestore(error instanceof Error ? error.message : String(error)), [], { cause: error });
      });
      this.summaries.forgetFrom(chat.id, target.sequence);
      await this.removals.finishAsync(KeptSessions.sentNamesOf(rewound.removed.filter(t => t.id !== start.draft.id || t.author !== MessageAuthor.User)),
        t => Resources.formatSentFilesNotRemoved(chat.id, Resources.formatFailureReason(t)));
      this.context.reclaimSpace();
      this.events.publish(new Event(EventName.ChatRewound, new ChatRewoundPayload(chat.id, target.sequence).toJson()));
      this.events.publish(new Event(EventName.StateInvalidated, null));

      return new ChatRewindResult(rewound.chat, rewound.removed.map(t => t.id), restored?.files ?? null, rewound.isForked, restored?.refusal ?? null,
        start.draft.id === params.messageId ? null : start.draft);
    }
    finally {
      const late = this.checkpoints?.lateRestoreOf(folder) ?? null;
      if (Object.isNull(late))
        this.context.projectActivity.leave(projectLease);
      else {
        this.context.projectActivity.holdForRestore(projectLease);
        void late.then(outcome => {
          this.log?.write(Resources.formatLateRestoreEnded(chat.id, outcome));
          this.context.projectActivity.leave(projectLease);
        });
      }
    }
  }

  public async rewindScopeAsync(params: ChatRewindParams): Promise<ChatRewindScope> {
    const chat = await this.requireAnswererAsync(params.chatId);
    const folder = await this.requireWorkFolderAsync(chat, false);
    const { message: target, reason: startReason } = await this.startOfAsync(await this.requireTargetAsync(chat, params.messageId));
    const going = await this.messages.listOutlinesAsync(chat.id, target.sequence === 0 ? null : target.sequence - 1);
    const firstReply = await this.firstReplyAsync(going);
    const replies = await this.countShownAsync(going, params);
    const taken = await this.takenBackAsync(chat, target, folder.path, going);
    const keepsSession = KeptSessions.keepsSession(taken);
    const lost = taken.filter(t => t.isLost);
    const lostTitle = lost.length === 0 ? null : Resources.formatSessionsLost(lost.map(t => t.name));
    const lostReason = await this.lostReasonAsync(lost, target);
    if (!params.restoreFiles)
      return new ChatRewindScope(null, replies, null, keepsSession, lostTitle, lostReason, startReason);
    if (Object.isUndefined(firstReply))
      return new ChatRewindScope(null, replies, Resources.noReplyToUndoReason, keepsSession, lostTitle, lostReason, startReason);
    const plan = await this.planRestoreAsync(folder, firstReply, going);
    return plan instanceof RestorePlan ? new ChatRewindScope(plan.wholeFolderReason, replies, null, keepsSession, lostTitle, lostReason, startReason)
      : new ChatRewindScope(null, replies, plan.reason, keepsSession, lostTitle, lostReason, startReason);
  }

  public async releaseFolderAsync(chatId: string, signal?: AbortSignal): Promise<void> {
    const folders = this.context.chatFolders;
    try {
      if (!await this.usesFolderAsync(chatId) && !Object.isNull(folders.find(chatId))) {
        if (!Object.isNull(this.checkpoints) && !await this.checkpoints.deleteAsync(new WorkFolder(chatId, folders.pathOf(chatId)), signal)) {
          this.log?.write(Resources.formatChatFolderKept(chatId, Resources.checkpointsHeldUp));
          return;
        }
        if (!await this.usesFolderAsync(chatId))
          folders.remove(chatId);
      }
      await this.context.owedRemovals.settleAsync(OwedRemovalKind.ChatFolder, [chatId]);
    }
    catch (error) {
      this.log?.write(Resources.formatChatFolderKept(chatId, error instanceof TimeoutException ? error.message : Resources.formatFailureKind(error)));
    }
  }

  private async usesFolderAsync(chatId: string): Promise<boolean> {
    const chat = await this.chats.findAsync(chatId);
    return !Object.isNull(chat) && Object.isNull(chat.projectId);
  }

  public releaseProjectAsync(project: Project): Promise<void> {
    return this.releaseProjectCheckpointsAsync(project.id, t => t.deleteAsync(new WorkFolder(project.id, project.rootPath)));
  }

  private async releaseProjectCheckpointsAsync(projectId: string, deleteAsync: (checkpoints: ReplyCheckpoints) => Promise<boolean>): Promise<void> {
    if (Object.isNull(this.checkpoints))
      return;
    try {
      if (await deleteAsync(this.checkpoints))
        await this.context.owedRemovals.settleAsync(OwedRemovalKind.ProjectCheckpoints, [projectId]);
      else
        this.log?.write(Resources.formatProjectCheckpointsKept(projectId, Resources.checkpointsHeldUpForProject));
    }
    catch (error) {
      const reason = error instanceof TimeoutException ? Resources.projectDeleteTimedOut : Resources.formatFailureKind(error);
      this.log?.write(Resources.formatProjectCheckpointsKept(projectId, reason));
    }
  }

  public async countProjectCheckpointsAsync(project: Project, signal?: AbortSignal): Promise<number | null> {
    if (Object.isNull(this.checkpoints))
      return null;
    try {
      return await this.checkpoints.countAsync(new WorkFolder(project.id, project.rootPath), signal);
    }
    catch (error) {
      const reason = error instanceof TimeoutException ? error.message : Resources.formatFailureKind(error);
      this.log?.write(Resources.formatProjectCheckpointsUncounted(project.id, reason));
      return null;
    }
  }

  public async sweepFoldersAsync(signal: AbortSignal): Promise<void> {
    try {
      const owed = this.context.owedRemovals;
      for (const chatId of await owed.listAsync(OwedRemovalKind.ChatFolder))
        if (!signal.aborted)
          await this.releaseFolderAsync(chatId, signal);
      for (const projectId of await owed.listAsync(OwedRemovalKind.ProjectCheckpoints))
        if (!signal.aborted)
          await this.releaseProjectCheckpointsAsync(projectId, t => t.deleteStoredAsync(projectId, signal));
      for (const chatId of await owed.listAsync(OwedRemovalKind.Scratch))
        if (!signal.aborted)
          await this.releaseScratchAsync(chatId);
    }
    catch (error) {
      this.log?.write(Resources.formatOwedFoldersNotRead(Resources.formatFailureKind(error)));
    }
  }

  private async releaseScratchAsync(chatId: string): Promise<void> {
    try {
      if (Object.isNull(await this.chats.findAsync(chatId)))
        this.context.chatScratch.remove(chatId);
      await this.context.owedRemovals.settleAsync(OwedRemovalKind.Scratch, [chatId]);
    }
    catch (error) {
      this.log?.write(Resources.formatScratchFolderKept(chatId, Resources.formatFailureKind(error)));
    }
  }

  public async forgetAsync(chatId: string): Promise<void> {
    for (const [kind, sessionIds] of this.nativeSessions.get(chatId) ?? [])
      this.closeSessions(kind, [...sessionIds]);
    this.nativeSessions.delete(chatId);
    this.leftSessions.delete(chatId);
    this.forgotten.add(chatId);
    await this.releaseScratchAsync(chatId);
  }

  public noteSession(chatId: string, kind: string, nativeSessionId: string | null | undefined): void {
    if (Object.isNullOrUndefined(nativeSessionId))
      return;
    if (this.forgotten.has(chatId)) {
      this.closeSessions(kind, [nativeSessionId]);
      return;
    }
    const kinds = this.nativeSessions.get(chatId) ?? new Map<string, Set<string>>();
    kinds.set(kind, (kinds.get(kind) ?? new Set<string>()).add(nativeSessionId));
    this.nativeSessions.set(chatId, kinds);
  }

  private closeSessions(kind: string, nativeSessionIds: readonly string[], isLeft: boolean = false): void {
    if (!this.registry.has(kind))
      return;
    const adapter = this.registry.get(kind);
    void Promise.resolve().then(() => isLeft && !Object.isUndefined(adapter.leaveSessionsAsync)
      ? adapter.leaveSessionsAsync(nativeSessionIds) : adapter.closeSessions?.(nativeSessionIds)).catch((error: unknown) => {
      this.log?.write(Resources.formatKeptSessionsNotClosed(kind, Resources.formatFailureKind(error)));
    });
  }

  private async requireNoReplyAsync(chat: Chat): Promise<void> {
    if (!Object.isNull(await this.findOpenReplyAsync(chat.id)))
      throw new ReplyInProgressException(chat);
  }

  private async requireTargetAsync(chat: Chat, messageId: string): Promise<Message> {
    const target = await this.messages.findAsync(messageId);
    if (Object.isNull(target))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(messageId), [messageId]);
    if (target.chatId !== chat.id)
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotInChat(target.id, chat.title), [target.id, chat.id]);
    return target;
  }

  private async startOfAsync(target: Message): Promise<RewindStart> {
    const replyId = ReplyDivision.steeredIntoOf(target);
    const reply = Object.isNull(replyId) ? null : await this.messages.findAsync(replyId);
    if (Object.isNull(reply))
      return new RewindStart(target, target, null);
    const asked = Object.isNull(reply.inReplyTo) ? null : await this.messages.findAsync(reply.inReplyTo);
    if (Object.isNull(asked) || asked.author === MessageAuthor.Provider)
      return new RewindStart(reply, target, Resources.rewindToReplyReason);
    return new RewindStart(asked, KeptSessions.isPersons(asked) ? asked : target, Resources.rewindToAskedReason);
  }

  private static isPersons(message: Message): boolean {
    const { sender } = message;
    return message.author === MessageAuthor.User && !ReplyOrigins.isNotice(message)
      && (Object.isNull(sender) || !sender.outside && sender.chatId === message.chatId);
  }

  private async restoreAsync(folder: WorkFolder, reply: Message, going: readonly Message[]): Promise<CheckpointRestore> {
    if (Object.isNull(this.checkpoints))
      return CheckpointRestore.refused(Resources.noCheckpointRefusal);
    const plan = await this.planRestoreAsync(folder, reply, going);
    return plan instanceof RestoreBlock ? CheckpointRestore.refused(plan.refusal) : await this.checkpoints.restoreAsync(folder, plan.checkpoint, plan.files);
  }

  private async planRestoreAsync(folder: WorkFolder, reply: Message, going: readonly Message[]): Promise<RestorePlan | RestoreBlock> {
    if (!KeptSessions.ranIn(folder, await this.messages.findCheckpointFolderAsync(reply.id)))
      return new RestoreBlock(Resources.checkpointFolderChangedRefusal, Resources.folderChangedReason);
    const checkpoint = await this.messages.findCheckpointAsync(reply.id);
    if (Object.isNull(checkpoint) || Object.isNull(this.checkpoints))
      return new RestoreBlock(Resources.noCheckpointRefusal, Resources.noFileCopyReason);
    const replies: Message[] = [];
    let missesFiles = going.some(t => KeptSessions.isUnreadable(t));
    for (const t of going.filter(u => u.author === MessageAuthor.Provider)) {
      const message = await this.requireMessageAsync(t.id);
      const folderId = await this.messages.findCheckpointFolderAsync(t.id);
      const taken = await this.messages.findCheckpointAsync(t.id);
      if (Object.isNull(message.startedAt) || !KeptSessions.ranIn(folder, folderId)
        || (Object.isNull(folderId) && Object.isNull(taken) && KeptSessions.endedBeforeItsTurn(message)))
        continue;
      missesFiles ||= Object.isNull(taken) || KeptSessions.isUnreadable(message) || ReplyRun.hasPartialEvidence(message.details);
      replies.push(message);
    }
    return missesFiles ? new RestorePlan(checkpoint, null, Resources.wholeFolderReason)
      : new RestorePlan(checkpoint, replies.flatMap(t => ReplyRun.reportedFiles(t.details)), null);
  }

  private async countShownAsync(going: readonly Message[], params: ChatRewindParams): Promise<number> {
    const replies: Message[] = [];
    for (const reply of going.filter(t => t.author === MessageAuthor.Provider))
      if (reply.status !== MessageStatus.Completed || !Object.isNull(reply.startedAt) || !(await this.requireMessageAsync(reply.id)).isReadElsewhere)
        replies.push(reply);
    if (Object.isNull(params.emptyTexts))
      return replies.length;
    const emptyTexts = new Set(params.emptyTexts);
    const shown = new Set(await this.messages.listAskedAsync(replies.map(t => t.id)));
    const asked = new Set(going.filter(t => t.author === MessageAuthor.User).map(t => t.id));
    const reader = new PlainReplyReader();
    const quiet: string[] = [];
    for (const reply of replies.filter(t => t.status === MessageStatus.Completed && !asked.has(String(t.inReplyTo))))
      if (reader.isQuietWake(await this.requireMessageAsync(reply.id), emptyTexts, shown.has(reply.id)))
        quiet.push(reply.id);
    const steered = quiet.length === 0 ? new Set<string | null>() : await this.readSteeredAsync(going);
    return replies.length - quiet.filter(t => !steered.has(t)).length;
  }

  private async readSteeredAsync(going: readonly Message[]): Promise<ReadonlySet<string | null>> {
    const steered = new Set<string | null>();
    for (const { id } of going.filter(t => t.author === MessageAuthor.User))
      steered.add(ParticipantContext.steeredIntoOf(await this.requireMessageAsync(id)));
    return steered;
  }

  private async firstReplyAsync(going: readonly Message[]): Promise<Message | undefined> {
    for (const message of going)
      if (message.author === MessageAuthor.Provider
        || (KeptSessions.isUnreadable(message) && !Object.isNull(await this.messages.findCheckpointAsync(message.id))))
        return message;
    return undefined;
  }

  private static isUnreadable(message: Message): boolean {
    return message.details.some(t => t.isUnreadable);
  }

  private static endedBeforeItsTurn(reply: Message): boolean {
    return Object.isNull(ReplyProvenance.of(reply).nativeSessionId)
      && reply.details.every(t => t.kind === DetailKind.Note || t.kind === DetailKind.Error);
  }

  private static ranIn(folder: WorkFolder, folderId: string | null): boolean {
    return Object.isNull(folderId) || folderId === folder.id;
  }

  private async removeFromAsync(target: Chat, first: Message, workingDirectory: string, going: readonly Message[]): Promise<RewoundChat> {
    const chatId = target.id;
    const taken = await this.takenBackAsync(target, first, workingDirectory, going);
    const forks = new Map<TakenBackSession, ForkedSession | null>();
    for (const session of taken)
      forks.set(session, Object.isNull(session.request) ? null : await this.tryForkAsync(session.request));
    const left = new Map(taken.flatMap(t => [...t.left]));
    const hidesReplies = going.some(t => KeptSessions.isUnreadable(t));
    const absent = new Set<TakenBackSession>();
    const rewound = await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<RewoundChat> => {
      const chat = await this.chats.touchAsync(new ChatIdParams(chatId), transaction);
      for (const [session, fork] of forks) {
        const { teammateId, isUntouched, left: own } = session;
        if (isUntouched)
          continue;
        const member = new ChatMemberParams(chatId, teammateId);
        if (Object.isNull(await this.chats.findMemberAsync(member, transaction))) {
          absent.add(session);
          continue;
        }
        await this.chats.takeMemberBackAsync(member, fork, hidesReplies ? null : new Set(own.keys()), transaction);
      }
      await this.reminders.leaveAsync(chatId, new Set(left.keys()), transaction);
      const gone = await this.chats.removeFromAsync(chatId, first.sequence, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, KeptSessions.sentNamesOf(gone), transaction);
      const continued = taken.filter(t => !Object.isNull(t.last) && !absent.has(t));
      return new RewoundChat(gone, chat, continued.length > 0
        && continued.every(t => !t.isLost && (t.isUntouched || t.isResumed || !Object.isNullOrUndefined(forks.get(t)))));
    });
    this.leave(chatId, left);
    for (const [{ teammateId, request, left: ended }, fork] of [...forks].filter(([t]) => !absent.has(t))) {
      const session = [...ended.keys()].at(-1);
      if (!Object.isNull(request) && !Object.isNull(fork))
        this.log?.write(Resources.formatSessionForked(chatId, teammateId, request.nativeSessionId));
      else if (!Object.isUndefined(session))
        this.log?.write(Resources.formatSessionEnded(chatId, teammateId, session, Object.isNull(request) ? Resources.sessionRewoundReason
          : Resources.sessionNotForkedReason));
    }
    return rewound;
  }

  public isLeft(chatId: string, nativeSessionId: string | null | undefined): boolean {
    return !Object.isNullOrUndefined(nativeSessionId) && this.leftSessions.get(chatId)?.has(nativeSessionId) === true;
  }

  private leave(chatId: string, sessions: ReadonlyMap<string, string>): void {
    if (sessions.size === 0)
      return;
    this.leftSessions.set(chatId, new Set([...this.leftSessions.get(chatId) ?? [], ...sessions.keys()]));
    for (const [nativeSessionId, kind] of sessions)
      this.closeSessions(kind, [nativeSessionId], true);
  }

  private static keepsSession(taken: readonly TakenBackSession[]): boolean | null {
    const continued = taken.filter(t => !Object.isNull(t.last));
    return continued.length === 0 ? null : !continued.some(t => t.isLost);
  }

  private async lostReasonAsync(lost: readonly TakenBackSession[], target: Message): Promise<string | null> {
    const context = new ParticipantContext(this.messages, this.teammates, this.chats, this.context.instructionEdits);
    let isWhole = true;
    for (const { last } of lost)
      isWhole &&= !Object.isNull(last) && await context.fitsWholeAsync(last, target);
    const [only, ...others] = lost;
    if (Object.isNullOrUndefined(only?.obstacle))
      return null;
    return others.length > 0 ? Resources.formatSessionsLostReason(isWhole) : Resources.formatSessionLostReason(only.name, only.obstacle, isWhole);
  }

  private async takenBackAsync(chat: Chat, first: Message, workingDirectory: string, going: readonly Message[]): Promise<readonly TakenBackSession[]> {
    const { sequence } = first;
    const history = await this.messages.listOutlinesAsync(chat.id, null);
    const hidesReplies = going.some(t => KeptSessions.isUnreadable(t));
    const taken: TakenBackSession[] = [];
    for (const member of await this.chats.listMembersAsync(new ChatIdParams(chat.id))) {
      const { teammateId } = member;
      const replies = history.filter(t => KeptSessions.isOf(t, member));
      const removed = replies.filter(t => t.sequence >= sequence);
      if (removed.length === 0 && (!hidesReplies || replies.length === 0 && Object.isNull(member.nativeSessionId)))
        continue;
      const newest = replies.findLast(t => t.sequence < sequence && !KeptSessions.endedUnread(t));
      const last = Object.isUndefined(newest) ? null : await this.messages.findAsync(newest.id);
      const isContinued = !Object.isNull(last) && !await ParticipantContext.isResetSinceAsync(this.messages, last, sequence);
      const isUntouched = !hidesReplies && removed.every(t => Object.isNullOrUndefined(t.provenance?.nativeSessionId));
      const name = (await this.teammates.findAsync(teammateId))?.name ?? Resources.unknownTeammate;
      const elsewhere = isContinued && await this.runsElsewhereAsync(member, last, isUntouched) ? Resources.formatSessionElsewhere(name) : null;
      const answer = isContinued && !isUntouched ? await this.forkRequestAsync(workingDirectory, last, removed, name, elsewhere) : elsewhere;
      const request = answer instanceof ForkRequest ? answer : null;
      const left = isUntouched ? new Map<string, string>() : KeptSessions.leftOf(replies, sequence, [member.nativeSessionId, request?.nativeSessionId]);
      const isResumed = !Object.isNull(last) && Object.isString(answer) && !hidesReplies && await this.resumesKeptAsync(member, left, last, first);
      taken.push(new TakenBackSession(teammateId, name, isContinued ? last : null, isUntouched, request,
        Object.isString(answer) && !isResumed ? answer : null, left, isResumed));
    }
    return taken;
  }

  private static isOf(message: Message, member: ChatMember): boolean {
    const session = message.provenance?.nativeSessionId ?? null;
    return message.author === MessageAuthor.Provider && (message.teammateId === member.teammateId || Object.isNull(message.teammateId) && !Object.isNull(session)
      && (session === member.nativeSessionId || session === member.forkedSession?.origin || member.keptSessions.some(t => t.nativeSessionId === session)));
  }

  private async resumesKeptAsync(member: ChatMember, left: ReadonlyMap<string, string>, last: Message, first: Message): Promise<boolean> {
    const next = await this.nextSettingsAsync(member);
    if (Object.isNull(next) || Object.isNull(next.providerId))
      return false;
    const kept = member.keptSessionOn(next.providerId);
    if (Object.isNull(kept) || left.has(kept))
      return false;
    const { kind } = next.requested;
    const context = new ParticipantContext(this.messages, this.teammates, this.chats, this.context.instructionEdits);
    return !Object.isNull(await context.createKeptAsync(last.withSequence(first.sequence), first, kept, kind, [], null))
      && await this.hasSessionAsync(this.registry.get(kind), await this.providers.findAsync(next.providerId), kept, kind);
  }

  private async runsElsewhereAsync(member: ChatMember, last: Message, isUntouched: boolean): Promise<boolean> {
    const next = await this.nextSettingsAsync(member);
    const { providerId, requested: { kind } } = ReplyProvenance.of(last);
    if (Object.isNull(next) || (next.requested.kind === kind && next.providerId === providerId))
      return false;
    if (!next.carriesSession || next.requested.kind !== kind || (isUntouched && Object.isNull(member.nativeSessionId)))
      return true;
    const adapter = this.registry.get(kind);
    return !adapter.descriptor.carriesSessions || Object.isUndefined(adapter.carrySession);
  }

  private static leftOf(replies: readonly Message[], sequence: number, current: readonly (string | null | undefined)[]): ReadonlyMap<string, string> {
    const left = new Map<string, string>();
    for (const { sequence: place, provenance } of replies) {
      const session = provenance?.nativeSessionId;
      if (!Object.isNullOrUndefined(provenance) && !Object.isNullOrUndefined(session) && (place >= sequence || current.includes(session)))
        left.set(session, provenance.requested.kind);
    }
    return left;
  }

  private static endedUnread(reply: Message): boolean {
    return Object.isNullOrUndefined(reply.provenance?.nativeSessionId)
      || Object.isNull(reply.provenance.nativeTurnId) && reply.status !== MessageStatus.Completed;
  }

  private async forkRequestAsync(workingDirectory: string, kept: Message, removed: readonly Message[],
    name: string, elsewhere: string | null): Promise<ForkRequest | string> {
    const provenance = ReplyProvenance.of(kept);
    const { nativeSessionId, nativeTurnId, requested: { kind } } = provenance;
    const newest = removed.findLast(t => !Object.isNullOrUndefined(t.provenance?.nativeSessionId))?.provenance;
    if (!this.registry.has(kind))
      return Resources.formatSessionCannotGoBack(name);
    const adapter = this.registry.get(kind);
    if (!adapter.descriptor.supportsFork)
      return Resources.formatNoSessionFork(adapter.descriptor.displayName);
    if (Object.isNullOrUndefined(nativeSessionId) || Object.isNullOrUndefined(nativeTurnId) || Object.isNull(provenance.providerId)
      || !Object.isNullOrUndefined(newest) && (newest.requested.kind !== kind || newest.providerId !== provenance.providerId))
      return Resources.formatSessionCannotGoBack(name);
    if (!Object.isNull(elsewhere))
      return elsewhere;
    const provider = await this.providers.findAsync(provenance.providerId);
    if (Object.isNull(provider))
      return Resources.formatSessionGone(name);
    const request = new ForkRequest(provider, workingDirectory, nativeSessionId, nativeTurnId, provenance.requested);
    return await this.hasSessionAsync(adapter, provider, nativeSessionId, kind) ? request : Resources.formatSessionGone(name);
  }

  public async hasSessionAsync(adapter: IProviderAdapter, provider: Provider | null, nativeSessionId: string, kind: string): Promise<boolean> {
    try {
      return await adapter.hasSessionAsync?.(provider, nativeSessionId) !== false;
    }
    catch (error) {
      this.log?.write(Resources.formatSessionNotLookedUp(kind, Resources.formatFailureKind(error)));
      return true;
    }
  }

  private async tryForkAsync(request: ForkRequest): Promise<ForkedSession | null> {
    try {
      const adapter = this.registry.get(request.requested.kind);
      const forked = await this.registry.usingAsync(adapter, () => adapter.forkSession(request));
      return new ForkedSession(request.requested.kind, String(request.provider?.id), forked.nativeSessionId, forked.resumeAt)
        .withOrigin(request.nativeSessionId);
    }
    catch {
      return null;
    }
  }

  private static sentNamesOf(messages: readonly Message[]): readonly string[] {
    return AttachmentNames.sent(messages.flatMap(t => t.attachments.map(u => u.path)));
  }
}
