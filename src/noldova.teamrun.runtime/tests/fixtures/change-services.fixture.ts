/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpath } from "node:fs/promises";
import { resolve } from "node:path";

import { FolderState, type IChatsService, type IOrganizationService, type IProjectsService, type IProvidersService, type ITeammatesService } from "@noldova/teamrun.core";
import { AuthStatus, Chat, ChatMember, ChatWork, Harness, type Organization, Project, Provider, Teammate } from "@noldova/teamrun.protocol";
import { ChangeSubjects, WrittenTimes } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "./declared-settings.fixture.js";
import { FakeChatsService } from "./fake-chats-service.fixture.js";
import { FakeOrganizationService } from "./fake-organization-service.fixture.js";
import { FakeProjectsService } from "./fake-projects-service.fixture.js";
import { FakeProvidersService } from "./fake-providers-service.fixture.js";
import { FakeTeammatesService } from "./fake-teammates-service.fixture.js";

export class ChangeServices {
  private static readonly AT: string = "2026-11-28T10:00:00.000Z";

  public readonly projects: Project[] = [
    new Project("p1", "Site", "/work/site", ChangeServices.AT),
    new Project("p2", "Docs", "/work/docs", ChangeServices.AT)
  ];
  public readonly chats: Chat[] = [
    ChangeServices.chatOf("c1", "p1", "Release"),
    ChangeServices.chatOf("c2", "p1", "Bugs", null, ["/work/docs"]),
    ChangeServices.chatOf("c3", "p2", "Guide"),
    ChangeServices.chatOf("c4", null, "Notes", "/work/notes", ["/work/site"]),
    ChangeServices.chatOf("c5", null, "Scratch")
  ];
  public readonly members: ChatMember[] = [ChangeServices.memberOf("c1", "t1"), ChangeServices.memberOf("c2", "t1"), ChangeServices.memberOf("c2", "t2")];
  public readonly folderFiles: Map<string, number> = new Map([["c5", 3]]);
  public countFiles: (chatId: string) => number = t => this.folderFiles.get(t) ?? 0;
  public readonly teammates: Teammate[] = [
    new Teammate("t1", "Ada", "Reviewer", "v1", Harness.Provider, "m1", "high", ChangeServices.AT, ChangeServices.AT, "fast", "acceptEdits", null),
    new Teammate("t2", "Bo", null, "v1", Harness.Provider, null, null, ChangeServices.AT, ChangeServices.AT, null, null, null)
  ];
  public readonly providers: Provider[] = [ChangeServices.providerOf("v1", "claude", "Claude", null), ChangeServices.providerOf("v2", "codex", "Codex", null),
    ChangeServices.providerOf("v3", "ollama", "Ollama", "http://192.168.1.20:11434")];
  public readonly organizations: Organization[] = [];
  public readonly folderStates: Map<string, FolderState> = new Map([[resolve("/work/gone"), FolderState.Missing], [resolve("/work/far"), FolderState.Unreachable]]);
  public readonly checkedFolders: string[] = [];
  public readonly works: Map<string, ChatWork> = new Map();
  public readonly settings: DeclaredSettings = new DeclaredSettings();
  public readonly links: Map<string, string> = new Map();
  public readonly drives: Map<string, string> = new Map();
  public readonly readLinks: string[] = [];
  public readonly silentFolders: string[] = [];
  public attachRefusal: Error | null = null;
  public platform: string = process.platform;
  public realPathOfAsync: (path: string) => Promise<string> = realpath;

  public get projectsService(): IProjectsService {
    return new FakeProjectsService(this);
  }

  public get chatsService(): IChatsService {
    return new FakeChatsService(this);
  }

  public get teammatesService(): ITeammatesService {
    return new FakeTeammatesService(this);
  }

  public get providersService(): IProvidersService {
    return new FakeProvidersService(this);
  }

  public get organizationService(): IOrganizationService {
    return new FakeOrganizationService(this.organizations);
  }

  public static memberOf(chatId: string, teammateId: string): ChatMember {
    return new ChatMember(chatId, teammateId, ChangeServices.AT, null, false);
  }

  public static providerOf(id: string, kind: string, label: string, serverAddress: string | null): Provider {
    return new Provider(id, kind, label, `/profiles/${id}`, AuthStatus.Unknown, null, null, null, null, ChangeServices.AT, true, false, null, null,
      serverAddress);
  }

  public static chatOf(id: string, projectId: string | null, title: string, attachedFolder: string | null = null, extraFolders: readonly string[] = []): Chat {
    const at = ChangeServices.AT;
    return new Chat(id, projectId, title, at, at, false, null, null, false, null, false, [], false, false, attachedFolder, null, null, extraFolders);
  }

  public createSubjects(): ChangeSubjects {
    return new ChangeSubjects(this.projectsService, this.chatsService, this.teammatesService, this.providersService, this.organizationService,
      { readChatWorkAsync: t => Promise.resolve(this.works.get(t.chatId) ?? new ChatWork([], [], 0, null)) }, new WrittenTimes(this.settings), this.platform,
      t => this.realPathOfAsync(t));
  }
}
