/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, PictureSize, Resources as ProtocolResources, ShownSize, WrittenImageReader } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { WrittenImageFolder } from "../../models/written-image-folder.js";
import type { WrittenImagePlaces } from "../../models/written-image-places.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import { FileSystemErrors } from "./file-system-errors.js";
import { ProjectImageReader } from "./project-image.reader.js";

export class ReplyPictures {
  private readonly messages: IMessagesService;
  private readonly placesOfAsync: (chatId: string) => Promise<WrittenImagePlaces>;
  private readonly folderOf: (message: Message, path: string, places: WrittenImagePlaces) => WrittenImageFolder;
  private readonly log: ILog | null;

  public constructor(messages: IMessagesService, placesOfAsync: (chatId: string) => Promise<WrittenImagePlaces>,
    folderOf: (message: Message, path: string, places: WrittenImagePlaces) => WrittenImageFolder, log: ILog | null) {
    this.messages = messages;
    this.placesOfAsync = placesOfAsync;
    this.folderOf = folderOf;
    this.log = log;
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
      await StepPace.yieldAsync();
      const size = this.sizeOf(message, path, places);
      if (!Object.isNull(size))
        sizes.push(new PictureSize(path, size));
    }
    return sizes;
  }

  private sizeOf(message: Message, path: string, places: WrittenImagePlaces): ShownSize | null {
    try {
      const folder = this.folderOf(message, path, places);
      return ShownSize.ofHeader(ProjectImageReader.readHeader(folder.path, folder.target));
    }
    catch (error) {
      if (error instanceof ServiceException || FileSystemErrors.isFileSystemError(error))
        return null;
      throw error;
    }
  }
}
