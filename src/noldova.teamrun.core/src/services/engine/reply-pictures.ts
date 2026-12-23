/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, PictureSize, Resources as ProtocolResources, WrittenImageReader } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import { PictureRead } from "../../models/picture-read.js";
import type { WrittenImageFolder } from "../../models/written-image-folder.js";
import type { WrittenImagePlaces } from "../../models/written-image-places.js";
import { Resources } from "../../resources.js";

export class ReplyPictures {
  private readonly messages: IMessagesService;
  private readonly placesOfAsync: (chatId: string) => Promise<WrittenImagePlaces>;
  private readonly foldersOf: (message: Message, path: string, places: WrittenImagePlaces) => readonly WrittenImageFolder[];
  private readonly projects: IProjectsService;
  private readonly log: ILog | null;
  private readonly stopping: AbortController = new AbortController();

  public constructor(messages: IMessagesService, placesOfAsync: (chatId: string) => Promise<WrittenImagePlaces>,
    foldersOf: (message: Message, path: string, places: WrittenImagePlaces) => readonly WrittenImageFolder[], projects: IProjectsService,
    log: ILog | null) {
    this.messages = messages;
    this.placesOfAsync = placesOfAsync;
    this.foldersOf = foldersOf;
    this.projects = projects;
    this.log = log;
  }

  public close(): void {
    this.stopping.abort();
  }

  public async keepSizesAsync(chatId: string, messageId: string): Promise<void> {
    try {
      const message = await this.messages.findAsync(messageId);
      if (Object.isNull(message) || Object.isNull(message.endedAt) || message.pictureSizes.length > 0)
        return;
      const sizes = await this.sizesOfAsync(message, await this.placesOfAsync(chatId));
      if (sizes.length > 0)
        await this.messages.addPictureSizesAsync(messageId, sizes);
    }
    catch (error) {
      this.log?.write(Resources.formatPictureSizesNotKept(chatId, Resources.formatFailureKind(error)));
    }
  }

  private async sizesOfAsync(message: Message, places: WrittenImagePlaces): Promise<readonly PictureSize[]> {
    const reader = new WrittenImageReader();
    const generated = message.details.filter(t => Object.isNull(reader.storedPathOf(t))).map(t => reader.generatedPathOf(t, places.main))
      .filter(t => !Object.isNull(t));
    const paths = new Set([...reader.markdownImagePathsIn(message, places.main, places.others), ...reader.shownPathsOf(message, places.main), ...generated]);
    const sizes: PictureSize[] = [];
    for (const path of [...paths].slice(0, ProtocolResources.maximumPictureSizes)) {
      const { size } = await this.readAsync(this.foldersOf(message, path, places));
      if (!Object.isNull(size))
        sizes.push(new PictureSize(path, size));
    }
    return sizes;
  }

  private async readAsync(folders: readonly WrittenImageFolder[]): Promise<PictureRead> {
    for (const folder of folders) {
      if (this.stopping.signal.aborted)
        return PictureRead.unread;
      const read = await this.projects.readPictureAsync(folder.target, folder.path, this.stopping.signal);
      if (read.isFound)
        return read;
    }
    return PictureRead.missing;
  }
}
