/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { ChatIdParams, ChatRewindScope, type Chat, ChatMemberParams, type ChatRewindParams, ChatRewindResult, ChatRewoundPayload,
  DetailKind, ErrorCode, Event, EventName, ForkedSession, type Message, MessageAuthor, MessageStatus, PlainReplyReader, type Project } from "@noldova/teamrun.protocol";

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { TimeoutException } from "../../exceptions/timeout.exception.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { CheckpointRestore } from "../../models/checkpoint-restore.js";
import { ForkRequest } from "../../models/fork-request.js";
import { ReplyProvenance } from "../../models/reply-provenance.js";
import { RestorePlan } from "../../models/restore-plan.js";
import { RewoundChat } from "../../models/rewound-chat.js";
import { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";
import { OwnFiles } from "../removals/own-files.js";
import type { HandoverSummaries } from "../sustain/handover-summaries.js";
import type { EngineServices } from "./engine-services.js";
import { ParticipantContext } from "./participant-context.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";
import { ReplyRun } from "./reply-run.js";

export class KeptSessions {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly removals: AttachmentRemovals;
  private readonly summaries: HandoverSummaries;
  private readonly nativeSessions: Map<string, Map<string, Set<string>>> = new Map();
  private readonly forgotten: Set<string> = new Set();
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly requireMessageAsync: IEngineCallbacks["requireMessageAsync"];
  private readonly requireWorkFolderAsync: IEngineCallbacks["requireWorkFolderAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks, summaries: HandoverSummaries) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.checkpoints = services.checkpoints;
    this.removals = new AttachmentRemovals(services.context, services.attachments, services.log);
    this.summaries = summaries;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.requireMessageAsync = callbacks.requireMessageAsync;
    this.requireWorkFolderAsync = callbacks.requireWorkFolderAsync;
  }

  public async rewindAsync(params: ChatRewindParams): Promise<ChatRewindResult> {
    const chat = await this.requireChatAsync(params.chatId);
    const folder = await this.requireWorkFolderAsync(chat, true);
    if (!Object.isNull(await this.messages.findOpenReplyAsync(chat.id)))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatReplyInProgress(chat.id), [chat.id]);
    const target = await this.requireTargetAsync(chat, params.messageId);

    const projectLease = this.context.projectActivity.enter(folder.path);
    try {
      const going = await this.messages.listOutlinesAsync(chat.id, target.sequence === 0 ? null : target.sequence - 1);
      const firstReply = await this.firstReplyAsync(going);
      const restored = params.restoreFiles && !Object.isUndefined(firstReply) ? await this.restoreAsync(folder, firstReply, going) : null;
      const rewound = await this.removeFromAsync(chat.id, target.sequence, folder.path, going).catch((error: unknown) => {
        throw Object.isNullOrUndefined(restored?.files) ? error
          : new ServiceException(ErrorCode.Internal,
            Resources.formatRewindNotSavedAfterRestore(error instanceof Error ? error.message : String(error)), [], { cause: error });
      });
      this.summaries.forgetFrom(chat.id, target.sequence);
      await this.removals.finishAsync(KeptSessions.sentNamesOf(rewound.removed.filter(t => t.id !== target.id || t.author !== MessageAuthor.User)),
        t => Resources.formatSentFilesNotRemoved(chat.id, Resources.formatFailureReason(t)));
      this.context.reclaimSpace();
      this.events.publish(new Event(EventName.ChatRewound, new ChatRewoundPayload(chat.id, target.sequence).toJson()));
      this.events.publish(new Event(EventName.StateInvalidated, null));

      return new ChatRewindResult(rewound.chat, rewound.removed.map(t => t.id), restored?.files ?? null, rewound.isForked, restored?.refusal ?? null);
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
    const chat = await this.requireChatAsync(params.chatId);
    const folder = await this.requireWorkFolderAsync(chat, false);
    const target = await this.requireTargetAsync(chat, params.messageId);
    const going = await this.messages.listOutlinesAsync(chat.id, target.sequence === 0 ? null : target.sequence - 1);
    const firstReply = await this.firstReplyAsync(going);
    const replies = await this.countShownAsync(going, params);
    if (!params.restoreFiles || Object.isUndefined(firstReply) || Object.isNull(this.checkpoints))
      return new ChatRewindScope(null, replies);
    const plan = await this.planRestoreAsync(folder, firstReply, going);
    return new ChatRewindScope(plan instanceof RestorePlan ? plan.wholeFolderReason : null, replies);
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

  public async releaseProjectAsync(project: Project): Promise<void> {
    await this.releaseCheckpointsAsync(project.id, project.rootPath);
  }

  private async releaseCheckpointsAsync(projectId: string, rootPath: string, signal?: AbortSignal): Promise<void> {
    if (Object.isNull(this.checkpoints))
      return;
    try {
      OwnFiles.requireName(projectId);
      const [used] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectProjectById, [projectId]));
      if (!Object.isUndefined(used) || await this.checkpoints.deleteAsync(new WorkFolder(projectId, rootPath), signal))
        await this.context.owedRemovals.settleAsync(OwedRemovalKind.Project, [projectId]);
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
      for (const { name } of await owed.listAsync(OwedRemovalKind.ChatFolder))
        if (!signal.aborted)
          await this.releaseFolderAsync(name, signal);
      for (const { name, path } of await owed.listAsync(OwedRemovalKind.Project))
        if (!signal.aborted && !Object.isNull(path))
          await this.releaseCheckpointsAsync(name, path, signal);
      for (const { name } of await owed.listAsync(OwedRemovalKind.Scratch))
        if (!signal.aborted)
          await this.releaseScratchAsync(name);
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

  private closeSessions(kind: string, nativeSessionIds: readonly string[]): void {
    if (!this.registry.has(kind))
      return;
    const adapter = this.registry.get(kind);
    void Promise.resolve().then(() => adapter.closeSessions?.(nativeSessionIds)).catch((error: unknown) => {
      this.log?.write(Resources.formatKeptSessionsNotClosed(kind, Resources.formatFailureKind(error)));
    });
  }

  private async requireTargetAsync(chat: Chat, messageId: string): Promise<Message> {
    const target = await this.messages.findAsync(messageId);
    if (Object.isNull(target))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(messageId), [messageId]);
    if (target.chatId !== chat.id)
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotInChat(target.id, chat.id), [target.id, chat.id]);
    return target;
  }

  private async restoreAsync(folder: WorkFolder, reply: Message, going: readonly Message[]): Promise<CheckpointRestore> {
    if (Object.isNull(this.checkpoints))
      return CheckpointRestore.refused(Resources.noCheckpointRefusal);
    const plan = await this.planRestoreAsync(folder, reply, going);
    return plan instanceof CheckpointRestore ? plan : await this.checkpoints.restoreAsync(folder, plan.checkpoint, plan.files);
  }

  private async planRestoreAsync(folder: WorkFolder, reply: Message, going: readonly Message[]): Promise<RestorePlan | CheckpointRestore> {
    if (!KeptSessions.ranIn(folder, await this.messages.findCheckpointFolderAsync(reply.id)))
      return CheckpointRestore.refused(Resources.checkpointFolderChangedRefusal);
    const checkpoint = await this.messages.findCheckpointAsync(reply.id);
    if (Object.isNull(checkpoint))
      return CheckpointRestore.refused(Resources.noCheckpointRefusal);
    const replies: Message[] = [];
    let wholeFolderReason = going.some(t => KeptSessions.isUnreadable(t)) ? Resources.wholeFolderPartialEvidenceReason : null;
    for (const t of going.filter(u => u.author === MessageAuthor.Provider)) {
      const message = await this.requireMessageAsync(t.id);
      const folderId = await this.messages.findCheckpointFolderAsync(t.id);
      const taken = await this.messages.findCheckpointAsync(t.id);
      if (Object.isNull(message.startedAt) || !KeptSessions.ranIn(folder, folderId)
        || (Object.isNull(folderId) && Object.isNull(taken) && KeptSessions.endedBeforeItsTurn(message)))
        continue;
      wholeFolderReason ??= KeptSessions.wholeFolderReasonOf(message, taken);
      replies.push(message);
    }
    return new RestorePlan(checkpoint, Object.isNull(wholeFolderReason) ? replies.flatMap(t => ReplyRun.reportedFiles(t.details)) : null, wholeFolderReason);
  }

  private async countShownAsync(going: readonly Message[], params: ChatRewindParams): Promise<number> {
    const replies = going.filter(t => t.author === MessageAuthor.Provider);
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

  private static wholeFolderReasonOf(reply: Message, checkpoint: string | null): string | null {
    if (Object.isNull(checkpoint))
      return Resources.wholeFolderNoCheckpointReason;
    return KeptSessions.isUnreadable(reply) || ReplyRun.hasPartialEvidence(reply.details) ? Resources.wholeFolderPartialEvidenceReason : null;
  }

  private static endedBeforeItsTurn(reply: Message): boolean {
    return Object.isNull(ReplyProvenance.of(reply).nativeSessionId)
      && reply.details.every(t => t.kind === DetailKind.Note || t.kind === DetailKind.Error);
  }

  private static ranIn(folder: WorkFolder, folderId: string | null): boolean {
    return Object.isNull(folderId) || folderId === folder.id;
  }

  private async removeFromAsync(chatId: string, sequence: number, workingDirectory: string, going: readonly Message[]): Promise<RewoundChat> {
    const history = await this.messages.listOutlinesAsync(chatId, null);
    const kept = history.filter(t => t.sequence < sequence && t.author === MessageAuthor.Provider && Object.isNull(t.teammateId));
    const last = kept[kept.length - 1];
    const isReset = !Object.isUndefined(last) && await ParticipantContext.isResetSinceAsync(this.messages, last, sequence);
    const forked = isReset ? null : await this.tryForkAsync(workingDirectory, last, going.filter(t => t.author === MessageAuthor.Provider && Object.isNull(t.teammateId)));
    return await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<RewoundChat> => {
      const members = going.some(t => KeptSessions.isUnreadable(t))
        ? (await this.chats.listMembersAsync(new ChatIdParams(chatId), transaction)).map(t => t.teammateId) : going.map(t => t.teammateId);
      for (const teammateId of new Set(members.filter((id): id is string => !Object.isNull(id)))) {
        const member = new ChatMemberParams(chatId, teammateId);
        if (!Object.isNull(await this.chats.findMemberAsync(member, transaction)))
          await this.chats.setMemberSessionAsync(member, null, false, undefined, transaction);
      }
      const gone = await this.chats.removeFromAsync(chatId, sequence, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, KeptSessions.sentNamesOf(gone), transaction);
      return new RewoundChat(gone, Object.isNull(forked)
        ? await this.chats.setSessionResetAsync(chatId, true, transaction)
        : await this.chats.setForkedSessionAsync(chatId, forked, transaction), !Object.isNull(forked));
    });
  }

  private async tryForkAsync(workingDirectory: string, kept: Message | undefined, removed: readonly Message[]): Promise<ForkedSession | null> {
    const provenance = kept?.provenance;
    if (Object.isNullOrUndefined(provenance) || Object.isNull(provenance.nativeSessionId) || Object.isNull(provenance.nativeTurnId))
      return null;
    if (!this.registry.has(provenance.requested.kind) || !this.registry.get(provenance.requested.kind).descriptor.supportsFork)
      return null;
    if (removed.some(t => !Object.isNullOrUndefined(t.provenance?.nativeSessionId) && t.provenance.nativeSessionId !== provenance.nativeSessionId))
      return null;
    const provider = Object.isNull(provenance.providerId) ? null : await this.providers.findAsync(provenance.providerId);
    if (!Object.isNull(provenance.providerId) && Object.isNull(provider))
      return null;
    try {
      const request = new ForkRequest(provider, workingDirectory, provenance.nativeSessionId, provenance.nativeTurnId, provenance.requested);
      const forked = await this.registry.get(provenance.requested.kind).forkSession(request);
      return new ForkedSession(provenance.requested.kind, provenance.providerId, forked.nativeSessionId, forked.resumeAt);
    }
    catch {
      return null;
    }
  }

  private static sentNamesOf(messages: readonly Message[]): readonly string[] {
    return AttachmentNames.sent(messages.flatMap(t => t.attachments.map(u => u.path)));
  }
}
