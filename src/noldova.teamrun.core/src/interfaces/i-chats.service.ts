/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import type {
  ChatFindParams,
  ChatFindResult,
  ChatFolderAttachParams,
  ChatInheritance,
  ChatMemberModeParams,
  ChatMemberSettingsParams,
  ChatMissingFolders,
  ChatPlanFirstParams,
  Chat,
  ChatMember,
  ChatMemberParams,
  ChatCreateParams,
  ChatIdParams,
  ChatListArchivedParams,
  ChatListParams,
  ChatListPartParams,
  ChatMoveParams,
  ChatRenameParams,
  ChatResponderParams,
  ChatSearchParams,
  TeammateFallback,
  TeammateUpdateParams,
  ChatSearchResult,
  CreatedPullRequest,
  CreatedPullRequestList,
  ForkedSession,
  Message,
  MessageSearchResult,
  OrganizationChat,
  ChatPlace,
  RunOutput,
  Teammate,
  TeammateChatSettings,
  TeammateIdParams
} from "@noldova/teamrun.protocol";

import type { FolderState } from "../enums/folder-state.js";
import type { IGitHubAccountAnswers } from "./i-github-account-answers.js";

export interface IChatsService extends IGitHubAccountAnswers {
  listMembersAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<readonly ChatMember[]>;
  listTeammateSettingsAsync(params: TeammateIdParams): Promise<readonly TeammateChatSettings[]>;
  addMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember>;
  removeMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<void>;
  findMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember | null>;
  teammateInAsync(teammate: Teammate, chatId: string, transaction?: SqlTransaction): Promise<Teammate>;
  setMemberSessionAsync(params: ChatMemberParams, nativeSessionId: string | null, resumedNativeSession: boolean, sessionProviderId?: string | null,
    transaction?: SqlTransaction): Promise<ChatMember>;
  takeMemberBackAsync(params: ChatMemberParams, fork: ForkedSession | null, left: ReadonlySet<string> | null,
    transaction?: SqlTransaction): Promise<ChatMember>;
  setHeirAsync(chatId: string, teammateId: string, transaction: SqlTransaction): Promise<Chat>;
  askModeAsync(chatId: string, inheritance: ChatInheritance, transaction: SqlTransaction): Promise<Chat>;
  restoreMemberSessionAsync(expected: string | null, before: ChatMember, transaction?: SqlTransaction): Promise<boolean>;
  forgetMemberSessionsAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember>;
  setMemberModeAsync(params: ChatMemberModeParams, transaction?: SqlTransaction): Promise<ChatMember>;
  setMemberSettingsAsync(params: ChatMemberSettingsParams, transaction?: SqlTransaction): Promise<ChatMember>;
  setMemberWorksOnAsync(params: ChatMemberParams, entry: TeammateFallback | null, transaction?: SqlTransaction): Promise<ChatMember>;
  followTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void>;
  followFallbackEditsAsync(params: TeammateUpdateParams, transaction: SqlTransaction): Promise<void>;
  moveMemberAsync(params: ChatMemberSettingsParams, mode: string | null, transaction: SqlTransaction): Promise<ChatMember>;
  listMembersOnProviderAsync(providerId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]>;
  returnMemberAsync(params: ChatMemberParams, mode: string | null, transaction: SqlTransaction): Promise<ChatMember>;
  setPlanFirstAsync(params: ChatPlanFirstParams, transaction?: SqlTransaction): Promise<Chat>;
  approvePlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction, isCurrent?: () => boolean): Promise<Chat>;
  reopenPlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Chat>;
  listMembersOfTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]>;
  resetTeammateSessionsAsync(teammateId: string, modes?: ReadonlyMap<string, string>, transaction?: SqlTransaction): Promise<void>;
  resetProviderSessionsAsync(providerId: string, transaction?: SqlTransaction): Promise<readonly ChatMember[]>;
  forgetKeptSessionsAsync(providerId: string, transaction: SqlTransaction): Promise<readonly ChatMember[]>;
  removeTeammateMembersAsync(teammateId: string, transaction?: SqlTransaction): Promise<void>;
  listAsync(params: ChatListParams, transaction?: SqlTransaction): Promise<readonly Chat[]>;
  listPartAsync(params: ChatListPartParams): Promise<JsonObject>;
  listArchivedAsync(params: ChatListArchivedParams): Promise<JsonObject>;
  archiveAsync(chatId: string, requireAsync?: (transaction: SqlTransaction) => Promise<void>): Promise<Chat>;
  unarchiveAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat>;
  seeArchivedAsync(chatId: string): Promise<Chat>;
  listRecentAsync(limit: number): Promise<readonly Chat[]>;
  listEmptyAsync(params: ChatListParams): Promise<readonly Chat[]>;
  touchAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Chat>;
  setResponderAsync(params: ChatResponderParams, transaction?: SqlTransaction): Promise<Chat>;
  findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null>;
  findOrganizationChatAsync(chat: OrganizationChat, transaction: SqlTransaction): Promise<Chat | null>;
  recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean>;
  listPullRequestsAsync(): Promise<CreatedPullRequestList>;
  createAsync(params: ChatCreateParams, transaction?: SqlTransaction, organizationChat?: OrganizationChat | null,
    members?: readonly string[]): Promise<Chat>;
  listPlacedAsync(organizationId: string, transaction: SqlTransaction): Promise<readonly Chat[]>;
  setPlaceAsync(chatId: string, place: ChatPlace | null, transaction: SqlTransaction): Promise<Chat>;
  renameAsync(params: ChatRenameParams, transaction?: SqlTransaction): Promise<Chat>;
  giveTitleAsync(chatId: string, title: string, transaction?: SqlTransaction): Promise<Chat | null>;
  moveAsync(params: ChatMoveParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;
  deleteAsync(params: ChatIdParams, transaction?: SqlTransaction, expectedFiles?: number | null,
    leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<void>;
  countFolderFilesAsync(params: ChatIdParams): Promise<number>;
  requireAttachableAsync(params: ChatFolderAttachParams): Promise<void>;
  attachFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>, guardAsync?: () => Promise<void>,
    leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;
  addFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>): Promise<Chat>;
  removeFolderAsync(params: ChatFolderAttachParams): Promise<Chat>;
  checkFoldersAsync(params: ChatIdParams, check: (path: string) => Promise<FolderState>): Promise<ChatMissingFolders>;
  detachFolderAsync(params: ChatFolderAttachParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;
  removeFromAsync(chatId: string, fromSequence: number, transaction?: SqlTransaction): Promise<readonly Message[]>;
  listRunOutputsAsync(params: ChatIdParams): Promise<readonly RunOutput[]>;
  saveRunOutputAsync(output: RunOutput, transaction?: SqlTransaction): Promise<void>;
  setSessionResetAsync(chatId: string, sessionReset: boolean, transaction?: SqlTransaction): Promise<Chat>;
  setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat>;
  setForkedSessionAsync(chatId: string, forkedSession: ForkedSession | null, transaction?: SqlTransaction): Promise<Chat>;
  searchAsync(params: ChatSearchParams): Promise<ChatSearchResult>;
  findChatsAsync(params: ChatFindParams, signal?: AbortSignal): Promise<ChatFindResult>;
  searchMessagesAsync(params: ChatSearchParams, signal?: AbortSignal): Promise<MessageSearchResult>;
}
