/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, isAbsolute, resolve } from "node:path";

import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { AttachedFolderState, type Chat, ChatIdParams, ChatListParams, ErrorCode, Event, EventName, Project, ProjectFolderChange, type ProjectIdParams, ProjectListing, type ProjectOpenParams,
  type ProjectsLayoutSaveParams, type LinkedFile } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { FolderState } from "../../enums/folder-state.js";
import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IDraftsService } from "../../interfaces/i-drafts.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import { Guid } from "../../models/guid.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import type { PictureRead } from "../../models/picture-read.js";
import type { ReachedFolder } from "../../models/reached-folder.js";
import type { ReadProgress } from "../../models/read-progress.js";
import { Resources } from "../../resources.js";
import { RealPlaces } from "../chats/real-places.js";
import type { DatabaseContext } from "../database-context.js";
import { FolderMarks } from "./folder-marks.js";
import type { FolderProbe } from "./folder-probe.js";

export class ProjectsService implements IProjectsService {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly drafts: IDraftsService | null;
  private readonly events: IEventSink | null;
  private readonly folders: FolderProbe;
  private readonly log: ILog | null;
  private readonly places: RealPlaces;
  private readonly missingFolders: FolderMarks = new FolderMarks();
  private readonly missingAttachedFolders: FolderMarks = new FolderMarks();
  private checks: number = 0;

  public constructor(context: DatabaseContext, chats: IChatsService, drafts: IDraftsService | null, events: IEventSink | null,
    folders: FolderProbe, log: ILog | null, places: RealPlaces = new RealPlaces()) {
    this.context = context;
    this.chats = chats;
    this.drafts = drafts;
    this.events = events;
    this.folders = folders;
    this.log = log;
    this.places = places;
  }

  public async listProjectsAsync(transaction?: SqlTransaction): Promise<readonly Project[]> {
    return (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectProjects))).map(t => ProjectsService.readProject(t));
  }

  public async listAsync(): Promise<readonly ProjectListing[]> {
    const projects = await this.listProjectsAsync();
    await this.folders.withinListWaitAsync(Promise.all(projects.map(t => this.checkFolderAsync(t.rootPath, t.id))));
    return projects.map(t => new ProjectListing(t, this.missingFolders.has(t.id)));
  }

  public async checkFolderAsync(path: string, projectId: string | null): Promise<FolderState> {
    const check = ++this.checks;
    const state = await this.folders.checkAsync(path);
    const missing = state !== FolderState.Present;
    if (!Object.isNull(projectId) && this.missingFolders.record(projectId, check, missing))
      this.events?.publish(new Event(EventName.ProjectFolderChanged, new ProjectFolderChange(projectId, missing).toJson()));

    return state;
  }

  public async listAttachedFoldersAsync(): Promise<readonly AttachedFolderState[]> {
    const records = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectAttachedFolders));
    const folders = records.map(t => t.readString(Resources.folderColumn));
    await this.folders.withinListWaitAsync(Promise.all(folders.map(t => this.checkAttachedFolderAsync(t))));

    return folders.map(t => new AttachedFolderState(t, this.missingAttachedFolders.has(t)));
  }

  public followFolderAsync(path: string, folders: readonly string[]): Promise<ReachedFolder | null> {
    return this.folders.followAsync(path, folders);
  }

  public async checkAttachedFolderAsync(path: string): Promise<FolderState> {
    const check = ++this.checks;
    const state = await this.folders.checkAsync(path);
    const missing = state !== FolderState.Present;
    if (this.missingAttachedFolders.record(path, check, missing))
      this.events?.publish(new Event(EventName.AttachedFolderChanged, new AttachedFolderState(path, missing).toJson()));

    return state;
  }

  public checkLinkedFolderAsync(path: string, within: string | null = null): Promise<FolderState> {
    return this.folders.checkLinkedAsync(path, within);
  }

  public readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null> {
    return this.folders.readLinkedFileAsync(path, within);
  }

  public readPictureAsync(path: string, within: string, stopping: AbortSignal): Promise<PictureRead> {
    return this.folders.readPictureAsync(path, within, stopping);
  }

  public readFileInTurnAsync<T extends object | null>(within: string, readAsync: (progress: ReadProgress) => Promise<T>,
    stopping: AbortSignal): Promise<T | undefined> {
    return this.folders.readFileInTurnAsync(within, readAsync, stopping);
  }

  public async findAsync(projectId: string, transaction?: SqlTransaction): Promise<Project | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectProjectById, [projectId]));
    if (Object.isUndefined(record))
      return null;

    return ProjectsService.readProject(record);
  }

  public async openAsync(params: ProjectOpenParams, transaction?: SqlTransaction): Promise<Project> {
    if (!isAbsolute(params.rootPath))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatRootPathNotAbsolute(params.rootPath), [params.rootPath]);

    const given = resolve(params.rootPath);
    const rootPath = Object.isUndefined(transaction) ? await this.knownPathOfAsync(given) : given;
    const opened = Object.isUndefined(transaction)
      ? await this.context.database.connection.runInTransactionAsync(t => this.openRecordAsync(rootPath, t))
      : await this.openRecordAsync(rootPath, transaction);
    void this.checkFolderAsync(opened.rootPath, opened.id).catch(error => this.log?.write(Resources.formatFolderCheckFailed(opened.rootPath, String(error))));
    return opened;
  }

  private async knownPathOfAsync(path: string): Promise<string> {
    const projects = await this.listProjectsAsync();
    if (projects.some(t => t.rootPath === path))
      return path;
    const place = await this.places.readAsync(path);
    if (Object.isNull(place))
      return path;
    for (const project of projects.filter(t => !this.missingFolders.has(t.id)))
      if (await this.places.readAsync(project.rootPath) === place)
        return project.rootPath;
    return path;
  }

  private async openRecordAsync(rootPath: string, transaction: SqlTransaction): Promise<Project> {
    const [existing] = await transaction.queryAsync(new SqlQuery(Resources.selectProjectByRootPath, [rootPath]));
    if (!Object.isUndefined(existing))
      return ProjectsService.readProject(existing);

    const project = new Project(Guid.createVersion7().toString(), ProjectsService.nameOf(rootPath), rootPath, new Date().toISOString());
    const json = JSON.stringify(project.toJson());
    const parameters = [project.id, project.rootPath, json, project.createdAt, project.createdAt];
    await transaction.executeAsync(new SqlQuery(Resources.insertProject, parameters));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Project, project.id, ChangeOperation.Insert, json, transaction);
    return project;
  }

  public async forgetAsync(params: ProjectIdParams, transaction?: SqlTransaction): Promise<readonly string[]> {
    const deleted = Object.isUndefined(transaction)
      ? await this.context.database.connection.runInTransactionAsync(t => this.forgetRecordAsync(params, t))
      : await this.forgetRecordAsync(params, transaction);
    this.missingFolders.forget(params.projectId, ++this.checks);
    if (Object.isUndefined(transaction)) {
      for (const [chat, sent] of deleted) {
        await this.drafts?.removeChatFilesAsync(chat.id);
        await this.drafts?.removeSentFilesAsync(chat.id, sent);
      }
      this.context.reclaimSpace();
    }
    return deleted.map(([t]) => t.id);
  }

  private async forgetRecordAsync(params: ProjectIdParams, transaction: SqlTransaction): Promise<readonly (readonly [Chat, readonly string[]])[]> {
    const project = await this.findAsync(params.projectId, transaction);
    if (Object.isNull(project))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProjectNotFound(params.projectId), [params.projectId]);

    const chats = await this.chats.listAsync(new ChatListParams(params.projectId), transaction);
    const deleted: (readonly [Chat, readonly string[]])[] = [];
    for (const chat of chats) {
      const sent = await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectChatAttachmentPaths, [chat.id], MessageReach.ofChat(chat.id)), transaction);
      deleted.push([chat, sent.map(t => t.readString(Resources.pathColumn))]);
      await this.chats.deleteAsync(new ChatIdParams(chat.id), transaction);
    }
    await transaction.executeAsync(new SqlQuery(Resources.deleteProject, [params.projectId]));
    await this.context.notPutBack.removeAllAsync(project.id, transaction);
    await this.context.owedRemovals.addAsync(OwedRemovalKind.ProjectCheckpoints, [project.id], transaction);
    await this.context.recordDeletionAsync(ChangeEntity.Project, project.id, transaction);
    await this.context.oweReclaimAsync(transaction);
    return deleted;
  }

  public async readLayoutAsync(transaction?: SqlTransaction): Promise<JsonObject | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPreference, [Resources.projectsLayoutPreference]));
    return Object.isUndefined(record) ? null : JsonReader.parse(record.readString(Resources.jsonColumn)).toJson();
  }

  public async saveLayoutAsync(params: ProjectsLayoutSaveParams): Promise<JsonObject> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const previous = await this.readLayoutAsync(transaction);
      if (params.onlyIfNone && !Object.isNull(previous))
        return previous;
      const json = JSON.stringify(params.layout);
      await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [Resources.projectsLayoutPreference, json, new Date().toISOString()]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, Resources.projectsLayoutPreference,
        Object.isNull(previous) ? ChangeOperation.Insert : ChangeOperation.Update, json, transaction);
      return params.layout;
    });
  }

  private static nameOf(rootPath: string): string {
    const name = basename(rootPath);
    return String.isNullOrWhitespace(name) ? rootPath : name;
  }

  private static readProject(record: DataRecord): Project {
    return Project.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
  }
}
