/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChatListParams } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";

export class FolderLeaves {
  private readonly chats: IChatsService;
  private readonly projects: IProjectsService;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly log: ILog | null;
  private readonly findWorkFolderAsync: IEngineCallbacks["findWorkFolderAsync"];
  private readonly track: IEngineCallbacks["track"];
  private readonly closing: AbortController = new AbortController();

  public constructor(services: EngineServices, findWorkFolderAsync: IEngineCallbacks["findWorkFolderAsync"], track: IEngineCallbacks["track"]) {
    this.chats = services.chats;
    this.projects = services.projects;
    this.checkpoints = services.checkpoints;
    this.log = services.log;
    this.findWorkFolderAsync = findWorkFolderAsync;
    this.track = track;
  }

  public async leaveAsync<T>(chatId: string, change: () => Promise<T>): Promise<T> {
    const checkpoints = this.checkpoints;
    if (Object.isNull(checkpoints))
      return await change();
    const chat = await this.chats.findAsync(chatId);
    const left = Object.isNull(chat) ? null : await this.findWorkFolderAsync(chat, false);
    const changed = await change();
    if (!Object.isNull(left))
      this.track(chatId, this.releaseUnusedAsync(checkpoints, left));
    return changed;
  }

  public close(): void {
    this.closing.abort();
  }

  private async releaseUnusedAsync(checkpoints: ReplyCheckpoints, folder: WorkFolder): Promise<void> {
    try {
      if (!await this.isUsedAsync(folder.id))
        await checkpoints.releaseAsync(folder, this.closing.signal);
    }
    catch (error) {
      if (!this.closing.signal.aborted)
        this.log?.write(Resources.formatFolderNotReleased(folder.id, Resources.formatFailureKind(error)));
    }
  }

  private async isUsedAsync(folderId: string): Promise<boolean> {
    const projectIds = [null, ...(await this.projects.listAsync()).map(t => t.project.id)];
    for (const projectId of projectIds)
      for (const chat of await this.chats.listAsync(new ChatListParams(projectId)))
        if ((await this.findWorkFolderAsync(chat, false))?.id === folderId)
          return true;
    return false;
  }
}
