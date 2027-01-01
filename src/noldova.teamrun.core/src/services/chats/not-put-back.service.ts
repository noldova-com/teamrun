/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { Event, EventName, type FilesNotPutBack, NotPutBackDoneParams, NotPutBackNotice, ProfileFolderPath,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { INotPutBackService } from "../../interfaces/i-not-put-back.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { SeenFolder } from "../../models/seen-folder.js";
import { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { FolderMarks } from "./folder-marks.js";
import { UsedFolders } from "./used-folders.js";

export class NotPutBackService implements INotPutBackService {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly projects: IProjectsService;
  private readonly events: IEventSink;
  private readonly marks: FolderMarks;
  private readonly gone: Set<string> = new Set();

  public constructor(context: DatabaseContext, chats: IChatsService, projects: IProjectsService, events: IEventSink, marks: FolderMarks = new FolderMarks()) {
    this.context = context;
    this.chats = chats;
    this.projects = projects;
    this.events = events;
    this.marks = marks;
  }

  public async listAsync(): Promise<readonly NotPutBackNotice[]> {
    const placed = await this.placedAsync();
    const notices = await Promise.all(placed.filter(t => !placed.some(u => !u.isInPlace && NotPutBackService.isOlder(t, u.path, u.version)))
      .map(async ({ identity, rootPath, path, folder, paths, version }) => {
        const mark = await this.markAsync(path);
        return Object.isNull(mark) ? null : new NotPutBackNotice(identity, rootPath, path, folder, paths, version, mark);
      }));
    return notices.filter(t => !Object.isNull(t));
  }

  public async keepAsync(identity: string, folders: readonly FilesNotPutBack[]): Promise<void> {
    if (!Resources.checkpointIdentityPattern.test(identity))
      return;
    const others: SeenFolder[] = [];
    for (const seen of await this.context.notPutBack.listSeenAsync(identity))
      if (seen.mark === String.empty || await this.marks.readAsync(seen.path) !== seen.mark)
        others.push(seen);
    if (await this.context.notPutBack.keepAsync(identity, folders, others))
      this.publish();
  }

  public async endAsync(params: NotPutBackDoneParams): Promise<void> {
    if (await this.context.notPutBack.seeAsync(params) && params.folder !== ProtocolResources.restoredFolder)
      for (const { identity, folder, path, version } of (await this.placedAsync()).filter(t => NotPutBackService.isOlder(t, params.path, params.version)))
        await this.context.notPutBack.seeAsync(new NotPutBackDoneParams(identity, folder, path, version, params.mark));
    this.publish();
  }

  private static isOlder(notice: NotPutBackNotice, path: string, version: string): boolean {
    return !notice.isInPlace && notice.version < version && ProfileFolderPath.isSame(notice.path, path);
  }

  private async placedAsync(): Promise<readonly NotPutBackNotice[]> {
    const kept = await this.context.notPutBack.listAsync();
    if (kept.length === 0)
      return [];
    const attached = (await UsedFolders.listAsync(this.context)).map(t => WorkFolder.attached(t));
    const placed = await Promise.all(kept.map(async ({ identity, files, version }) => {
      const root = attached.find(t => t.id === identity)?.path ?? await this.rootOfAsync(identity);
      return Object.isNull(root) ? null : new NotPutBackNotice(identity, root, join(root, files.folder), files.folder, files.paths, version, String.empty);
    }));
    return placed.filter(t => !Object.isNull(t));
  }

  private async rootOfAsync(identity: string): Promise<string | null> {
    const project = await this.projects.findAsync(identity);
    if (!Object.isNull(project))
      return project.rootPath;
    return Object.isNull(await this.chats.findAsync(identity)) ? null : this.context.chatFolders.pathOf(identity);
  }

  private async markAsync(path: string): Promise<string | null> {
    const mark = await this.marks.readAsync(path, Resources.notPutBackListDeadline);
    if (mark !== String.empty)
      return mark;
    void this.checkAsync(path);
    return this.gone.has(path) ? null : mark;
  }

  private async checkAsync(path: string): Promise<void> {
    const mark = await this.marks.readAsync(path);
    const isGone = Object.isNull(mark);
    if (mark === String.empty || isGone === this.gone.has(path))
      return;
    if (isGone)
      this.gone.add(path);
    else
      this.gone.delete(path);
    this.publish();
  }

  private publish(): void {
    this.events.publish(new Event(EventName.NotPutBackChanged, null));
  }
}
