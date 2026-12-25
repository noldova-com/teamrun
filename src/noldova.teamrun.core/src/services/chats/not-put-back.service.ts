/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { type ChatIdParams, Event, EventName, type FilesNotPutBack, type NotPutBackDoneParams, NotPutBackNotice } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { INotPutBackService } from "../../interfaces/i-not-put-back.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { FolderMarks } from "./folder-marks.js";
import { WorkFolders } from "../engine/work-folders.js";
import type { OrganizationService } from "../organization/organization.service.js";

export class NotPutBackService implements INotPutBackService {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly folders: WorkFolders;
  private readonly events: IEventSink;
  private readonly marks: FolderMarks;

  public constructor(context: DatabaseContext, chats: IChatsService, projects: IProjectsService, organization: OrganizationService, events: IEventSink,
    marks: FolderMarks = new FolderMarks()) {
    this.context = context;
    this.chats = chats;
    this.folders = new WorkFolders(context, projects, organization);
    this.events = events;
    this.marks = marks;
  }

  public async listAsync({ chatId }: ChatIdParams): Promise<readonly NotPutBackNotice[]> {
    const chat = await this.chats.findAsync(chatId);
    const folder = Object.isNull(chat) ? null : await this.folders.findWorkFolderAsync(chat, false);
    if (Object.isNull(folder))
      return [];
    const notices = (await this.context.notPutBack.listAsync(folder.id))
      .map(t => new NotPutBackNotice(folder.id, join(folder.path, t.folder), t.folder, t.paths));
    const marks = await Promise.all(notices.map(t => this.marks.readAsync(t.path)));
    return notices.filter((_, index) => !Object.isNull(marks[index]));
  }

  public async keepAsync(identity: string, folders: readonly FilesNotPutBack[]): Promise<void> {
    if (!Resources.checkpointIdentityPattern.test(identity))
      return;
    const seen: FilesNotPutBack[] = [];
    for (const { files, path, mark } of (await this.context.notPutBack.listSeenAsync(identity)).filter(t => t.mark !== String.empty))
      if (await this.marks.readAsync(path) === mark)
        seen.push(files);
    const added = folders.filter(t => !seen.some(u => u.folder === t.folder && t.paths.every(v => u.paths.includes(v))));
    if (added.length === 0)
      return;
    await this.context.notPutBack.keepAsync(identity, added);
    this.publish();
  }

  public async endAsync({ identity, folder, path }: NotPutBackDoneParams): Promise<void> {
    await this.context.notPutBack.seeAsync(identity, folder, path, String.empty);
    this.publish();
    await this.context.notPutBack.seeAsync(identity, folder, path, await this.marks.readAsync(path) ?? String.empty);
  }

  private publish(): void {
    this.events.publish(new Event(EventName.NotPutBackChanged, null));
  }
}
