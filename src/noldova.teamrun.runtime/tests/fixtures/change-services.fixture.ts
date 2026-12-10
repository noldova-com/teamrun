/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { resolve } from "node:path";

import { FolderState, type IConversationsService, type IOrganizationService, type IProjectsService, type IProvidersService, type ITeammatesService } from "@noldova/teamrun.core";
import { Conversation, type ConversationIdParams, type ConversationMemberParams, Harness, type Organization, type Project, type ProjectIdParams, type Provider, type Teammate } from "@noldova/teamrun.protocol";
import { ChangeSubjects } from "@noldova/teamrun.runtime";

import { FakeOrganizationService } from "./fake-organization-service.fixture.js";

export class ChangeServices {
  public readonly projects: Project[] = [
    { id: "p1", name: "Site", rootPath: "/work/site" } as Project,
    { id: "p2", name: "Docs", rootPath: "/work/docs" } as Project
  ];
  public readonly chats: Conversation[] = [
    ChangeServices.chatOf("c1", "p1", "Release"),
    ChangeServices.chatOf("c2", "p1", "Bugs", null, ["/work/docs"]),
    ChangeServices.chatOf("c3", "p2", "Guide"),
    ChangeServices.chatOf("c4", null, "Notes", "/work/notes", ["/work/site"]),
    ChangeServices.chatOf("c5", null, "Scratch")
  ];
  public readonly members: [string, string][] = [["c1", "t1"], ["c2", "t1"], ["c2", "t2"]];
  public readonly folderFiles: Map<string, number> = new Map([["c5", 3]]);
  public countFiles: (conversationId: string) => number = t => this.folderFiles.get(t) ?? 0;
  public readonly teammates: Teammate[] = [
    { id: "t1", name: "Ada", role: "Reviewer", providerId: "v1", harness: Harness.Provider, model: "m1", effort: "high", speed: "fast",
      mode: "acceptEdits", contextWindow: null } as Teammate,
    { id: "t2", name: "Bo", role: null, providerId: "v1", harness: Harness.Provider, model: null, effort: null, speed: null, mode: null,
      contextWindow: null } as Teammate
  ];
  public readonly providers: Provider[] = [{ id: "v1", label: "Claude", serverAddress: null } as Provider,
    { id: "v2", label: "Codex", serverAddress: null } as Provider,
    { id: "v3", label: "Ollama", serverAddress: "http://192.168.1.20:11434" } as Provider];
  public readonly organizations: Organization[] = [];
  public readonly folderStates: Map<string, FolderState> = new Map([[resolve("/work/gone"), FolderState.Missing], [resolve("/work/far"), FolderState.Unreachable]]);
  public readonly checkedFolders: string[] = [];

  public get projectsService(): IProjectsService {
    const check = async (kind: string, path: string): Promise<FolderState> => {
      this.checkedFolders.push(`${kind} ${path}`);
      return this.folderStates.get(path) ?? FolderState.Present;
    };
    return {
      findAsync: async (id: string) => this.projects.find(t => t.id === id) ?? null,
      checkFolderAsync: (path: string, projectId: string | null) => check(`folder of ${String(projectId)}`, path),
      checkAttachedFolderAsync: (path: string) => check("attached", path)
    } as unknown as IProjectsService;
  }

  public get conversationsService(): IConversationsService {
    return {
      findAsync: async (id: string) => this.chats.find(t => t.id === id) ?? null,
      listAsync: async (params: ProjectIdParams) => this.chats.filter(t => t.projectId === params.projectId),
      countFolderFilesAsync: (params: ConversationIdParams) => Promise.resolve().then(() => this.countFiles(params.conversationId)),
      findMemberAsync: async (params: ConversationMemberParams) =>
        this.members.some(([chat, teammate]) => chat === params.conversationId && teammate === params.teammateId) ? params : null
    } as unknown as IConversationsService;
  }

  public get teammatesService(): ITeammatesService {
    return {
      findAsync: async (id: string) => this.teammates.find(t => t.id === id) ?? null,
      listAsync: async () => this.teammates
    } as unknown as ITeammatesService;
  }

  public get providersService(): IProvidersService {
    return { findAsync: async (id: string) => this.providers.find(t => t.id === id) ?? null } as unknown as IProvidersService;
  }

  public get organizationService(): IOrganizationService {
    return new FakeOrganizationService(this.organizations);
  }

  public static chatOf(id: string, projectId: string | null, title: string, attachedFolder: string | null = null, extraFolders: readonly string[] = []): Conversation {
    const at = "2026-11-28T10:00:00.000Z";
    return new Conversation(id, projectId, title, at, at, false, null, null, false, null, false, [], false, false, attachedFolder, null, null, extraFolders);
  }

  public createSubjects(): ChangeSubjects {
    return new ChangeSubjects(this.projectsService, this.conversationsService, this.teammatesService, this.providersService, this.organizationService);
  }
}
