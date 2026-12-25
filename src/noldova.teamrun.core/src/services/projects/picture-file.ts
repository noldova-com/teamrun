/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { type FileHandle, open, stat } from "node:fs/promises";

import { ShownSize } from "@noldova/teamrun.protocol";

import { PictureRead } from "../../models/picture-read.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { ImageSizeReader } from "../engine/image-size.reader.js";
import { HeldDatabases } from "../held-databases.js";
import { FileWithin } from "./file-within.js";

export class PictureFile {
  public static async readAsync(path: string, within: string): Promise<PictureRead> {
    const target = await FileWithin.findAsync(within, path);
    if (Object.isNull(target))
      return PictureRead.missing;
    if (await HeldDatabases.includesAsync(target))
      return PictureRead.unread;
    try {
      return await PictureFile.readTargetAsync(path, within, target);
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return PictureRead.unread;
    }
  }

  private static async readTargetAsync(path: string, within: string, target: string): Promise<PictureRead> {
    const file = await open(target, Resources.nonBlockingReadFlags);
    try {
      if (!await PictureFile.isStillAsync(file, path, within, target))
        return PictureRead.unread;
      return new PictureRead(true, ShownSize.ofHeader(await ImageSizeReader.readOpenedAsync(file)));
    }
    finally {
      await file.close();
    }
  }

  private static async isStillAsync(file: FileHandle, path: string, within: string, target: string): Promise<boolean> {
    if (await FileWithin.findAsync(within, path) !== target)
      return false;
    const opened = await file.stat({ bigint: true });
    const current = await stat(target, { bigint: true });
    return opened.dev === current.dev && opened.ino === current.ino;
  }
}
