/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute, resolve } from "node:path";
import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import {
  ChatFindHit,
  type ChatFindParams,
  ChatFindResult,
  type ChatFolderAttachParams,
  type ChatListArchivedParams,
  type ChatInheritance,
  type ChatMemberModeParams,
  type ChatMemberSettings,
  type ChatMemberSettingsParams,
  type TeammateFallback,
  ChatMissingFolders,
  type ChatPlanFirstParams,
  Chat,
  ChatMember,
  ChatMemberParams,
  type ChatCreateParams,
  ChatIdParams,
  ChatListMark,
  type ChatListParams,
  type ChatListPartParams,
  type ChatMoveParams,
  type ChatRenameParams,
  ChatResponder,
  type ChatResponderParams,
  ChatSearchHit,
  ChatSearchParams,
  ChatSearchResult,
  CreatedPullRequest,
  CreatedPullRequestList,
  DetailKind,
  ErrorCode,
  ForkedSession,
  type Message,
  type OrganizationChat,
  type ChatPlace,
  MessageSearchHit,
  MessageSearchResult,
  ProfileFolderPath,
  Project,
  Provider,
  Resources as ProtocolResources,
  RunOutput,
  type Teammate,
  TeammateChatSettings,
  type TeammateIdParams,
  type TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { FolderState } from "../../enums/folder-state.js";
import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import type { IBackgroundReader } from "../../interfaces/i-background.reader.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IDraftsService } from "../../interfaces/i-drafts.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import { Guid } from "../../models/guid.js";
import { JsonObjects } from "../../models/json-objects.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { ConnectionReader } from "../connection.reader.js";
import type { DatabaseContext } from "../database-context.js";
import type { MessageTable } from "../messages/message-table.js";
import { OrganizationService } from "../organization/organization.service.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { SearchIndexRebuild } from "../search-index-rebuild.js";
import { StepPace } from "../step-pace.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import { ArchivedChats } from "./archived-chats.js";
import { ChatFolders } from "./chat-folders.js";

export class ChatsService implements IChatsService {
  private readonly context: DatabaseContext;
  private readonly table: MessageTable;
  private readonly drafts: IDraftsService | null;
  private readonly log: ILog | null;
  private readonly background: IBackgroundReader;
  private readonly archived: ArchivedChats;

  public constructor(context: DatabaseContext, drafts: IDraftsService | null = null, log: ILog | null = null,
    background: IBackgroundReader = new ConnectionReader(context)) {
    this.context = context;
    this.table = context.messageTable;
    this.drafts = drafts;
    this.log = log;
    this.background = background;
    this.archived = new ArchivedChats(context);
  }

  public async listAsync(params: ChatListParams, transaction?: SqlTransaction): Promise<readonly Chat[]> {
    const records = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectChatsByProject, [params.projectId]));
    return records.map(t => this.read(t));
  }

  public async listPartAsync(params: ChatListPartParams): Promise<JsonObject> {
    const limit = Resources.chatListPartSize + 1;
    const query = Object.isNull(params.after) ? new SqlQuery(Resources.selectFirstChats, [params.projectId, limit])
      : new SqlQuery(Resources.selectNextChats, [params.projectId, params.after.updatedAt, params.after.id, limit]);
    const records = await this.context.database.connection.queryAsync(query);
    const part = records.slice(0, Resources.chatListPartSize);
    return { [ProtocolResources.chatsField]: part.map(t => this.readStored(t, params.projectId)),
      [ProtocolResources.nextField]: ChatsService.nextOf(records, Resources.updatedAtColumn) };
  }

  public async listArchivedAsync(params: ChatListArchivedParams): Promise<JsonObject> {
    const limit = Resources.chatListPartSize + 1;
    const query = Object.isNull(params.after) ? new SqlQuery(Resources.selectFirstArchivedChats, [limit])
      : new SqlQuery(Resources.selectNextArchivedChats, [params.after.updatedAt, params.after.id, limit]);
    const records = await this.context.database.connection.queryAsync(query);
    return { [ProtocolResources.chatsField]: records.slice(0, Resources.chatListPartSize).map(t => this.read(t).toJson()),
      [ProtocolResources.nextField]: ChatsService.nextOf(records, Resources.archivedAtColumn) };
  }

  public archiveAsync(chatId: string, requireAsync?: (transaction: SqlTransaction) => Promise<void>): Promise<Chat> {
    return this.context.database.connection.runInTransactionAsync(async t => {
      const chat = await this.requireAsync(chatId, t);
      await requireAsync?.(t);
      const place = chat.organizationChat;
      if (!Object.isNull(place) && (await t.queryAsync(new SqlQuery(Resources.selectTeammatePlacement, [place.organizationId, place.teammateId]))).length > 0)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.organizationChatNotArchived, [chatId]);
      return await this.archived.archiveAsync(chat, t);
    });
  }

  public async unarchiveAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return await this.context.database.connection.runInTransactionAsync(t => this.unarchiveAsync(chatId, t));
    await this.archived.takeBackAsync(chatId, transaction);
    return await this.requireAsync(chatId, transaction);
  }

  public seeArchivedAsync(chatId: string): Promise<Chat> {
    return this.context.database.connection.runInTransactionAsync(async t => {
      await this.archived.seeAsync(chatId, t);
      return await this.requireAsync(chatId, t);
    });
  }

  private static nextOf(records: readonly DataRecord[], column: string): JsonValue {
    const last = records.length > Resources.chatListPartSize ? records[Resources.chatListPartSize - 1] : undefined;
    return Object.isUndefined(last) ? null : new ChatListMark(last.readString(column), last.readString(Resources.idColumn)).toJson();
  }

  public async listRecentAsync(limit: number): Promise<readonly Chat[]> {
    return (await this.table.queryAsync(new MessageQuery(Resources.selectRecentChats, [limit], MessageReach.none))).map(t => this.read(t));
  }

  public listEmptyAsync(params: ChatListParams): Promise<readonly Chat[]> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const records = await this.table.queryAsync(new MessageQuery(Resources.selectChatsWithoutMessagesByProject, [params.projectId], MessageReach.none), transaction);
      const empty: Chat[] = [];
      for (const chat of records.map(t => this.read(t))) {
        if (chat.edited)
          continue;
        const draft = (await this.drafts?.readAsync(new ChatIdParams(chat.id), transaction)) ?? null;
        if (Object.isNull(draft) || (String.isNullOrWhitespace(draft.text) && draft.attachments.length === 0 && draft.missing.length === 0))
          empty.push(chat);
      }
      return empty;
    });
  }

  public async findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectChatById, [chatId]));
    if (Object.isUndefined(record))
      return null;

    return this.read(record);
  }

  public async recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!Object.isNull(teammateId))
        await this.context.branchPushes.giveCreatedAsync(teammateId, pullRequest, transaction);
      return await transaction.executeAsync(new SqlQuery(Resources.insertCreatedPullRequest,
        [pullRequest.chatId, pullRequest.url, JSON.stringify(pullRequest.toJson()), pullRequest.createdAt, 0])) > 0;
    });
  }

  public async listPullRequestsAsync(): Promise<CreatedPullRequestList> {
    return new CreatedPullRequestList((await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectCreatedPullRequests, [])))
      .map(t => CreatedPullRequest.fromJson(ChatsService.parse(t))));
  }

  public async findOrganizationChatAsync(chat: OrganizationChat, transaction: SqlTransaction): Promise<Chat | null> {
    const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectOrganizationChat,
      [chat.organizationId, chat.teammateId]));
    return Object.isUndefined(record) ? null : this.read(record);
  }

  public async createAsync(params: ChatCreateParams, transaction?: SqlTransaction, organizationChat: OrganizationChat | null = null,
    members: readonly string[] = []): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return UnflushedTransaction.runFollowedAsync(this.context.database.connection, t => this.createAsync(params, t, organizationChat, members));
    if (!Object.isNull(params.projectId))
      await this.requireProjectAsync(params.projectId, transaction);
    const now = new Date().toISOString();
    const title = Object.isNull(params.title) ? Resources.defaultChatTitle : params.title;
    const id = Guid.createVersion7().toString();
    const folder = Object.isNull(params.projectId) ? this.context.chatFolders.prepare(id) : null;
    const chat = new Chat(id, params.projectId, title, now, now, false, null, null, false, folder, false, [], false, false, null,
      organizationChat, params.place, [], [], [], null, folder);
    const json = JSON.stringify(chat.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.insertChat, [chat.id, chat.projectId, json, now, now]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, chat.id, ChangeOperation.Insert, json, transaction);
    for (const teammateId of new Set([...Object.isNull(params.teammateId) ? [] : [params.teammateId], ...members]))
      await this.insertMemberAsync(new ChatMemberParams(chat.id, teammateId), transaction);
    return chat;
  }

  public async listPlacedAsync(organizationId: string, transaction: SqlTransaction): Promise<readonly Chat[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPlacedChats, [organizationId]))).map(t => this.read(t));
  }

  public async setPlaceAsync(chatId: string, place: ChatPlace | null, transaction: SqlTransaction): Promise<Chat> {
    const placed = (await this.requireAsync(chatId, transaction)).withPlace(place, new Date().toISOString());
    const json = JSON.stringify(placed.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, placed.updatedAt, placed.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, placed.id, ChangeOperation.Update, json, transaction);
    return placed;
  }

  public async renameAsync(params: ChatRenameParams, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.renameAsync(params, t));
    const now = new Date().toISOString();
    const renamed = (await this.requireAsync(params.chatId, transaction)).withChosenTitle(params.title, now);
    const json = JSON.stringify(renamed.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, now, renamed.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, renamed.id, ChangeOperation.Update, json, transaction);
    return renamed;
  }

  public async giveTitleAsync(chatId: string, title: string, transaction?: SqlTransaction): Promise<Chat | null> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.giveTitleAsync(chatId, title, t));
    const chat = await this.findAsync(chatId, transaction);
    if (Object.isNull(chat) || chat.titleChosen)
      return null;
    const titled = chat.withTitle(title, chat.updatedAt);
    const json = JSON.stringify(titled.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, titled.updatedAt, titled.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, titled.id, ChangeOperation.Update, json, transaction);
    return titled;
  }

  public async touchAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return UnflushedTransaction.runFollowedAsync(this.context.database.connection, t => this.touchAsync(params, t));
    const now = new Date().toISOString();
    const chat = await this.requireAsync(params.chatId, transaction);
    const touched = chat.withTitle(chat.title, now);
    const json = JSON.stringify(touched.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, now, touched.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, touched.id, ChangeOperation.Update, json, transaction);
    return touched;
  }

  public async setResponderAsync(params: ChatResponderParams, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.setResponderAsync(params, t));
    const chat = await this.requireAsync(params.chatId, transaction);
    const owner = chat.organizationChat?.teammateId ?? null;
    if (!Object.isNull(owner))
      return chat.responder?.teammateId === owner ? chat : this.storeResponderAsync(chat.withResponder(new ChatResponder(owner)), transaction);
    if (params.start && !Object.isNull(chat.responder))
      return chat;
    const held = chat.responder?.teammateId ?? null;
    if (!params.chosen && Object.isNull(params.responder?.teammateId ?? null) && !Object.isNull(held) &&
      (await transaction.queryAsync(new SqlQuery(Resources.selectMember, [chat.id, held]))).length > 0)
      return chat;
    const teammateId = params.responder?.teammateId ?? null;
    const providerId = params.responder?.providerId ?? null;
    const requested = params.responder?.requested ?? null;
    if (!Object.isNull(teammateId)) {
      const [teammate] = await transaction.queryAsync(new SqlQuery(Resources.selectTeammateById, [teammateId]));
      if (Object.isUndefined(teammate))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(teammateId), [teammateId]);
    }
    if (!Object.isNull(providerId) && !Object.isNull(requested)) {
      const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectProviderById, [providerId]));
      if (Object.isUndefined(record))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(providerId), [providerId]);
      const kind = requested.kind;
      if (Provider.fromJson(ChatsService.parse(record)).kind !== kind)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProviderMismatch(providerId, kind), [providerId, kind]);
    }
    return this.storeResponderAsync(params.chosen ? chat.withResponder(params.responder).asEdited() : chat.withResponder(params.responder), transaction);
  }

  private async storeResponderAsync(chosen: Chat, transaction: SqlTransaction): Promise<Chat> {
    const json = JSON.stringify(chosen.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, chosen.updatedAt, chosen.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, chosen.id, ChangeOperation.Update, json, transaction);
    return chosen;
  }

  public async moveAsync(params: ChatMoveParams, guardAsync: () => Promise<void> = ChatsService.unguardedAsync,
    leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void> = ChatsService.unleftAsync): Promise<Chat> {
    const project = await this.requireProjectAsync(params.projectId);
    for (;;) {
      const chat = await this.requireAsync(params.chatId);
      await this.requireNoOpenReplyAsync(chat.id);
      const roots = await this.rootsOfAsync(chat);
      const moved = Object.isNull(chat.projectId)
        ? await this.copyMoveAsync(params, project.rootPath, chat, roots, guardAsync, leavingAsync)
        : await this.holdingAsync([project.rootPath, ...roots], async () => {
          await guardAsync();
          return this.moveRecordAsync(params, roots, leavingAsync);
        });
      if (!Object.isNull(moved))
        return moved;
    }
  }

  private async copyMoveAsync(params: ChatMoveParams, projectRoot: string, chat: Chat, roots: readonly string[],
    guardAsync: () => Promise<void>, leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat | null> {
    const activity = this.context.projectActivity;
    const folder = this.context.chatFolders.pathOf(chat.id);
    return this.holdingAsync(roots.filter(t => t !== folder), async turns => {
      await guardAsync();
      const holds = activity.enterAll([projectRoot, folder], turns);
      const copies: string[] = [];
      try {
        await this.requireFilesAsync(chat.id, params.expectedFiles);
        await this.context.chatFolders.copyToAsync(chat.id, projectRoot, copies);
        const moved = await this.moveRecordAsync(params, roots, leavingAsync);
        if (Object.isNull(moved))
          await this.removeCopiesAsync(chat.id, copies);
        return moved;
      }
      catch (error) {
        await this.removeCopiesAsync(chat.id, copies);
        throw error;
      }
      finally {
        for (const hold of holds)
          activity.leave(hold);
      }
    });
  }

  private async removeCopiesAsync(chatId: string, copies: readonly string[]): Promise<void> {
    const kept = await ChatFolders.removeCopiesAsync(copies);
    if (kept.length > 0)
      this.log?.write(Resources.formatMoveCopiesKept(chatId, kept));
  }

  private async holdingAsync<T>(roots: readonly string[], actAsync: (turns: readonly string[]) => Promise<T>): Promise<T> {
    const activity = this.context.projectActivity;
    const turns = await activity.enterTurnsAsync(roots);
    try {
      return await actAsync(turns);
    }
    finally {
      for (const turn of turns)
        activity.leave(turn);
    }
  }

  public async requireAttachableAsync(params: ChatFolderAttachParams): Promise<void> {
    if (!isAbsolute(params.folder))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatFolderNotAbsolute(params.folder), [params.folder]);
    const chat = ChatsService.requireProjectless(await this.requireAsync(params.chatId));
    await this.requireNoOpenReplyAsync(chat.id);
  }

  public async attachFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>,
    guardAsync: () => Promise<void> = ChatsService.unguardedAsync, leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void> = ChatsService.unleftAsync): Promise<Chat> {
    await this.requireAttachableAsync(params);
    const folder = resolve(params.folder);
    for (;;) {
      const roots = await this.rootsOfAsync(ChatsService.requireProjectless(await this.requireAsync(params.chatId)));
      const attached = await this.holdingAsync([folder, ...roots], async () => {
        if (await check(folder) !== FolderState.Present)
          throw new ServiceException(ErrorCode.InvalidParams, Resources.formatFolderNotAttached(folder), [folder]);
        await guardAsync();
        return this.changeFolderAsync(params.chatId, roots, t => ChatsService.requireProjectless(t).withAttachedFolder(folder, new Date().toISOString()),
          leavingAsync);
      });
      if (!Object.isNull(attached))
        return attached.withFolder(folder);
    }
  }

  public async addFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>): Promise<Chat> {
    if (!isAbsolute(params.folder))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatFolderNotAbsolute(params.folder), [params.folder]);
    const folder = resolve(params.folder);
    await this.requireAsync(params.chatId);
    if (await check(folder) !== FolderState.Present)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatFolderNotAdded(folder), [folder]);
    return this.updateSessionAsync(params.chatId, t => t.extraFolders.some(u => ProfileFolderPath.isSame(u, folder)) ? t
      : t.withExtraFolders([...t.extraFolders, folder], new Date().toISOString()).asEdited());
  }

  public removeFolderAsync(params: ChatFolderAttachParams): Promise<Chat> {
    return this.updateSessionAsync(params.chatId, t => !t.extraFolders.some(u => ProfileFolderPath.isSame(u, params.folder)) ? t
      : t.withExtraFolders(t.extraFolders.filter(u => !ProfileFolderPath.isSame(u, params.folder)), new Date().toISOString()).asEdited());
  }

  public async checkFoldersAsync(params: ChatIdParams, check: (path: string) => Promise<FolderState>): Promise<ChatMissingFolders> {
    const folders = (await this.requireAsync(params.chatId)).extraFolders;
    const states = await Promise.all(folders.map(t => check(t)));
    return new ChatMissingFolders(params.chatId, folders.filter((_, index) => states[index] !== FolderState.Present));
  }

  public async detachFolderAsync(params: ChatFolderAttachParams, guardAsync: () => Promise<void> = ChatsService.unguardedAsync,
    leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void> = ChatsService.unleftAsync): Promise<Chat> {
    for (;;) {
      const chat = await this.requireAsync(params.chatId);
      const attached = chat.attachedFolder;
      if (Object.isNull(attached))
        return chat;
      if (!ProfileFolderPath.isSame(attached, params.folder))
        throw new ServiceException(ErrorCode.Conflict, Resources.formatFolderNotDetached(params.folder, attached), [params.folder, attached]);
      await this.requireNoOpenReplyAsync(chat.id);
      const roots = await this.rootsOfAsync(chat);
      const detached = await this.holdingAsync(roots, async () => {
        await guardAsync();
        return this.changeFolderAsync(chat.id, roots, t => t.withAttachedFolder(null, new Date().toISOString()), leavingAsync);
      });
      if (!Object.isNull(detached))
        return detached.withFolder((await this.unattachedRootAsync(detached)) ?? this.context.chatFolders.pathOf(chat.id));
    }
  }

  private changeFolderAsync(chatId: string, roots: readonly string[], change: (chat: Chat) => Chat,
    leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat | null> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!await this.isAtAsync(chatId, roots, transaction))
        return null;
      await this.requireNoOpenReplyAsync(chatId, transaction);
      await leavingAsync(await this.requireAsync(chatId, transaction), transaction);
      return this.updateSessionAsync(chatId, t => change(t).asEdited(), transaction);
    });
  }

  private async isAtAsync(chatId: string, roots: readonly string[], transaction: SqlTransaction): Promise<boolean> {
    const current = await this.rootsOfAsync(await this.requireAsync(chatId, transaction), transaction);
    return current.length === roots.length && current.every((t, index) => t === roots[index]);
  }

  private static unguardedAsync(): Promise<void> {
    return Promise.resolve();
  }

  private static unleftAsync(): Promise<void> {
    return Promise.resolve();
  }

  private static requireProjectless(chat: Chat): Chat {
    if (!Object.isNull(chat.projectId))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatChatInProject(chat.title), [chat.id]);
    return chat;
  }

  private async moveRecordAsync(params: ChatMoveParams, roots: readonly string[], leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat | null> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireProjectAsync(params.projectId, transaction);
      if (!await this.isAtAsync(params.chatId, roots, transaction))
        return null;
      const chat = await this.requireAsync(params.chatId, transaction);
      await this.requireNoOpenReplyAsync(chat.id, transaction);
      await leavingAsync(chat, transaction);
      const now = new Date().toISOString();
      const moved = chat.withProjectId(params.projectId, now).asEdited();
      const json = JSON.stringify(moved.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateChatProject, [moved.projectId, json, now, moved.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, moved.id, ChangeOperation.Update, json, transaction);
      await this.context.owedRemovals.addAsync(OwedRemovalKind.ChatFolder, [moved.id], transaction);
      return moved;
    });
  }

  public async deleteAsync(params: ChatIdParams, transaction?: SqlTransaction, expectedFiles: number | null = null,
    leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void> = ChatsService.unleftAsync): Promise<void> {
    if (!Object.isUndefined(transaction)) {
      await this.deleteInAsync(params, transaction, false);
      return;
    }
    for (;;) {
      const chat = await this.requireAsync(params.chatId);
      const roots = await this.rootsOfAsync(chat);
      const sent = await this.deleteHoldingAsync(params, chat, roots, expectedFiles, leavingAsync);
      if (Object.isNull(sent))
        continue;
      await this.drafts?.removeChatFilesAsync(params.chatId);
      await this.drafts?.removeSentFilesAsync(params.chatId, sent);
      this.context.reclaimSpace();
      return;
    }
  }

  private deleteHoldingAsync(params: ChatIdParams, chat: Chat, roots: readonly string[], expectedFiles: number | null,
    leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<readonly string[] | null> {
    const projectless = Object.isNull(chat.projectId);
    const activity = this.context.projectActivity;
    const folder = this.context.chatFolders.pathOf(chat.id);
    return this.holdingAsync(roots.filter(t => !projectless || t !== folder), async turns => {
      const holds = projectless ? activity.enterAll([folder], turns) : [];
      try {
        await this.requireFilesAsync(chat.id, projectless && !Object.isNull(expectedFiles) ? expectedFiles : null);
        return await this.table.runInTransactionAsync(async t => {
          if (!await this.isAtAsync(params.chatId, roots, t))
            return null;
          await leavingAsync(await this.requireAsync(params.chatId, t), t);
          return await this.deleteInAsync(params, t, true);
        });
      }
      finally {
        for (const hold of holds)
          activity.leave(hold);
      }
    });
  }

  private async deleteInAsync(params: ChatIdParams, transaction: SqlTransaction, waited: boolean): Promise<readonly string[]> {
    const chat = await this.requireAsync(params.chatId, transaction);
    if (!waited)
      for (const root of await this.rootsOfAsync(chat, transaction))
        this.context.projectActivity.requireNoRewind(root);
    await this.requireNoOpenReplyAsync(chat.id, transaction);
    const sent = await this.sentPathsAsync(chat.id, transaction);
    await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, AttachmentNames.ofChat(chat.id, sent), transaction);
    for (const kind of [OwedRemovalKind.ChatFolder, OwedRemovalKind.Scratch, OwedRemovalKind.Pages])
      await this.context.owedRemovals.addAsync(kind, [chat.id], transaction);
    for (const member of await this.storedMembersAsync(chat.id, transaction))
      await this.removeMemberAsync(new ChatMemberParams(chat.id, member.teammateId), transaction);
    for (const record of await this.table.queryAsync(new MessageQuery(Resources.selectApprovalsByChat, [chat.id], MessageReach.none), transaction))
      await this.context.recordDeletionAsync(ChangeEntity.Approval, record.readString(Resources.idColumn), transaction);
    for (const record of await this.table.queryAsync(new MessageQuery(Resources.selectMessageIdsByChat, [chat.id], MessageReach.none), transaction))
      await this.context.recordDeletionAsync(ChangeEntity.Message, record.readString(Resources.idColumn), transaction);
    await this.table.executeAsync(new MessageQuery(Resources.deleteApprovalsByChat, [chat.id], MessageReach.none), transaction);
    await this.table.deleteByChatAsync(chat.id, transaction);
    await this.drafts?.forgetAsync(chat.id, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.deleteReadingPosition, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteChatWakes, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteWaitingMessages, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteSessionReminders, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteSustainAttempts, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteHandoverSummaries, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteRunOutputs, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteWorkChecks, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteWorkResults, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteBackgroundTasks, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteClearedPlans, [chat.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteCreatedPullRequests, [chat.id]));
    await this.context.personFlags.removeChatAsync(chat.id, transaction);
    await this.context.notPutBack.removeAllAsync(chat.id, transaction);
    await this.context.branchPushes.removeChatAsync(chat.id, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.deleteChat, [chat.id]));
    await this.context.recordDeletionAsync(ChangeEntity.Chat, chat.id, transaction);
    await this.context.oweReclaimAsync(transaction);
    return sent;
  }

  private async requireFilesAsync(chatId: string, expectedFiles: number | null): Promise<void> {
    if (Object.isNull(expectedFiles))
      return;
    const files = await this.context.chatFolders.countFilesAsync(chatId);
    if (files !== expectedFiles)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatChatFilesChanged(expectedFiles, files), [chatId]);
  }

  private async sentPathsAsync(chatId: string, transaction: SqlTransaction): Promise<readonly string[]> {
    return (await this.table.queryAsync(new MessageQuery(Resources.selectChatAttachmentPaths, [chatId], MessageReach.ofChat(chatId)), transaction))
      .map(t => t.readString(Resources.pathColumn));
  }

  public async removeFromAsync(chatId: string, fromSequence: number, transaction?: SqlTransaction): Promise<readonly Message[]> {
    if (Object.isUndefined(transaction)) {
      const removed = await this.table.runInTransactionAsync(t => this.removeFromAsync(chatId, fromSequence, t));
      this.context.reclaimSpace();
      return removed;
    }
    const chat = await this.requireAsync(chatId, transaction);
    const removed: Message[] = [];
    for (const record of await this.table.queryAsync(new MessageQuery(Resources.selectApprovalsFromSequence, [chat.id, fromSequence], MessageReach.none), transaction))
      await this.context.recordDeletionAsync(ChangeEntity.Approval, record.readString(Resources.idColumn), transaction);
    for (const record of await this.table.queryAsync(new MessageQuery(Resources.selectMessagesByChat, [chat.id, fromSequence - 1], MessageReach.ofChat(chat.id)), transaction)) {
      const id = record.readString(Resources.idColumn);
      await this.context.recordDeletionAsync(ChangeEntity.Message, id, transaction);
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageRunOutputs, [id]));
      await transaction.executeAsync(new SqlQuery(Resources.deleteWorkCheck, [id]));
      await this.context.workResults.removeCheckAsync(id, transaction);
      await this.context.personFlags.removeMessageAsync(id, transaction);
      const message = this.table.reader.read(record);
      if (!Object.isNull(message))
        removed.push(message);
    }
    await this.table.executeAsync(new MessageQuery(Resources.deleteApprovalsFromSequence, [chat.id, fromSequence], MessageReach.none), transaction);
    await this.table.deleteFromSequenceAsync(chat.id, fromSequence, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.deleteReadingPositionFromSequence, [chat.id, fromSequence]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteHandoverSummariesFromSequence, [chat.id, fromSequence]));
    await this.context.oweReclaimAsync(transaction);
    return removed;
  }

  public async listRunOutputsAsync(params: ChatIdParams): Promise<readonly RunOutput[]> {
    await this.requireAsync(params.chatId);
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectRunOutputs, [params.chatId])))
      .map(t => RunOutput.fromJson(ChatsService.parse(t)));
  }

  public async saveRunOutputAsync(output: RunOutput, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.saveRunOutputAsync(output, t));
    await this.requireAsync(output.chatId, transaction);
    const [found] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageInChat, [output.messageId, output.chatId], MessageReach.none), transaction);
    if (Object.isUndefined(found))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(output.messageId), [output.messageId]);
    const json = JSON.stringify(output.toJson());
    if (json.length > Resources.runOutputsKeptCharacters) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteRunOutput, [output.messageId, output.site, output.block]));
      return;
    }
    await transaction.executeAsync(new SqlQuery(Resources.upsertRunOutput, [output.chatId, output.messageId, output.site, output.block, json, new Date().toISOString()]));
    await transaction.executeAsync(new SqlQuery(Resources.trimRunOutputs, [output.chatId, Resources.runOutputsKeptCharacters]));
  }

  public async listMembersAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<readonly ChatMember[]> {
    const { organizationChat } = await this.requireAsync(params.chatId, transaction);
    const members = await this.storedMembersAsync(params.chatId, transaction);
    return Object.isNull(organizationChat) ? members : members.filter(t => t.teammateId === organizationChat.teammateId);
  }

  private async storedMembersAsync(chatId: string, transaction?: SqlTransaction): Promise<readonly ChatMember[]> {
    return (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectMembersByChat, [chatId])))
      .map(t => ChatMember.fromJson(ChatsService.parse(t)));
  }

  public async listTeammateSettingsAsync(params: TeammateIdParams): Promise<readonly TeammateChatSettings[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectChatSettingsByTeammate,
      [Resources.outsideChatsPreference, params.teammateId]))).map(t => {
      const member = ChatMember.fromJson(ChatsService.parse(t));
      return new TeammateChatSettings(member.chatId, t.readString(ProtocolResources.titleField), member.mode, member.settings,
        t.readInteger(ProtocolResources.followsDefaultModeField) > 0);
    });
  }

  public async addMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.addMemberAsync(params, t));
    const existing = await this.findMemberAsync(params, transaction);
    const member = await this.insertMemberAsync(params, transaction);
    if (Object.isNull(existing))
      await this.markEditedAsync(params.chatId, transaction);
    return member;
  }

  public async removeMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.removeMemberAsync(params, t));
    const chat = await this.requireAsync(params.chatId, transaction);
    const member = await this.findMemberAsync(params, transaction);
    if (Object.isNull(member))
      return;
    const [open] = await this.table.queryAsync(new MessageQuery(Resources.selectOpenReplyByMember, [params.chatId, params.teammateId], MessageReach.ofChat(params.chatId)), transaction);
    if (!Object.isUndefined(open)) {
      await this.requireReadableAsync(open, params.chatId, transaction);
      const reply = open.readString(Resources.idColumn);
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMemberReplyInProgress(chat.title),
        [params.chatId, params.teammateId, reply]);
    }
    await transaction.executeAsync(new SqlQuery(Resources.deleteMember, [params.chatId, params.teammateId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteMemberReminders, [params.chatId, params.teammateId]));
    await this.context.recordDeletionAsync(ChangeEntity.ChatMember, Resources.memberEntityId(member.chatId, member.teammateId), transaction);
    await this.markEditedAsync(params.chatId, transaction);
    this.noteEnded(member, Resources.sessionMemberLeftReason);
  }

  private noteEnded(member: ChatMember, reason: string): void {
    if (!Object.isNull(member.nativeSessionId))
      this.log?.write(Resources.formatSessionEnded(member.chatId, member.teammateId, member.nativeSessionId, reason));
  }

  private async insertMemberAsync(params: ChatMemberParams, transaction: SqlTransaction): Promise<ChatMember> {
    const { organizationChat } = await this.requireAsync(params.chatId, transaction);
    const [teammate] = await transaction.queryAsync(new SqlQuery(Resources.selectTeammateById, [params.teammateId]));
    if (Object.isUndefined(teammate))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(params.teammateId), [params.teammateId]);
    if (!Object.isNull(organizationChat) && organizationChat.teammateId !== params.teammateId)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.organizationChatHoldsOneTeammate, [params.chatId, params.teammateId]);
    const existing = await this.findMemberAsync(params, transaction);
    if (!Object.isNull(existing))
      return existing;
    const member = new ChatMember(params.chatId, params.teammateId, new Date().toISOString(), null, false);
    const json = JSON.stringify(member.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.insertMember, [member.chatId, member.teammateId, json, member.joinedAt]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.ChatMember,
      Resources.memberEntityId(member.chatId, member.teammateId), ChangeOperation.Insert, json, transaction);
    return member;
  }

  public async findMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectMember, [params.chatId, params.teammateId]));
    return Object.isUndefined(record) ? null : ChatMember.fromJson(ChatsService.parse(record));
  }

  public async teammateInAsync(teammate: Teammate, chatId: string, transaction?: SqlTransaction): Promise<Teammate> {
    return teammate.inChat((await this.findMemberAsync(new ChatMemberParams(chatId, teammate.id), transaction))?.settings ?? null);
  }

  public async setMemberSessionAsync(params: ChatMemberParams, nativeSessionId: string | null, resumedNativeSession: boolean,
    sessionProviderId: string | null = null, transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(params, t => t.withSession(nativeSessionId, resumedNativeSession, sessionProviderId), transaction);
  }

  public async restoreMemberSessionAsync(expected: string | null, before: ChatMember, transaction?: SqlTransaction): Promise<boolean> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.restoreMemberSessionAsync(expected, before, t));
    const params = new ChatMemberParams(before.chatId, before.teammateId);
    const current = await this.findMemberAsync(params, transaction);
    if (current?.nativeSessionId !== expected)
      return false;
    await this.updateMemberAsync(params, t => t.withSessionsOf(before), transaction);
    if (before.nativeSessionId !== current.nativeSessionId)
      this.noteEnded(current, Resources.sessionUnsentReason);
    return true;
  }

  public async setHeirAsync(chatId: string, teammateId: string, transaction: SqlTransaction): Promise<Chat> {
    return this.changeChatAsync(chatId, t => t.withHeir(teammateId), transaction);
  }

  public async askModeAsync(chatId: string, inheritance: ChatInheritance, transaction: SqlTransaction): Promise<Chat> {
    return this.changeChatAsync(chatId, t => t.withModeAsked(inheritance), transaction);
  }

  public forgetMemberSessionsAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(params, t => t.withoutSessions(), transaction);
  }

  public takeMemberBackAsync(params: ChatMemberParams, fork: ForkedSession | null, left: ReadonlySet<string> | null,
    transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(params, member => {
      const kept = Object.isNull(left) ? member.withoutSessions() : member.withoutSessionsIn(left);
      return Object.isNull(fork) ? kept.withSession(null, false) : kept.withForkedSession(fork);
    }, transaction);
  }

  public async setPlanFirstAsync(params: ChatPlanFirstParams, transaction?: SqlTransaction): Promise<Chat> {
    return this.changeChatAsync(params.chatId, t => t.withPlanFirst(params.planFirst), transaction);
  }

  public async approvePlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction, isCurrent: () => boolean = () => true): Promise<Chat> {
    return this.changeChatAsync(chatId, t => isCurrent() ? t.withPlanApproved(teammateId) : t, transaction);
  }

  public async reopenPlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Chat> {
    return this.changeChatAsync(chatId, t => t.withPlanReopened(teammateId), transaction);
  }

  public async setMemberModeAsync(params: ChatMemberModeParams, transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(new ChatMemberParams(params.chatId, params.teammateId), t => t.withMode(params.mode), transaction);
  }

  public async setMemberSettingsAsync(params: ChatMemberSettingsParams, transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(new ChatMemberParams(params.chatId, params.teammateId), t => t.withSettings(params.settings), transaction);
  }

  public async setMemberWorksOnAsync(params: ChatMemberParams, entry: TeammateFallback | null, transaction?: SqlTransaction): Promise<ChatMember> {
    return this.updateMemberAsync(params, t => t.withWorksOn(entry), transaction);
  }

  public async followTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    for (const member of await this.listMembersOfTeammateAsync(teammateId, transaction))
      if (!Object.isNull(member.worksOn) && Object.isNullOrUndefined(member.settings?.providerId))
        await this.setMemberWorksOnAsync(new ChatMemberParams(member.chatId, teammateId), null, transaction);
  }

  public async followFallbackEditsAsync(params: TeammateUpdateParams, transaction: SqlTransaction): Promise<void> {
    for (const member of await this.listMembersOfTeammateAsync(params.teammateId, transaction)) {
      const followed = params.followed(member.worksOn);
      if (followed !== member.worksOn)
        await this.setMemberWorksOnAsync(new ChatMemberParams(member.chatId, member.teammateId), followed, transaction);
    }
  }

  public async moveMemberAsync(params: ChatMemberSettingsParams, mode: string | null, transaction: SqlTransaction): Promise<ChatMember> {
    await this.requireNoOpenReplyAsync(params.chatId, transaction);
    return this.changeProviderAsync(new ChatMemberParams(params.chatId, params.teammateId), mode, params.settings,
      Resources.sessionProviderChangedReason, transaction);
  }

  public async listMembersOnProviderAsync(providerId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectMembersOnProvider, [providerId]))).map(t => ChatMember.fromJson(ChatsService.parse(t)));
  }

  public returnMemberAsync(params: ChatMemberParams, mode: string | null, transaction: SqlTransaction): Promise<ChatMember> {
    return this.changeProviderAsync(params, mode, null, Resources.sessionProviderChangedReason, transaction);
  }

  private async changeProviderAsync(params: ChatMemberParams, mode: string | null, settings: ChatMemberSettings | null, reason: string,
    transaction: SqlTransaction): Promise<ChatMember> {
    const before = await this.findMemberAsync(params, transaction);
    const moved = await this.updateMemberAsync(params, t => t.withSessionPutAside().withMode(mode).withSettings(settings).withWorksOn(null), transaction);
    if (!Object.isNull(before))
      this.noteEnded(before, reason);
    return moved;
  }

  private async changeChatAsync(chatId: string, change: (chat: Chat) => Chat, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.changeChatAsync(chatId, change, t));
    const chat = await this.requireAsync(chatId, transaction);
    const changed = change(chat);
    const json = JSON.stringify(changed.toJson());
    if (json === JSON.stringify(chat.toJson()))
      return chat;
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, changed.updatedAt, changed.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, changed.id, ChangeOperation.Update, json, transaction);
    return changed;
  }

  private async updateMemberAsync(params: ChatMemberParams, change: (member: ChatMember) => ChatMember,
    transaction?: SqlTransaction): Promise<ChatMember> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.updateMemberAsync(params, change, t));
    const member = await this.findMemberAsync(params, transaction);
    if (Object.isNull(member))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMemberNotFound((await this.requireAsync(params.chatId, transaction)).title),
        [params.chatId, params.teammateId]);
    const updated = change(member);
    const json = JSON.stringify(updated.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateMember, [json, updated.chatId, updated.teammateId]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.ChatMember,
      Resources.memberEntityId(updated.chatId, updated.teammateId), ChangeOperation.Update, json, transaction);
    return updated;
  }

  public async resetTeammateSessionsAsync(teammateId: string, modes: ReadonlyMap<string, string> = new Map<string, string>(),
    transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.resetTeammateSessionsAsync(teammateId, modes, t));
    for (const member of await this.listMembersOfTeammateAsync(teammateId, transaction)) {
      const mode = modes.get(member.chatId) ?? null;
      const params = new ChatMemberParams(member.chatId, teammateId);
      if (Object.isNullOrUndefined(member.settings?.providerId)) {
        await this.requireNoOpenReplyAsync(member.chatId, transaction);
        await this.updateMemberAsync(params, t => t.withSessionPutAside().withMode(mode).withSettings(null), transaction);
        this.noteEnded(member, Resources.sessionTeammateChangedReason);
      } else if (!Object.isNull(mode))
        await this.updateMemberAsync(params, t => t.withMode(mode), transaction);
    }
  }

  public async resetProviderSessionsAsync(providerId: string, transaction?: SqlTransaction): Promise<readonly ChatMember[]> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.resetProviderSessionsAsync(providerId, t));
    const [open] = await this.table.queryAsync(new MessageQuery(Resources.selectOpenReplyByProvider, [providerId], MessageReach.all), transaction);
    if (!Object.isUndefined(open)) {
      await this.requireReadableAsync(open, open.readString(Resources.chatIdColumn), transaction);
      throw new ServiceException(ErrorCode.Conflict, Resources.formatProviderReplyInProgress(providerId), [providerId]);
    }
    await this.table.executeAsync(new MessageQuery(Resources.forgetProviderSessions, [providerId, providerId], MessageReach.all), transaction);
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectChatsWithForkByProvider, [providerId])))
      await this.setForkedSessionAsync(record.readString(Resources.chatIdColumn), null, transaction);
    const members = (await transaction.queryAsync(new SqlQuery(Resources.selectMembersWithSessionsByProvider, [providerId])))
      .map(t => ChatMember.fromJson(ChatsService.parse(t)));
    for (const member of members) {
      await this.setMemberSessionAsync(new ChatMemberParams(member.chatId, member.teammateId), null, false, null, transaction);
      this.noteEnded(member, Resources.sessionProviderResetReason);
    }
    return [...members, ...await this.forgetKeptSessionsAsync(providerId, transaction)];
  }

  public async forgetKeptSessionsAsync(providerId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]> {
    const members = (await transaction.queryAsync(new SqlQuery(Resources.selectMembersWithKeptSessionsByProvider, [providerId])))
      .map(t => ChatMember.fromJson(ChatsService.parse(t)));
    for (const member of members) {
      await this.updateMemberAsync(new ChatMemberParams(member.chatId, member.teammateId), t => t.withoutKeptSession(providerId), transaction);
      this.log?.write(Resources.formatSessionEnded(member.chatId, member.teammateId, member.keptSessionOn(providerId), Resources.sessionProviderResetReason));
    }
    return members;
  }

  public async removeTeammateMembersAsync(teammateId: string, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.removeTeammateMembersAsync(teammateId, t));
    for (const member of await this.listMembersOfTeammateAsync(teammateId, transaction)) {
      await this.requireNoOpenReplyAsync(member.chatId, transaction);
      await this.removeMemberAsync(new ChatMemberParams(member.chatId, teammateId), transaction);
    }
  }

  public async listMembersOfTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectMembersByTeammate, [teammateId])))
      .map(t => ChatMember.fromJson(ChatsService.parse(t)));
  }

  public async setSessionResetAsync(chatId: string, sessionReset: boolean, transaction?: SqlTransaction): Promise<Chat> {
    return this.updateSessionAsync(chatId, chat => chat.withSessionReset(sessionReset, new Date().toISOString()), transaction);
  }

  public async setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat> {
    return this.updateSessionAsync(chatId, chat => chat.withGitHubAccountAnswer(login, isAllowed, chat.updatedAt), transaction);
  }

  public async setForkedSessionAsync(chatId: string, forkedSession: ForkedSession | null, transaction?: SqlTransaction): Promise<Chat> {
    return this.updateSessionAsync(chatId, chat => chat.withForkedSession(forkedSession, new Date().toISOString()), transaction);
  }

  public async searchAsync(params: ChatSearchParams): Promise<ChatSearchResult> {
    const holding = ChatsService.searchPattern(params.query);
    await this.requireSearchReadyAsync(this.context.database.connection);
    const word = params.query.trim();
    const titled = await this.background.readAsync(new SqlQuery(Resources.selectChatsByTitle, [holding, params.limit]));
    const hits = new Map((await this.readTitledAsync(titled.map(t => t.readString(Resources.idColumn)), holding)).map(t => [t.chatId, t]));
    const most = hits.size + params.limit;
    const read = new Set(hits.keys());
    let isWhole = false;
    for (let limit = most; !isWhole && hits.size < most; limit *= 2) {
      const matching = await this.background.readAsync(ChatsService.chatsHolding(word, limit).query);
      await this.requireSearchReadyAsync(this.context.database.connection);
      isWhole = matching.length < limit;
      for (const found of matching) {
        if (hits.size >= most)
          break;
        const chatId = found.readString(Resources.chatIdColumn);
        if (read.has(chatId))
          continue;
        read.add(chatId);
        await StepPace.yieldAsync();
        const hit = await this.readLatestHoldingAsync(chatId, found.readString(Resources.foundRowsColumn), holding, params.query);
        if (!Object.isNull(hit))
          hits.set(chatId, hit);
      }
    }
    return new ChatSearchResult([...hits.values()].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, params.limit));
  }

  private static chatsHolding(word: string, limit: number): MessageQuery {
    return [...word].length < Resources.trigramLength ? new MessageQuery(Resources.selectChatsContaining, [Resources.formatGlobPattern(word), limit], MessageReach.none)
      : new MessageQuery(Resources.selectChatsMatching, [Resources.formatMatchPhrase(word), limit], MessageReach.none);
  }

  private readTitledAsync(chatIds: readonly string[], holding: string): Promise<readonly ChatSearchHit[]> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireSearchReadyAsync(transaction);
      return (await transaction.queryAsync(new SqlQuery(Resources.selectChatsStillTitled, [JSON.stringify(chatIds), holding]))).map(t => {
        const chat = Chat.fromJson(ChatsService.parse(t));
        return new ChatSearchHit(chat.id, chat.projectId, chat.title, null, chat.title, chat.updatedAt);
      });
    });
  }

  private readLatestHoldingAsync(chatId: string, foundRows: string, holding: string, query: string): Promise<ChatSearchHit | null> {
    return this.table.readInTransactionAsync(async transaction => {
      await this.requireSearchReadyAsync(transaction);
      const [message] = this.table.reader.readAll(await this.table.queryAsync(
        new MessageQuery(Resources.selectLatestHolding, [chatId, foundRows, holding], MessageReach.ofChat(chatId)), transaction));
      if (Object.isUndefined(message))
        return null;
      const chat = await this.requireAsync(chatId, transaction);
      const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.space);
      return new ChatSearchHit(chat.id, chat.projectId, chat.title, message.id, Resources.formatSnippet(text, query), chat.updatedAt, message.sequence);
    });
  }

  public async findChatsAsync(params: ChatFindParams, signal?: AbortSignal): Promise<ChatFindResult> {
    const pattern = ChatsService.searchPattern(params.query);
    const chats: Chat[] = [];
    let before = Number.MAX_SAFE_INTEGER;
    let total = 0;
    let rows = Resources.firstSearchStepRows;
    for (;;) {
      const started = performance.now();
      const done = await this.context.database.connection.runInTransactionAsync(async transaction => {
        signal?.throwIfAborted();
        if (params.query.length === 0) {
          chats.push(...(await transaction.queryAsync(new SqlQuery(Resources.selectLatestChats, [params.limit]))).map(t => this.read(t)));
          total = await this.countOfAsync(new SqlQuery(Resources.countChats, []), transaction);
          return true;
        }
        const batch = await transaction.queryAsync(new SqlQuery(Resources.selectTitleStep, [pattern, before, rows]));
        for (const record of batch) {
          before = record.readInteger(Resources.idColumn);
          if (record.readInteger(Resources.countColumn) > 0) {
            total++;
            chats.push(this.read(record));
          }
        }
        chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        chats.splice(params.limit);
        return batch.length < rows;
      });
      if (done)
        break;
      rows = StepPace.next(rows, Resources.firstSearchStepRows, Resources.maximumSearchStepRows, performance.now() - started);
      await StepPace.yieldAsync();
      signal?.throwIfAborted();
    }
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      signal?.throwIfAborted();
      const hits: ChatFindHit[] = [];
      for (const chat of chats)
        hits.push(new ChatFindHit(chat.id, chat.projectId, chat.title, await this.teammateNamesOfAsync(chat.id, transaction), chat.updatedAt, chat.isArchived));
      return new ChatFindResult(hits, Math.max(hits.length, total));
    });
  }

  public async searchMessagesAsync(params: ChatSearchParams, signal?: AbortSignal): Promise<MessageSearchResult> {
    const query = params.query;
    const pattern = ChatsService.searchPattern(query);
    const short = [...query].length < Resources.trigramLength;
    const edges = query.startsWith(Resources.space) || query.endsWith(Resources.space);
    const word = edges ? query.trim() : query;
    const indexed = [...word].length >= Resources.trigramLength;
    const statement = !indexed ? Resources.selectSearchStep : edges ? Resources.selectEdgeStep : Resources.selectPhraseStep;
    const filters: string[] = [];
    if (!indexed || edges)
      filters.push(pattern);
    if (indexed)
      filters.push(Resources.formatMatchPhrase(word));
    let remaining = short ? Resources.shortSearchRows : Number.MAX_SAFE_INTEGER;
    const hits: MessageSearchHit[] = [];
    let before = Number.MAX_SAFE_INTEGER;
    let total = 0;
    let isCut = false;
    signal?.throwIfAborted();
    await this.requireSearchReadyAsync(this.context.database.connection);
    for (;;) {
      const rows = Math.min(remaining, Resources.maximumSearchStepRows);
      const [step] = await this.background.readAsync(new SqlQuery(statement, [...filters, before, rows]), signal);
      const more = await this.context.database.connection.runInTransactionAsync(async transaction => {
        signal?.throwIfAborted();
        await this.requireSearchReadyAsync(transaction);
        if (Object.isUndefined(step))
          return false;
        before = step.readInteger(Resources.idColumn);
        total += step.readInteger(Resources.countColumn);
        remaining -= step.readInteger(Resources.positionColumn);
        if (remaining === 0 && total <= Resources.messageSearchCountCap) {
          isCut = await this.countOfAsync(new SqlQuery(Resources.hasEarlierIndexRow, [before]), transaction) > 0;
          return false;
        }
        return total <= Resources.messageSearchCountCap && step.readInteger(Resources.positionColumn) === rows;
      });
      if (!Object.isUndefined(step))
        hits.push(...await this.readHitsAsync(step, params.limit - hits.length, params.query, pattern, signal));
      if (!more)
        return new MessageSearchResult(hits, Math.min(total, Resources.messageSearchCountCap), isCut || total > Resources.messageSearchCountCap);
      await StepPace.yieldAsync();
      signal?.throwIfAborted();
    }
  }

  private async readHitsAsync(step: DataRecord, most: number, query: string, pattern: string, signal?: AbortSignal): Promise<readonly MessageSearchHit[]> {
    const count = Math.min(step.readInteger(Resources.countColumn), most);
    const hits: MessageSearchHit[] = [];
    let rows = Resources.firstHitStepRows;
    let read = 0;
    while (read < count) {
      await StepPace.yieldAsync();
      signal?.throwIfAborted();
      const started = performance.now();
      const selected = new MessageQuery(Resources.selectSearchHits, [step.readString(Resources.foundRowsColumn), Math.min(rows, count - read), read, pattern], MessageReach.none);
      hits.push(...await this.context.database.connection.runInTransactionAsync(async transaction => {
        signal?.throwIfAborted();
        await this.requireSearchReadyAsync(transaction);
        return this.searchHits(await this.table.queryAsync(selected, transaction), query);
      }));
      read += rows;
      rows = StepPace.next(rows, Resources.firstHitStepRows, Resources.maximumHitStepRows, performance.now() - started);
    }
    return hits;
  }

  private static searchPattern(query: string): string {
    const pattern = query.length > Resources.maximumSearchPatternBytes ? null : Resources.formatGlobPattern(query);
    if (Object.isNull(pattern) || Buffer.byteLength(pattern, Resources.utf8Encoding) > Resources.maximumSearchPatternBytes)
      throw new ServiceException(ErrorCode.TooLarge, Resources.searchTooLong, []);
    return pattern;
  }

  private searchHits(records: readonly DataRecord[], query: string): MessageSearchHit[] {
    return records.flatMap(t => {
      const message = this.table.reader.read(t);
      if (Object.isNull(message))
        return [];
      const chat = Chat.fromJson(JsonReader.parse(t.readString(Resources.chatColumn)).toJson());
      const text = message.details.filter(u => u.kind === DetailKind.Text).map(u => u.text).join(Resources.space);
      const provenance = message.provenance;
      return [new MessageSearchHit(chat.id, chat.projectId, chat.title, message.id, message.sequence, message.author, message.sender?.name ?? null, message.teammateName,
        provenance?.providerId ?? null, Object.isNull(provenance) ? null : provenance.observed.kind ?? provenance.requested.kind, Resources.formatSnippet(text, query),
        message.createdAt, chat.isArchived)];
    });
  }

  private async requireSearchReadyAsync(source: SqlConnection | SqlTransaction): Promise<void> {
    if (!await SearchIndexRebuild.isOwedAsync(source))
      return;
    this.context.reclaimOwedSpace();
    throw new ServiceException(ErrorCode.Unavailable, Resources.searchNotReady, []);
  }

  private async countOfAsync(query: SqlQuery, transaction: SqlTransaction): Promise<number> {
    return (await transaction.queryAsync(query)).reduce((total, t) => total + t.readInteger(Resources.countColumn), 0);
  }

  private async teammateNamesOfAsync(chatId: string, transaction: SqlTransaction): Promise<readonly string[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectTeammateNamesByChat, [chatId]))).map(t => t.readString(Resources.nameColumn));
  }

  private async markEditedAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    const chat = await this.requireAsync(chatId, transaction);
    if (!chat.edited)
      await this.updateSessionAsync(chatId, t => t.asEdited(), transaction);
  }

  private async updateSessionAsync(chatId: string, change: (chat: Chat) => Chat, transaction?: SqlTransaction): Promise<Chat> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.updateSessionAsync(chatId, change, t));
    const marked = change(await this.requireAsync(chatId, transaction));
    const now = marked.updatedAt;
    const json = JSON.stringify(marked.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, now, marked.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, marked.id, ChangeOperation.Update, json, transaction);
    return marked;
  }

  public async countFolderFilesAsync(params: ChatIdParams): Promise<number> {
    const chat = await this.requireAsync(params.chatId);
    return Object.isNull(chat.projectId) ? await this.context.chatFolders.countFilesAsync(chat.id) : 0;
  }

  private async requireProjectAsync(projectId: string, transaction?: SqlTransaction): Promise<Project> {
    const project = await this.findProjectAsync(projectId, transaction);
    if (Object.isNull(project))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProjectNotFound(projectId), [projectId]);
    return project;
  }

  private async findProjectAsync(projectId: string, transaction?: SqlTransaction): Promise<Project | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectProjectById, [projectId]));
    return Object.isUndefined(record) ? null : Project.fromJson(ChatsService.parse(record));
  }

  private async requireAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat> {
    const chat = await this.findAsync(chatId, transaction);
    if (Object.isNull(chat))
      throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [chatId]);

    return chat;
  }

  private async rootsOfAsync(chat: Chat, transaction?: SqlTransaction): Promise<readonly string[]> {
    if (!Object.isNull(chat.projectId))
      return [(await this.requireProjectAsync(chat.projectId, transaction)).rootPath];
    const folder = this.context.chatFolders.pathOf(chat.id);
    const inherited = await this.unattachedRootAsync(chat, transaction);
    return [...Object.isNull(chat.attachedFolder) ? [] : [chat.attachedFolder], ...Object.isNull(inherited) ? [] : [inherited], folder];
  }

  private async unattachedRootAsync(chat: Chat, transaction?: SqlTransaction): Promise<string | null> {
    const organizationId = chat.organizationChat?.organizationId ?? chat.place?.organizationId ?? null;
    return Object.isNull(organizationId) ? null : (await new OrganizationService(this.context).findAsync(organizationId, transaction))?.folder ?? null;
  }

  private async requireReadableAsync(open: DataRecord, chatId: string, transaction: SqlTransaction): Promise<void> {
    if (open.readInteger(Resources.readableColumn) === 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatUnreadReplyInProgress((await this.requireAsync(chatId, transaction)).title), [chatId]);
  }

  private async requireNoOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<void> {
    const [open] = await this.table.queryAsync(new MessageQuery(Resources.selectOpenReplyByChat, [chatId], MessageReach.ofChat(chatId)), transaction);
    if (!Object.isUndefined(open))
      throw new ReplyInProgressException(await this.requireAsync(chatId, transaction));
  }

  private static parse(record: DataRecord): unknown {
    return JsonReader.parse(record.readString(Resources.jsonColumn)).toJson();
  }

  private readStored(record: DataRecord, projectId: string | null): JsonObject {
    const stored: JsonValue = JSON.parse(record.readString(Resources.jsonColumn));
    const chat: JsonObject = JsonObjects.is(stored) ? stored : {};
    if (!Object.isNull(projectId))
      return chat;
    const own = this.context.chatFolders.pathOf(record.readString(Resources.idColumn));
    return { ...chat, [ProtocolResources.folderField]: chat[ProtocolResources.attachedFolderField] ?? own, [ProtocolResources.ownFolderField]: own };
  }

  private read(record: DataRecord): Chat {
    const chat = Chat.fromJson(ChatsService.parse(record));
    if (!Object.isNull(chat.projectId))
      return chat;
    const own = this.context.chatFolders.pathOf(chat.id);
    return chat.withFolder(chat.attachedFolder ?? own).withOwnFolder(own);
  }
}
