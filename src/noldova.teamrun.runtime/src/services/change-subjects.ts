/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpath } from "node:fs/promises";
import { posix, win32 } from "node:path";

import { type IPermissionDetail, PermissionDetailKind, ToolFailure, ToolFailureCode, ToolFailureException, ToolRisk } from "@noldova/desktop.runtime";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import "@noldova/context.core";
import { FolderState, type IChatEngine, type IChatsService, type IOrganizationService, type IProjectsService, type IProvidersService,
  type ITeammatesService, ReachedFolder, Resources as CoreResources } from "@noldova/teamrun.core";
import { type Chat, ChatPlace, ChatIdParams, ChatMemberParams, ChatWork, MethodName, type Organization, OrganizationNodeKind, OrganizationParent,
  ProfileFolderPath, ProjectIdParams, Resources as ProtocolResources, type Teammate, TeammateMoveToParams } from "@noldova/teamrun.protocol";

import { RuntimePartException } from "../exceptions/runtime-part.exception.js";
import { ChangeDetail } from "../models/change-detail.js";
import { ChangeView } from "../models/change-view.js";
import { LocatedFolder } from "../models/located-folder.js";
import type { TeamRunChange } from "../models/teamrun-change.js";
import { Resources } from "../resources.js";
import type { WrittenTimes } from "./written-times.js";

export class ChangeSubjects {
  private static readonly placing: readonly MethodName[] = [MethodName.DepartmentCreate, MethodName.DepartmentMove, MethodName.TeammatePlace];

  private readonly projects: IProjectsService;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;
  private readonly providers: IProvidersService;
  private readonly organization: IOrganizationService;
  private readonly works: Pick<IChatEngine, "readChatWorkAsync">;
  private readonly times: WrittenTimes;
  private readonly platform: string;
  private readonly realPathOfAsync: (path: string) => Promise<string>;
  private readonly path: typeof posix | typeof win32;
  private readonly views: ReadonlyMap<MethodName, (payload: Readonly<Record<string, JsonValue>>, chatId: string | null) => Promise<ChangeView | null>>;

  public constructor(projects: IProjectsService, chats: IChatsService, teammates: ITeammatesService, providers: IProvidersService,
    organization: IOrganizationService, works: Pick<IChatEngine, "readChatWorkAsync">, times: WrittenTimes, platform: string = process.platform,
    realPathOfAsync: (path: string) => Promise<string> = realpath) {
    this.projects = projects;
    this.chats = chats;
    this.teammates = teammates;
    this.providers = providers;
    this.organization = organization;
    this.works = works;
    this.times = times;
    this.platform = platform;
    this.realPathOfAsync = realPathOfAsync;
    this.path = platform === Resources.windowsPlatform ? win32 : posix;
    this.views = new Map<MethodName, (payload: Readonly<Record<string, JsonValue>>, chatId: string | null) => Promise<ChangeView | null>>([
      [MethodName.ProjectForget, t => this.projectOfAsync(t)],
      [MethodName.ProjectOpen, (t, chatId) => this.openedProjectOfAsync(t, chatId)],
      [MethodName.ChatMove, t => this.movedChatOfAsync(t)],
      [MethodName.ChatDelete, t => this.chatOfAsync(t, Resources.formatDeleteChatRequest, true)],
      [MethodName.ChatArchive, t => this.archivedChatOfAsync(t)],
      [MethodName.ChatCancel, t => this.chatOfAsync(t, Resources.formatCancelRepliesRequest, false)],
      [MethodName.ChatRemoveMember, t => this.memberOfAsync(t)],
      [MethodName.ChatFolderAttach, (t, chatId) => this.folderOfAsync(t, (chat, folder) => this.attachedFolderOfAsync(chat, folder, chatId))],
      [MethodName.ChatFolderAdd, (t, chatId) => this.folderOfAsync(t, (chat, folder) => this.addedFolderOfAsync(chat, folder, chatId))],
      [MethodName.ChatFolderRemove, (t, chatId) => this.folderOfAsync(t, (chat, folder) => this.removedFolderOfAsync(chat, folder, chatId))],
      [MethodName.TeammateCreate, t => this.newTeammateOfAsync(t)],
      [MethodName.TeammateUpdate, t => this.changedTeammateOfAsync(t)],
      [MethodName.TeammateMoveTo, t => this.movedTeammatesOfAsync(t)],
      [MethodName.TeammateDelete, t => this.teammateOfAsync(t)],
      [MethodName.OrganizationCreate, t => Promise.resolve(ChangeSubjects.newOrganizationOf(t))],
      [MethodName.OrganizationUpdate, t => this.inOrganizationAsync(t, async u => ChangeSubjects.organizationView(u, Resources.formatRenameOrganizationRequest,
        [ChangeSubjects.detail(Resources.nameLabel, String(t[Resources.nameField]), PermissionDetailKind.AgentText)]))],
      [MethodName.OrganizationMove, t => this.inOrganizationAsync(t, async u => ChangeSubjects.organizationView(u, Resources.formatMoveOrganizationRequest,
        [ChangeSubjects.positionOf(t)]))],
      [MethodName.OrganizationDelete, t => this.inOrganizationAsync(t, async u => ChangeSubjects.organizationView(u, Resources.formatDeleteOrganizationRequest, [
        ChangeSubjects.detail(Resources.unitsLabel, String(u.departments.length)),
        ChangeSubjects.detail(Resources.teammatesLabel, String(new Set(u.placements.map(v => v.teammateId)).size))
      ]))],
      [MethodName.NodeTypeCreate, t => this.inOrganizationAsync(t, async u => ChangeSubjects.newUnitTypeOf(u, t))],
      [MethodName.NodeTypeUpdate, t => this.inOrganizationAsync(t, async u => ChangeSubjects.unitTypeView(u, t, Resources.formatRenameUnitTypeRequest,
        [ChangeSubjects.detail(Resources.nameLabel, String(t[Resources.nameField]), PermissionDetailKind.AgentText)]))],
      [MethodName.NodeTypeDelete, t => this.inOrganizationAsync(t, async u => ChangeSubjects.unitTypeView(u, t, Resources.formatDeleteUnitTypeRequest, []))],
      [MethodName.DepartmentCreate, t => this.inOrganizationAsync(t, u => this.newUnitOfAsync(u, t))],
      [MethodName.DepartmentUpdate, t => this.inOrganizationAsync(t, u => this.changedUnitOfAsync(u, t))],
      [MethodName.DepartmentMove, t => this.inOrganizationAsync(t, u => this.movedUnitOfAsync(u, t))],
      [MethodName.DepartmentDelete, t => this.inOrganizationAsync(t, async u => ChangeSubjects.unitView(u, t, Resources.formatDeleteUnitRequest, []))],
      [MethodName.TeammatePlace, t => this.inOrganizationAsync(t, u => this.placedTeammateOfAsync(u, t))]
    ]);
  }

  public async clearedOfAsync(change: TeamRunChange, input: JsonObject): Promise<Readonly<Record<string, JsonValue>>> {
    if (change.method !== MethodName.TeammateUpdate)
      return {};

    const reader = JsonReader.fromValue(input);
    const namesProvider = reader.hasField(Resources.providerIdArgument);
    const bound = namesProvider || [Resources.modelArgument, Resources.effortArgument, Resources.contextWindowArgument].some(t => reader.hasField(t));
    const teammate = bound ? await this.teammates.findAsync(reader.readString(Resources.teammateIdArgument)) : null;
    const changesProvider = namesProvider && (Object.isNull(teammate) || reader.readNullableString(Resources.providerIdArgument) !== teammate.providerId);
    const changesModel = changesProvider || reader.hasField(Resources.modelArgument);
    return {
      ...changesModel ? { [Resources.speedField]: null } : {},
      ...changesProvider ? { [Resources.contextWindowField]: null } : {},
      ...Object.isNull(teammate) ? {} : { [Resources.expectedProviderIdField]: teammate.providerId }
    };
  }

  public async placedAsync(payload: Readonly<Record<string, JsonValue>>, teammateId: string | null): Promise<Record<string, JsonValue>> {
    const { [Resources.organizationIdField]: organizationId, [Resources.departmentIdField]: departmentId,
      [Resources.placeTeammateIdField]: placeTeammateId, ...rest } = payload;
    const answering = Object.isUndefined(placeTeammateId) ? {} : { [Resources.teammateIdField]: placeTeammateId };
    if (Object.isUndefined(organizationId) && Object.isUndefined(departmentId)) {
      if (Object.isUndefined(placeTeammateId))
        throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.chatTeammateRequired));
      return { ...rest, ...answering };
    }
    if (!Object.isString(organizationId) || Object.isUndefined(departmentId) && Object.isUndefined(placeTeammateId))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.placeIncomplete));
    const organization = Object.isNull(teammateId) ? null : await this.organization.findAsync(organizationId);
    if (Object.isNull(organization) || Object.isNull(organization.parentOf(OrganizationParent.teammate(String(teammateId)))))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.placeOutsideRefused));
    const unit = organization.departments.find(t => t.id === departmentId);
    if (Object.isUndefined(placeTeammateId) && Object.isNull(unit?.leaderId))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.chatTeammateRequired));
    const parent = Object.isUndefined(departmentId) ? OrganizationParent.teammate(String(placeTeammateId))
      : OrganizationParent.department(String(departmentId));
    return { ...rest, ...answering, [Resources.placeField]: new ChatPlace(organizationId, parent).toJson() };
  }

  public async organizedAsync(change: TeamRunChange, payload: Readonly<Record<string, JsonValue>>, teammateId: string | null): Promise<Record<string, JsonValue>> {
    const { [Resources.underUnitIdField]: underUnit, [Resources.underTeammateIdField]: underTeammate, ...rest } = payload;
    const organization = Object.isNull(teammateId) ? null : await this.organization.findAsync(String(rest[Resources.organizationIdField]));
    if (Object.isNull(organization) || !organization.placements.some(t => t.teammateId === teammateId))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.organizationOutsideRefused));
    if (!ChangeSubjects.placing.includes(change.method) || Object.hasOwn(rest, Resources.parentField))
      return rest;
    if (!Object.isUndefined(underUnit) && !Object.isUndefined(underTeammate))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.underIncomplete));

    const moving = change.method === MethodName.DepartmentMove ? OrganizationParent.department(String(rest[Resources.departmentIdField]))
      : change.method === MethodName.TeammatePlace ? OrganizationParent.teammate(String(rest[Resources.teammateIdField])) : null;
    const parent = !Object.isUndefined(underTeammate) ? OrganizationParent.teammate(String(underTeammate))
      : Object.isNull(underUnit) ? OrganizationParent.person
      : !Object.isUndefined(underUnit) ? OrganizationParent.department(String(underUnit))
      : (Object.isNull(moving) ? null : organization.parentOf(moving)) ?? OrganizationParent.person;
    if (Object.isNull(moving)) {
      const typeId = rest[Resources.typeIdField] ?? organization.nodeTypes.at(0)?.id;
      return { ...rest, [Resources.parentField]: parent.toJson(), ...Object.isUndefined(typeId) ? {} : { [Resources.typeIdField]: typeId } };
    }
    const siblings = organization.childrenOf(parent).filter(t => t.kind === moving.kind);
    const at = siblings.findIndex(t => t.equals(moving));
    const order = rest[Resources.orderField] ?? (at < 0 ? siblings.length : at);
    return { ...rest, [Resources.parentField]: parent.toJson(), [Resources.orderField]: order };
  }

  public async viewOfAsync(change: TeamRunChange, payload: Readonly<Record<string, JsonValue>>, chatId: string | null = null): Promise<ChangeView | null> {
    const view = this.views.get(change.method);
    if (Object.isUndefined(view))
      throw new RuntimePartException(Resources.formatNoChangeView(change.method));
    return await view(payload, chatId);
  }

  public async placingCreatorAsync(view: ChangeView, teammateId: string): Promise<ChangeView> {
    const teammate = await this.teammates.findAsync(teammateId);
    if (Object.isNull(teammate))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.organizationSubjectMissing));
    return new ChangeView(view.subject, view.title, [...view.details, ChangeSubjects.detail(Resources.atTopLabel, teammate.name, PermissionDetailKind.AgentText)],
      view.state, view.files);
  }

  public async countFilesOfAsync(chatId: string): Promise<number> {
    try {
      return await this.chats.countFolderFilesAsync(new ChatIdParams(chatId));
    }
    catch {
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.chatFilesNotCounted));
    }
  }

  private async projectOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const project = await this.projects.findAsync(JsonReader.fromValue(payload).readString(Resources.projectIdField));
    if (Object.isNull(project))
      return null;

    const chats = (await this.chats.listAsync(new ProjectIdParams(project.id))).length;
    return new ChangeView(project.id, Resources.formatForgetProjectRequest(project.name, chats), [
      ChangeSubjects.detail(Resources.projectLabel, project.name),
      ChangeSubjects.detail(Resources.folderLabel, project.rootPath, PermissionDetailKind.Code),
      ChangeSubjects.detail(Resources.chatsLabel, String(chats))
    ], JSON.stringify([project.name, project.rootPath, chats]));
  }

  private async openedProjectOfAsync(payload: Readonly<Record<string, JsonValue>>, chatId: string | null): Promise<ChangeView> {
    const given = JsonReader.fromValue(payload).readString(Resources.rootPathField);
    const located = await this.locatedOfAsync(given, chatId, t => this.projects.checkFolderAsync(t, null));
    const folder = located.path;
    return new ChangeView(folder, Resources.formatOpenProjectRequest(this.path.basename(folder)), [
      ChangeSubjects.detail(Resources.folderLabel, folder, PermissionDetailKind.Code),
      ...ChangeSubjects.givenOf(given, folder)
    ], JSON.stringify([folder]), null, folder, null, located.locateAsync);
  }

  private async movedChatOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const reader = JsonReader.fromValue(payload);
    const chat = await this.chats.findAsync(reader.readString(Resources.chatIdField));
    const project = await this.projects.findAsync(reader.readString(Resources.projectIdField));
    if (Object.isNull(chat) || Object.isNull(project))
      return null;

    return new ChangeView(chat.id, Resources.formatMoveChatRequest(chat.title, project.name), [
      ChangeSubjects.detail(Resources.chatLabel, chat.title),
      ChangeSubjects.detail(Resources.projectLabel, project.name),
      ChangeSubjects.detail(Resources.folderLabel, project.rootPath, PermissionDetailKind.Code)
    ], JSON.stringify([chat.title, project.name, project.rootPath]));
  }

  private async chatOfAsync(payload: Readonly<Record<string, JsonValue>>, format: (title: string, files: number) => string, countsFiles: boolean): Promise<ChangeView | null> {
    const chat = await this.chats.findAsync(JsonReader.fromValue(payload).readString(Resources.chatIdField));
    if (Object.isNull(chat))
      return null;

    const project = Object.isNull(chat.projectId) ? null : await this.projects.findAsync(chat.projectId);
    const files = countsFiles && Object.isNull(chat.projectId) ? await this.countFilesOfAsync(chat.id) : 0;
    return new ChangeView(chat.id, format(chat.title, files), [
      ChangeSubjects.detail(Resources.chatLabel, chat.title),
      ...Object.isNull(project) ? [] : [ChangeSubjects.detail(Resources.projectLabel, project.name)],
      ...files === 0 ? [] : [ChangeSubjects.detail(Resources.filesLabel, String(files))]
    ], JSON.stringify([chat.title, project?.name ?? null, files]), countsFiles ? files : null);
  }

  private async archivedChatOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const view = await this.chatOfAsync(payload, Resources.formatArchiveChatRequest, false);
    const work = Object.isNull(view) ? null : await this.openWorkOfAsync(view.subject);
    return Object.isNull(view) || Object.isNull(work) ? view : new ChangeView(view.subject, view.title,
      [...view.details, ChangeSubjects.detail(Resources.openWorkLabel, CoreResources.formatChatWork(this.writtenOf(work)))], view.state);
  }

  private writtenOf(work: ChatWork): ChatWork {
    return Object.isNull(work.reminderAt) ? work : new ChatWork(work.repliers, work.askers, work.taskCount, this.times.dateTimeOf(work.reminderAt));
  }

  public async openWorkOfAsync(chatId: string): Promise<ChatWork | null> {
    const chat = await this.chats.findAsync(chatId);
    const work = Object.isNull(chat) ? null : await this.works.readChatWorkAsync(new ChatIdParams(chat.id));
    return work?.isEmpty === false ? work : null;
  }

  private async memberOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const reader = JsonReader.fromValue(payload);
    const params = new ChatMemberParams(reader.readString(Resources.chatIdField), reader.readString(Resources.teammateIdField));
    const chat = await this.chats.findAsync(params.chatId);
    const teammate = await this.teammates.findAsync(params.teammateId);
    if (Object.isNull(chat) || Object.isNull(teammate) || Object.isNull(await this.chats.findMemberAsync(params)))
      return null;

    return new ChangeView(`${chat.id}${Resources.nameSeparator}${teammate.id}`, Resources.formatRemoveTeammateRequest(teammate.name, chat.title), [
      ChangeSubjects.detail(Resources.teammateLabel, teammate.name),
      ChangeSubjects.detail(Resources.chatLabel, chat.title)
    ], JSON.stringify([teammate.name, chat.title]));
  }

  private async folderOfAsync(payload: Readonly<Record<string, JsonValue>>, view: (chat: Chat, folder: string) => Promise<ChangeView>): Promise<ChangeView | null> {
    const chat = await this.chats.findAsync(JsonReader.fromValue(payload).readString(Resources.chatIdField));
    if (Object.isNull(chat))
      return null;
    const folder = JsonReader.fromValue(payload).readString(Resources.folderField);
    if (!this.path.isAbsolute(folder))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatFolderNotAbsolute(folder)));
    return await view(chat, folder);
  }

  private async attachedFolderOfAsync(chat: Chat, given: string, chatId: string | null): Promise<ChangeView> {
    if (!Object.isNull(chat.projectId))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatChatInProject(chat.title)));
    const folder = await this.locatedOfAsync(given, chatId, t => this.projects.checkAttachedFolderAsync(t));
    return ChangeSubjects.folderView(chat, Resources.formatAttachFolderRequest(chat.title), folder, [
      ...ChangeSubjects.givenOf(given, folder.path),
      ...ChangeSubjects.optional(Resources.replacesLabel, chat.attachedFolder, PermissionDetailKind.Code)
    ]);
  }

  private async addedFolderOfAsync(chat: Chat, given: string, chatId: string | null): Promise<ChangeView> {
    const folder = await this.locatedOfAsync(given, chatId, t => this.projects.checkFolderAsync(t, null));
    return ChangeSubjects.folderView(chat, Resources.formatAddFolderRequest(chat.title), folder, ChangeSubjects.givenOf(given, folder.path));
  }

  private async locatedOfAsync(given: string, chatId: string | null, check: (path: string) => Promise<FolderState>): Promise<LocatedFolder> {
    const resolved = this.path.resolve(given);
    const reached = await this.reachedOfAsync(resolved, chatId);
    if (Object.isNull(reached))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatFolderUnreachable(resolved)));
    if (reached.isNear)
      return new LocatedFolder(await this.locateAsync(resolved, check));
    return new LocatedFolder(reached.path, async () => {
      const real = await this.locateAsync(reached.path, check);
      if (!ProfileFolderPath.isSame(real, reached.path))
        throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatFolderElsewhere(reached.path, real)));
      return real;
    });
  }

  private async reachedOfAsync(resolved: string, chatId: string | null): Promise<ReachedFolder | null> {
    return this.platform === Resources.windowsPlatform ? await this.projects.followFolderAsync(resolved, await this.foldersOfAsync(chatId))
      : new ReachedFolder(resolved, true);
  }

  private async foldersOfAsync(chatId: string | null): Promise<readonly string[]> {
    const chat = Object.isNull(chatId) ? null : await this.chats.findAsync(chatId);
    if (Object.isNull(chat))
      return [];
    const project = Object.isNull(chat.projectId) ? null : await this.projects.findAsync(chat.projectId);
    const organizationId = chat.organizationChat?.organizationId ?? chat.place?.organizationId ?? null;
    const organization = Object.isNull(organizationId) ? null : await this.organization.findAsync(organizationId);
    return [project?.rootPath, chat.attachedFolder, organization?.folder, ...chat.extraFolders].filter(t => Object.isString(t));
  }

  private async locateAsync(folder: string, check: (path: string) => Promise<FolderState>): Promise<string> {
    ChangeSubjects.requirePresent(folder, await check(folder));
    try {
      return await this.realPathOfAsync(folder);
    }
    catch {
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatFolderMissing(folder)));
    }
  }

  private static givenOf(given: string, folder: string): readonly IPermissionDetail[] {
    return given === folder ? [] : [ChangeSubjects.detail(Resources.givenLabel, given, PermissionDetailKind.Code)];
  }

  private async removedFolderOfAsync(chat: Chat, given: string, chatId: string | null): Promise<ChangeView> {
    const resolved = this.path.resolve(given);
    const folder = ChangeSubjects.extraOf(chat, [given, resolved]) ?? await this.linkedExtraOfAsync(chat, resolved, chatId);
    if (Object.isUndefined(folder))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatNotExtraFolder(given, chat.title)));
    return ChangeSubjects.folderView(chat, Resources.formatRemoveFolderRequest(chat.title), new LocatedFolder(folder), ChangeSubjects.givenOf(given, folder));
  }

  private async linkedExtraOfAsync(chat: Chat, resolved: string, chatId: string | null): Promise<string | undefined> {
    const reached = await this.reachedOfAsync(resolved, chatId);
    if (Object.isNull(reached))
      return undefined;
    const extra = ChangeSubjects.extraOf(chat, [reached.path]);
    if (!Object.isUndefined(extra) || !reached.isNear)
      return extra;
    if (await this.projects.checkFolderAsync(resolved, null) !== FolderState.Present)
      return undefined;
    return ChangeSubjects.extraOf(chat, [await this.realPathOfAsync(resolved).catch(() => resolved)]);
  }

  private static extraOf(chat: Chat, paths: readonly string[]): string | undefined {
    return chat.extraFolders.find(t => paths.some(u => ProfileFolderPath.isSame(t, u)));
  }

  private static requirePresent(folder: string, state: FolderState): void {
    if (state !== FolderState.Present)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused,
        state === FolderState.Missing ? Resources.formatFolderMissing(folder) : Resources.formatFolderUnreachable(folder)));
  }

  private static folderView(chat: Chat, title: string, folder: LocatedFolder, more: readonly IPermissionDetail[]): ChangeView {
    return new ChangeView(chat.id, title, [
      ChangeSubjects.detail(Resources.chatLabel, chat.title),
      ChangeSubjects.detail(Resources.folderLabel, folder.path, PermissionDetailKind.Code),
      ...more
    ], JSON.stringify([chat.title, chat.projectId, chat.attachedFolder, chat.extraFolders, folder.path]), null, folder.path, null, folder.locateAsync);
  }

  private async newTeammateOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const reader = JsonReader.fromValue(payload);
    const provider = await this.providers.findAsync(reader.readString(Resources.providerIdField));
    if (Object.isNull(provider))
      return null;

    const name = reader.readString(Resources.nameField);
    return new ChangeView(name, Resources.formatCreateTeammateRequest(name), [
      ChangeSubjects.detail(Resources.nameLabel, name, PermissionDetailKind.AgentText),
      ...ChangeSubjects.optional(Resources.roleLabel, reader.readNullableString(Resources.roleField), PermissionDetailKind.AgentText),
      ChangeSubjects.detail(Resources.providerLabel, provider.label),
      ...ChangeSubjects.optional(Resources.serverLabel, provider.serverAddress, PermissionDetailKind.Code),
      ...ChangeSubjects.optional(Resources.modelLabel, reader.readNullableString(Resources.modelField), PermissionDetailKind.AgentText),
      ...ChangeSubjects.optional(Resources.effortLabel, reader.readNullableString(Resources.effortField), PermissionDetailKind.AgentText),
      ...ChangeSubjects.optional(Resources.contextWindowLabel, ChangeSubjects.windowOf(reader.hasField(Resources.contextWindowField) ? reader.readNullableInteger(Resources.contextWindowField) : null),
        PermissionDetailKind.AgentText)
    ], JSON.stringify([provider.label, provider.serverAddress]));
  }

  private async changedTeammateOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const reader = JsonReader.fromValue(payload);
    const teammate = await this.teammates.findAsync(reader.readString(Resources.teammateIdField));
    if (Object.isNull(teammate))
      return null;
    const valueOf = (field: string, now: string | null): string | null => reader.hasField(field) ? reader.readNullableString(field) : now;
    const providerId = reader.hasField(Resources.providerIdField) ? reader.readString(Resources.providerIdField) : teammate.providerId;
    const provider = await this.providers.findAsync(providerId);
    if (Object.isNull(provider) && providerId !== teammate.providerId)
      return null;

    const kindOf = (field: string, now: string | null): PermissionDetailKind =>
      valueOf(field, now) === now ? PermissionDetailKind.Text : PermissionDetailKind.AgentText;
    const shown = (label: string, field: string, now: string | null): readonly IPermissionDetail[] =>
      ChangeSubjects.optional(label, valueOf(field, now), kindOf(field, now));
    const window = reader.hasField(Resources.contextWindowField) ? reader.readNullableInteger(Resources.contextWindowField) : teammate.contextWindow;
    const server = Object.isNull(provider) ? null : provider.serverAddress;
    const own = await this.providers.findAsync(teammate.providerId);
    return new ChangeView(teammate.id, Resources.formatUpdateTeammateRequest(teammate.name), [
      ChangeSubjects.detail(Resources.teammateLabel, teammate.name),
      ...shown(Resources.nameLabel, Resources.nameField, teammate.name),
      ...shown(Resources.roleLabel, Resources.roleField, teammate.role),
      ChangeSubjects.detail(Resources.providerLabel, provider?.label ?? Resources.noProviderValue),
      ...ChangeSubjects.optional(Resources.serverLabel, server, PermissionDetailKind.Code),
      ...shown(Resources.modelLabel, Resources.modelField, teammate.model),
      ...shown(Resources.effortLabel, Resources.effortField, teammate.effort),
      ...own?.kind === provider?.kind || Object.isNull(teammate.mode) ? []
        : [ChangeSubjects.detail(Resources.modeLabel, Resources.closestModeValue, PermissionDetailKind.AgentText)],
      ...ChangeSubjects.optional(Resources.contextWindowLabel, ChangeSubjects.windowOf(window),
        window === teammate.contextWindow ? PermissionDetailKind.Text : PermissionDetailKind.AgentText)
    ], JSON.stringify([ChangeSubjects.stateOf(teammate), server]), null, null, providerId === teammate.providerId ? null : ToolRisk.High);
  }

  private async movedTeammatesOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const { [Resources.teammateIdsField]: ids, [Resources.chatIdField]: chatId } = payload;
    if (Object.isUndefined(ids) && Object.isUndefined(chatId))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, ProtocolResources.teammateMoveUnnamed));
    const params = TeammateMoveToParams.fromJson(payload);
    const provider = await this.providers.findAsync(params.providerId);
    const chat = Object.isNull(params.chatId) ? null : await this.chats.findAsync(params.chatId);
    if (Object.isNull(provider) || Object.isNull(chat) !== Object.isNull(params.chatId))
      return null;
    const named = params.teammateIds.length > 0 || Object.isNull(chat) ? params.teammateIds
      : (await this.chats.listMembersAsync(new ChatIdParams(chat.id))).map(t => t.teammateId);
    const teammates: Teammate[] = [];
    for (const id of named) {
      const teammate = await this.teammates.findAsync(id);
      if (Object.isNull(teammate))
        return null;
      teammates.push(teammate);
    }
    const names = teammates.map(t => t.name);
    return new ChangeView(named.join(Resources.nameSeparator), Resources.formatMoveTeammatesRequest(names, provider.label), [
      ChangeSubjects.detail(names.length === 1 ? Resources.teammateLabel : Resources.teammatesLabel, names.join(Resources.listSeparator)),
      ...ChangeSubjects.optional(Resources.chatLabel, chat?.title ?? null, PermissionDetailKind.Text),
      ChangeSubjects.detail(Resources.providerLabel, provider.label),
      ...ChangeSubjects.optional(Resources.serverLabel, provider.serverAddress, PermissionDetailKind.Code),
      ...ChangeSubjects.optional(Resources.modelLabel, params.model ?? null, PermissionDetailKind.AgentText)
    ], JSON.stringify([teammates.map(t => ChangeSubjects.stateOf(t)), chat?.title ?? null, provider.label, provider.serverAddress]));
  }

  private async teammateOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const teammate = await this.teammates.findAsync(JsonReader.fromValue(payload).readString(Resources.teammateIdField));
    if (Object.isNull(teammate))
      return null;

    return new ChangeView(teammate.id, Resources.formatDeleteTeammateRequest(teammate.name), [
      ChangeSubjects.detail(Resources.teammateLabel, teammate.name),
      ...ChangeSubjects.optional(Resources.roleLabel, teammate.role, PermissionDetailKind.Text)
    ], ChangeSubjects.stateOf(teammate));
  }

  private async inOrganizationAsync(payload: Readonly<Record<string, JsonValue>>, view: (organization: Organization) => Promise<ChangeView | null>):
    Promise<ChangeView | null> {
    const organization = await this.organization.findAsync(String(payload[Resources.organizationIdField]));
    return Object.isNull(organization) ? null : await view(organization);
  }

  private async newUnitOfAsync(organization: Organization, payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const name = String(payload[Resources.nameField]);
    const under = await this.underOfAsync(organization, payload);
    const lead = await this.leadOfAsync(payload);
    if (Object.isNull(under) || Object.isNull(lead))
      return null;
    return new ChangeView(`${organization.id}${Resources.nameSeparator}${name}`, Resources.formatCreateUnitRequest(name, organization.name), [
      ChangeSubjects.detail(Resources.organizationLabel, organization.name),
      ChangeSubjects.detail(Resources.nameLabel, name, PermissionDetailKind.AgentText),
      ...ChangeSubjects.typeOf(organization, payload),
      under,
      ...lead
    ], ChangeSubjects.organizationStateOf(organization));
  }

  private async changedUnitOfAsync(organization: Organization, payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const lead = await this.leadOfAsync(payload);
    return Object.isNull(lead) ? null : ChangeSubjects.unitView(organization, payload, Resources.formatUpdateUnitRequest, [
      ...Object.hasOwn(payload, Resources.nameField) ? [ChangeSubjects.detail(Resources.nameLabel, String(payload[Resources.nameField]), PermissionDetailKind.AgentText)] : [],
      ...ChangeSubjects.typeOf(organization, payload),
      ...ChangeSubjects.colorOf(payload),
      ...lead
    ]);
  }

  private async movedUnitOfAsync(organization: Organization, payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const under = await this.underOfAsync(organization, payload);
    return Object.isNull(under) ? null : ChangeSubjects.unitView(organization, payload, Resources.formatMoveUnitRequest, [under, ChangeSubjects.positionOf(payload)]);
  }

  private async placedTeammateOfAsync(organization: Organization, payload: Readonly<Record<string, JsonValue>>): Promise<ChangeView | null> {
    const teammate = await this.teammates.findAsync(String(payload[Resources.teammateIdField]));
    if (Object.isNull(teammate))
      return null;
    const subject = `${organization.id}${Resources.nameSeparator}${teammate.id}`;
    const details = [ChangeSubjects.detail(Resources.organizationLabel, organization.name), ChangeSubjects.detail(Resources.teammateLabel, teammate.name)];
    if (Object.isNull(payload[Resources.parentField]))
      return new ChangeView(subject, Resources.formatRemoveTeammateFromOrganizationRequest(teammate.name, organization.name), details,
        ChangeSubjects.organizationStateOf(organization));
    const under = await this.underOfAsync(organization, payload);
    return Object.isNull(under) ? null : new ChangeView(subject, Resources.formatPlaceTeammateRequest(teammate.name, organization.name),
      [...details, under, ChangeSubjects.positionOf(payload)], ChangeSubjects.organizationStateOf(organization));
  }

  private async underOfAsync(organization: Organization, payload: Readonly<Record<string, JsonValue>>): Promise<IPermissionDetail | null> {
    const parent = OrganizationParent.fromJson(payload[Resources.parentField]);
    if (parent.kind === OrganizationNodeKind.Person)
      return ChangeSubjects.detail(Resources.underLabel, Resources.topValue, PermissionDetailKind.AgentText);
    if (parent.kind === OrganizationNodeKind.Teammate) {
      const manager = await this.teammates.findAsync(String(parent.id));
      return Object.isNull(manager) ? null : ChangeSubjects.detail(Resources.reportsToLabel, manager.name, PermissionDetailKind.AgentText);
    }
    const unit = organization.departments.find(t => t.id === parent.id);
    return Object.isUndefined(unit) ? null : ChangeSubjects.detail(Resources.underLabel, unit.name, PermissionDetailKind.AgentText);
  }

  private async leadOfAsync(payload: Readonly<Record<string, JsonValue>>): Promise<readonly IPermissionDetail[] | null> {
    const leaderId = payload[Resources.leaderIdField];
    if (Object.isUndefined(leaderId))
      return [];
    if (Object.isNull(leaderId))
      return [ChangeSubjects.detail(Resources.leadLabel, Resources.noLeadValue, PermissionDetailKind.AgentText)];
    const lead = await this.teammates.findAsync(String(leaderId));
    return Object.isNull(lead) ? null : [ChangeSubjects.detail(Resources.leadLabel, lead.name, PermissionDetailKind.AgentText)];
  }

  private static newOrganizationOf(payload: Readonly<Record<string, JsonValue>>): ChangeView {
    const name = String(payload[Resources.nameField]);
    return new ChangeView(name, Resources.formatCreateOrganizationRequest(name), [ChangeSubjects.detail(Resources.nameLabel, name, PermissionDetailKind.AgentText)],
      JSON.stringify([name]));
  }

  private static organizationView(organization: Organization, format: (name: string) => string, details: readonly IPermissionDetail[]): ChangeView {
    return new ChangeView(organization.id, format(organization.name), [ChangeSubjects.detail(Resources.organizationLabel, organization.name), ...details],
      ChangeSubjects.organizationStateOf(organization));
  }

  private static newUnitTypeOf(organization: Organization, payload: Readonly<Record<string, JsonValue>>): ChangeView {
    const name = String(payload[Resources.nameField]);
    return new ChangeView(`${organization.id}${Resources.nameSeparator}${name}`, Resources.formatCreateUnitTypeRequest(name, organization.name), [
      ChangeSubjects.detail(Resources.organizationLabel, organization.name),
      ChangeSubjects.detail(Resources.nameLabel, name, PermissionDetailKind.AgentText)
    ], ChangeSubjects.organizationStateOf(organization));
  }

  private static unitTypeView(organization: Organization, payload: Readonly<Record<string, JsonValue>>, format: (name: string) => string,
    details: readonly IPermissionDetail[]): ChangeView | null {
    const type = organization.nodeTypes.find(t => t.id === payload[Resources.typeIdField]);
    return Object.isUndefined(type) ? null : new ChangeView(`${organization.id}${Resources.nameSeparator}${type.id}`, format(type.name), [
      ChangeSubjects.detail(Resources.organizationLabel, organization.name),
      ChangeSubjects.detail(Resources.unitTypeLabel, type.name),
      ...details
    ], ChangeSubjects.organizationStateOf(organization));
  }

  private static unitView(organization: Organization, payload: Readonly<Record<string, JsonValue>>, format: (name: string) => string,
    details: readonly IPermissionDetail[]): ChangeView | null {
    const unit = organization.departments.find(t => t.id === payload[Resources.departmentIdField]);
    return Object.isUndefined(unit) ? null : new ChangeView(`${organization.id}${Resources.nameSeparator}${unit.id}`, format(unit.name), [
      ChangeSubjects.detail(Resources.organizationLabel, organization.name),
      ChangeSubjects.detail(Resources.unitLabel, unit.name),
      ...details
    ], ChangeSubjects.organizationStateOf(organization));
  }

  private static typeOf(organization: Organization, payload: Readonly<Record<string, JsonValue>>): readonly IPermissionDetail[] {
    const typeId = payload[Resources.typeIdField];
    if (Object.isUndefined(typeId))
      return [];
    const type = organization.nodeTypes.find(t => t.id === typeId);
    return [ChangeSubjects.detail(Resources.typeLabel, type?.name ?? String(typeId), PermissionDetailKind.AgentText)];
  }

  private static colorOf(payload: Readonly<Record<string, JsonValue>>): readonly IPermissionDetail[] {
    const color = payload[Resources.colorField];
    if (Object.isUndefined(color))
      return [];
    return [ChangeSubjects.detail(Resources.colorLabel, Object.isNull(color) ? Resources.typeColorLabel : String(color), PermissionDetailKind.AgentText)];
  }

  private static positionOf(payload: Readonly<Record<string, JsonValue>>): IPermissionDetail {
    return ChangeSubjects.detail(Resources.positionLabel, String(Number(payload[Resources.orderField]) + 1), PermissionDetailKind.AgentText);
  }

  private static organizationStateOf(organization: Organization): string {
    return JSON.stringify(organization.toJson());
  }

  private static stateOf(teammate: Teammate): string {
    return JSON.stringify([teammate.name, teammate.role, teammate.providerId, teammate.harness, teammate.model, teammate.effort, teammate.speed,
      teammate.mode, teammate.contextWindow]);
  }

  private static windowOf(tokens: number | null): string | null {
    return Object.isNull(tokens) ? null : Resources.formatContextWindowTokens(tokens);
  }

  private static optional(label: string, value: string | null, kind: PermissionDetailKind): readonly IPermissionDetail[] {
    return Object.isNull(value) ? [] : [ChangeSubjects.detail(label, value, kind)];
  }

  private static detail(label: string, value: string, kind: PermissionDetailKind = PermissionDetailKind.Text): IPermissionDetail {
    return new ChangeDetail(label, kind, value);
  }
}
