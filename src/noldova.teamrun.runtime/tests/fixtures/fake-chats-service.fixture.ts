/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IChatsService } from "@noldova/teamrun.core";
import { type Chat, type ChatIdParams, type ChatListParams, type ChatMember, type ChatMemberParams } from "@noldova/teamrun.protocol";

import type { ChangeServices } from "./change-services.fixture.js";

export class FakeChatsService implements IChatsService {
  private static readonly UNUSED: string = "The fake finds and lists chats, finds and lists members, counts folder files and checks an attach, and does nothing else.";
  private readonly services: ChangeServices;

  public constructor(services: ChangeServices) {
    this.services = services;
  }

  public findAsync(chatId: string): Promise<Chat | null> {
    return Promise.resolve(this.services.chats.find(t => t.id === chatId) ?? null);
  }

  public listPartAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listAsync(params: ChatListParams): Promise<readonly Chat[]> {
    return Promise.resolve(this.services.chats.filter(t => t.projectId === params.projectId));
  }

  public countFolderFilesAsync(params: ChatIdParams): Promise<number> {
    return Promise.resolve().then(() => this.services.countFiles(params.chatId));
  }

  public requireAttachableAsync(): Promise<void> {
    return Object.isNull(this.services.attachRefusal) ? Promise.resolve() : Promise.reject(this.services.attachRefusal);
  }

  public findMemberAsync(params: ChatMemberParams): Promise<ChatMember | null> {
    return Promise.resolve(this.services.members.find(t => t.chatId === params.chatId && t.teammateId === params.teammateId) ?? null);
  }

  public listMembersAsync(params: ChatIdParams): Promise<readonly ChatMember[]> {
    return Promise.resolve(this.services.members.filter(t => t.chatId === params.chatId));
  }

  public listTeammateSettingsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public addMemberAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public removeMemberAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setMemberSessionAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public takeMemberBackAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public askModeAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setMemberWorksOnAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public followTeammateAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public followFallbackEditsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setHeirAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public restoreMemberSessionAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public forgetMemberSessionsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public forgetKeptSessionsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setMemberModeAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public recordPullRequestAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listPullRequestsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setMemberSettingsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public moveMemberAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listMembersOnProviderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listMembersOfTeammateAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public returnMemberAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public teammateInAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setPlanFirstAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public approvePlanAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public reopenPlanAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public resetTeammateSessionsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public resetProviderSessionsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public removeTeammateMembersAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listArchivedAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public archiveAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public seeArchivedAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public unarchiveAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listRecentAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listEmptyAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public createAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listPlacedAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setPlaceAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public findOrganizationChatAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public renameAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public giveTitleAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public touchAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setResponderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public moveAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public deleteAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public attachFolderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public detachFolderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public addFolderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public removeFolderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public checkFoldersAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public removeFromAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public listRunOutputsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public saveRunOutputAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setSessionResetAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setGitHubAccountAnswerAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public setForkedSessionAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public searchAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public findChatsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }

  public searchMessagesAsync(): Promise<never> {
    return Promise.reject(new Error(FakeChatsService.UNUSED));
  }
}
