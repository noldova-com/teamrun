/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ChatArchive } from "./chat-archive.js";
import { ChatInheritance } from "./chat-inheritance.js";
import { ChatPlace } from "./chat-place.js";
import { ChatResponder } from "./chat-responder.js";
import { ChatReturn } from "./chat-return.js";
import { ForkedSession } from "./forked-session.js";
import type { Organization } from "./organization.js";
import { OrganizationChat } from "./organization-chat.js";

export class Chat {
  public readonly id: string;
  public readonly projectId: string | null;
  public readonly title: string;
  public readonly createdAt: string;
  public readonly updatedAt: string;
  public readonly sessionReset: boolean;
  public readonly forkedSession: ForkedSession | null;
  public readonly responder: ChatResponder | null;
  public readonly edited: boolean;
  public readonly folder: string | null;
  public readonly planFirst: boolean;
  public readonly approvedPlanTeammates: readonly string[];
  public readonly approvedResponderPlan: boolean;
  public readonly titleChosen: boolean;
  public readonly attachedFolder: string | null;
  public readonly organizationChat: OrganizationChat | null;
  public readonly place: ChatPlace | null;
  public readonly extraFolders: readonly string[];
  public readonly allowedGitHubAccounts: readonly string[];
  public readonly refusedGitHubAccounts: readonly string[];
  public readonly defaultResponder: ChatResponder | null;
  public readonly ownFolder: string | null;
  public readonly pageWorkspaces: readonly string[];
  public readonly inheritance: ChatInheritance | null;
  public readonly archive: ChatArchive | null;
  public readonly returnedBy: ChatReturn | null;

  public constructor(
    id: string,
    projectId: string | null,
    title: string,
    createdAt: string,
    updatedAt: string,
    sessionReset: boolean = false,
    forkedSession: ForkedSession | null = null,
    responder: ChatResponder | null = null,
    edited: boolean = false,
    folder: string | null = null,
    planFirst: boolean = false,
    approvedPlanTeammates: readonly string[] = [],
    approvedResponderPlan: boolean = false,
    titleChosen: boolean = false,
    attachedFolder: string | null = null,
    organizationChat: OrganizationChat | null = null,
    place: ChatPlace | null = null,
    extraFolders: readonly string[] = [],
    allowedGitHubAccounts: readonly string[] = [],
    refusedGitHubAccounts: readonly string[] = [],
    defaultResponder: ChatResponder | null = null,
    ownFolder: string | null = null,
    pageWorkspaces: readonly string[] = [],
    inheritance: ChatInheritance | null = null,
    archive: ChatArchive | null = null,
    returnedBy: ChatReturn | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Object.isNull(projectId))
      ArgumentException.throwIfNullOrWhitespace(projectId, Resources.projectIdField);
    ArgumentException.throwIfNullOrWhitespace(title, Resources.titleField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);
    if (!Object.isNull(folder))
      ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);
    if (!Object.isNull(attachedFolder))
      ArgumentException.throwIfNullOrWhitespace(attachedFolder, Resources.attachedFolderField);
    if (!Object.isNull(ownFolder))
      ArgumentException.throwIfNullOrWhitespace(ownFolder, Resources.ownFolderField);
    for (const pageWorkspace of pageWorkspaces)
      ArgumentException.throwIfNullOrWhitespace(pageWorkspace, Resources.pageWorkspacesField);
    for (const extraFolder of extraFolders)
      ArgumentException.throwIfNullOrWhitespace(extraFolder, Resources.extraFoldersField);
    for (const login of [...allowedGitHubAccounts, ...refusedGitHubAccounts])
      ArgumentException.throwIfNullOrWhitespace(login, Resources.gitHubAccountsField);
    for (const teammateId of approvedPlanTeammates)
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.approvedPlanTeammatesField);

    this.id = id;
    this.projectId = projectId;
    this.title = title;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.sessionReset = sessionReset;
    this.forkedSession = forkedSession;
    this.responder = responder;
    this.edited = edited;
    this.folder = folder;
    this.planFirst = planFirst;
    this.approvedPlanTeammates = [...approvedPlanTeammates];
    this.approvedResponderPlan = approvedResponderPlan;
    this.titleChosen = titleChosen;
    this.attachedFolder = attachedFolder;
    this.organizationChat = organizationChat;
    this.place = place;
    this.extraFolders = [...extraFolders];
    this.allowedGitHubAccounts = [...allowedGitHubAccounts];
    this.refusedGitHubAccounts = [...refusedGitHubAccounts];
    this.defaultResponder = defaultResponder;
    this.ownFolder = ownFolder;
    this.pageWorkspaces = [...pageWorkspaces];
    this.inheritance = inheritance;
    this.archive = archive;
    this.returnedBy = returnedBy;
  }

  public get isArchived(): boolean {
    return !Object.isNull(this.archive);
  }

  public get pageWorkspace(): string {
    return this.projectId ?? Resources.projectlessPageProfile;
  }

  public static fromJson(value: unknown, path?: string): Chat {
    return Chat.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): Chat {
    return new Chat(
      reader.readNonBlankString(Resources.idField),
      Object.isNull(reader.readNullableString(Resources.projectIdField)) ? null : reader.readNonBlankString(Resources.projectIdField),
      reader.readNonBlankString(Resources.titleField),
      reader.readNonBlankString(Resources.createdAtField),
      reader.readNonBlankString(Resources.updatedAtField),
      reader.hasField(Resources.sessionResetField) ? reader.readBoolean(Resources.sessionResetField) : false,
      Chat.readForkedSession(reader),
      Chat.readResponder(reader, Resources.responderField),
      reader.hasField(Resources.editedField) ? reader.readBoolean(Resources.editedField) : false,
      reader.hasField(Resources.folderField) && !Object.isNull(reader.readNullableString(Resources.folderField))
        ? reader.readNonBlankString(Resources.folderField) : null,
      reader.hasField(Resources.planFirstField) && reader.readBoolean(Resources.planFirstField),
      reader.hasField(Resources.approvedPlanTeammatesField) ? reader.readStringArray(Resources.approvedPlanTeammatesField) : [],
      reader.hasField(Resources.approvedResponderPlanField) && reader.readBoolean(Resources.approvedResponderPlanField),
      reader.hasField(Resources.titleChosenField) && reader.readBoolean(Resources.titleChosenField),
      reader.hasField(Resources.attachedFolderField) && !Object.isNull(reader.readNullableString(Resources.attachedFolderField))
        ? reader.readNonBlankString(Resources.attachedFolderField) : null,
      Chat.readOrganizationChat(reader),
      Chat.readPlace(reader),
      reader.hasField(Resources.extraFoldersField) ? reader.readStringArray(Resources.extraFoldersField) : [],
      reader.hasField(Resources.allowedGitHubAccountsField) ? reader.readStringArray(Resources.allowedGitHubAccountsField) : [],
      reader.hasField(Resources.refusedGitHubAccountsField) ? reader.readStringArray(Resources.refusedGitHubAccountsField) : [],
      Chat.readResponder(reader, Resources.defaultResponderField),
      reader.hasField(Resources.ownFolderField) ? reader.readNonBlankString(Resources.ownFolderField) : null,
      reader.hasField(Resources.pageWorkspacesField) ? reader.readStringArray(Resources.pageWorkspacesField) : [],
      Chat.readInheritance(reader),
      Chat.readArchive(reader),
      reader.hasField(Resources.returnedByField) ? ChatReturn.fromReader(reader.readObject(Resources.returnedByField)) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.projectIdField]: this.projectId,
      [Resources.titleField]: this.title,
      [Resources.createdAtField]: this.createdAt,
      [Resources.updatedAtField]: this.updatedAt,
      [Resources.sessionResetField]: this.sessionReset,
      [Resources.forkedSessionField]: Object.isNull(this.forkedSession) ? null : this.forkedSession.toJson(),
      [Resources.responderField]: Object.isNull(this.responder) ? null : this.responder.toJson(),
      [Resources.editedField]: this.edited,
      [Resources.folderField]: this.folder,
      ...this.planFirst ? { [Resources.planFirstField]: true } : {},
      ...this.approvedPlanTeammates.length > 0 ? { [Resources.approvedPlanTeammatesField]: [...this.approvedPlanTeammates] } : {},
      ...this.approvedResponderPlan ? { [Resources.approvedResponderPlanField]: true } : {},
      ...this.titleChosen ? { [Resources.titleChosenField]: true } : {},
      ...Object.isNull(this.attachedFolder) ? {} : { [Resources.attachedFolderField]: this.attachedFolder },
      ...Object.isNull(this.organizationChat) ? {} : { [Resources.organizationChatField]: this.organizationChat.toJson() },
      ...Object.isNull(this.place) ? {} : { [Resources.placeField]: this.place.toJson() },
      ...this.extraFolders.length > 0 ? { [Resources.extraFoldersField]: [...this.extraFolders] } : {},
      ...this.allowedGitHubAccounts.length > 0 ? { [Resources.allowedGitHubAccountsField]: [...this.allowedGitHubAccounts] } : {},
      ...this.refusedGitHubAccounts.length > 0 ? { [Resources.refusedGitHubAccountsField]: [...this.refusedGitHubAccounts] } : {},
      ...Object.isNull(this.defaultResponder) ? {} : { [Resources.defaultResponderField]: this.defaultResponder.toJson() },
      ...Object.isNull(this.ownFolder) ? {} : { [Resources.ownFolderField]: this.ownFolder },
      ...this.pageWorkspaces.length > 0 ? { [Resources.pageWorkspacesField]: [...this.pageWorkspaces] } : {},
      ...Object.isNull(this.inheritance) ? {} : { [Resources.inheritanceField]: this.inheritance.toJson() },
      ...Object.isNull(this.archive) ? {} : { [Resources.archiveField]: this.archive.toJson() },
      ...Object.isNull(this.returnedBy) ? {} : { [Resources.returnedByField]: this.returnedBy.toJson() }
    };
  }

  public withTitle(title: string, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public withProjectId(projectId: string, updatedAt: string): Chat {
    return new Chat(this.id, projectId, this.title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      null, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, null, this.organizationChat, this.place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, null,
      [...new Set([this.pageWorkspace, ...this.pageWorkspaces])].filter(t => t !== projectId), this.inheritance, this.archive, this.returnedBy);
  }

  public withArchive(archive: ChatArchive | null, returnedBy: ChatReturn | null = null): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, archive, returnedBy);
  }

  public mainFolderIn(projectRoot: string | null, organizations: readonly Organization[]): string | null {
    if (!Object.isNull(this.projectId))
      return projectRoot;
    if (!Object.isNull(this.attachedFolder))
      return this.attachedFolder;
    const organizationId = this.organizationChat?.organizationId ?? this.place?.organizationId ?? null;
    return organizations.find(t => t.id === organizationId)?.folder ?? this.folder;
  }

  public withFolder(folder: string | null): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat, this.place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withOwnFolder(ownFolder: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public withAttachedFolder(attachedFolder: string | null, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, attachedFolder, this.organizationChat, this.place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withExtraFolders(extraFolders: readonly string[], updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat, this.place,
      extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withSessionReset(sessionReset: boolean, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, sessionReset, null, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public withForkedSession(forkedSession: ForkedSession | null, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, false, forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public get defaultSettings(): ChatResponder | null {
    return !Object.isNull(this.responder) && Object.isNull(this.responder.teammateId) ? this.responder : this.defaultResponder;
  }

  public withResponder(responder: ChatResponder | null): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts,
      Object.isNull(responder) || !Object.isNull(responder.teammateId) ? this.defaultSettings : null, this.ownFolder, this.pageWorkspaces,
      this.asksModeOf(responder?.teammateId ?? null) ? this.inheritance : this.inheritance?.withHeir(null) ?? null, this.archive, this.returnedBy);
  }

  public asksModeOf(teammateId: string | null): boolean {
    return !Object.isNull(teammateId) && this.inheritance?.heirId === teammateId;
  }

  public withModeAsked(inheritance: ChatInheritance): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, new ChatResponder(inheritance.heirId),
      this.edited, this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      inheritance, this.archive, this.returnedBy);
  }

  public withHeir(teammateId: string): Chat {
    const approved = this.inheritance?.planApproved === true && !this.approvedPlanTeammates.includes(teammateId)
      ? [...this.approvedPlanTeammates, teammateId] : this.approvedPlanTeammates;
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, new ChatResponder(teammateId),
      this.edited, this.folder, this.planFirst, approved, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      null, this.archive, this.returnedBy);
  }

  public withoutOrganizationChat(): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, null, this.place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withPlace(place: ChatPlace | null, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat, place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public asEdited(): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, true,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public withChosenTitle(title: string, updatedAt: string): Chat {
    return new Chat(this.id, this.projectId, title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, true,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, true, this.attachedFolder, this.organizationChat, this.place,
      this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public plansFirst(teammateId: string | null): boolean {
    return this.planFirst && (Object.isNull(teammateId) ? !this.approvedResponderPlan : !this.approvedPlanTeammates.includes(teammateId));
  }

  public gitHubAccountAnswerOf(login: string): boolean | null {
    if (this.allowedGitHubAccounts.includes(login))
      return true;
    return this.refusedGitHubAccounts.includes(login) ? false : null;
  }

  public withGitHubAccountAnswer(login: string, isAllowed: boolean, updatedAt: string): Chat {
    const allowed = this.allowedGitHubAccounts.filter(t => t !== login);
    const refused = this.refusedGitHubAccounts.filter(t => t !== login);
    return new Chat(this.id, this.projectId, this.title, this.createdAt, updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, this.approvedPlanTeammates, this.approvedResponderPlan, this.titleChosen, this.attachedFolder, this.organizationChat,
      this.place, this.extraFolders, isAllowed ? [...allowed, login] : allowed, isAllowed ? refused : [...refused, login],
      this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withPlanFirst(planFirst: boolean): Chat {
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, planFirst, [], false, this.titleChosen, this.attachedFolder, this.organizationChat, this.place, this.extraFolders,
      this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  public withPlanApproved(teammateId: string | null): Chat {
    if (!this.planFirst)
      return this;
    const teammates = Object.isNull(teammateId) || this.approvedPlanTeammates.includes(teammateId) ? this.approvedPlanTeammates
      : [...this.approvedPlanTeammates, teammateId];
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, teammates, this.approvedResponderPlan || Object.isNull(teammateId), this.titleChosen, this.attachedFolder,
      this.organizationChat, this.place, this.extraFolders, this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces,
      this.inheritance, this.archive, this.returnedBy);
  }

  public withPlanReopened(teammateId: string | null): Chat {
    if (!this.planFirst)
      return this;
    return new Chat(this.id, this.projectId, this.title, this.createdAt, this.updatedAt, this.sessionReset, this.forkedSession, this.responder, this.edited,
      this.folder, this.planFirst, Object.isNull(teammateId) ? this.approvedPlanTeammates : this.approvedPlanTeammates.filter(t => t !== teammateId),
      this.approvedResponderPlan && !Object.isNull(teammateId), this.titleChosen, this.attachedFolder, this.organizationChat, this.place, this.extraFolders,
      this.allowedGitHubAccounts, this.refusedGitHubAccounts, this.defaultResponder, this.ownFolder, this.pageWorkspaces, this.inheritance,
      this.archive, this.returnedBy);
  }

  private static readArchive(reader: JsonReader): ChatArchive | null {
    const archive = reader.hasField(Resources.archiveField) ? reader.readNullableObject(Resources.archiveField) : null;

    return Object.isNull(archive) ? null : ChatArchive.fromReader(archive);
  }

  private static readInheritance(reader: JsonReader): ChatInheritance | null {
    const inheritance = reader.hasField(Resources.inheritanceField) ? reader.readNullableObject(Resources.inheritanceField) : null;

    return Object.isNull(inheritance) ? null : ChatInheritance.fromReader(inheritance);
  }

  private static readForkedSession(reader: JsonReader): ForkedSession | null {
    const fork = reader.hasField(Resources.forkedSessionField) ? reader.readNullableObject(Resources.forkedSessionField) : null;

    return Object.isNull(fork) ? null : ForkedSession.fromReader(fork);
  }

  private static readOrganizationChat(reader: JsonReader): OrganizationChat | null {
    const chat = reader.hasField(Resources.organizationChatField) ? reader.readNullableObject(Resources.organizationChatField) : null;

    return Object.isNull(chat) ? null : OrganizationChat.fromReader(chat);
  }

  private static readPlace(reader: JsonReader): ChatPlace | null {
    const place = reader.hasField(Resources.placeField) ? reader.readNullableObject(Resources.placeField) : null;

    return Object.isNull(place) ? null : ChatPlace.fromReader(place);
  }

  private static readResponder(reader: JsonReader, field: string): ChatResponder | null {
    const responder = reader.hasField(field) ? reader.readNullableObject(field) : null;

    return Object.isNull(responder) ? null : ChatResponder.fromReader(responder);
  }
}
