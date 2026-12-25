/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BigIntStats } from "node:fs";
import { type FileHandle, open, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, relative, sep } from "node:path";
import "@noldova/context.core";
import { AttachmentContent, ErrorCode, MessageAttachment, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";
import { ProjectImage } from "../../models/project-image.js";
import { ReadProgress } from "../../models/read-progress.js";
import { Resources } from "../../resources.js";
import { HeldDatabases } from "../held-databases.js";
import { FileSystemErrors } from "./file-system-errors.js";
import { ImageSizeReader } from "./image-size.reader.js";
import type { SharedImages } from "./shared-images.js";

export class ProjectImageReader {
  private static readonly READ_CHUNK: number = 1024 * 1024;

  public static async readAsync(rootPath: string, path: string, progress: ReadProgress = new ReadProgress()): Promise<AttachmentContent> {
    const image = await ProjectImageReader.loadAsync(rootPath, path, progress);
    return new AttachmentContent(basename(path), image.mediaType, image.bytes.length, image.bytes.toString(Resources.base64Encoding));
  }

  public static async shareAsync(rootPath: string, path: string, copies: SharedImages | null,
    progress: ReadProgress = new ReadProgress()): Promise<MessageAttachment> {
    const image = await ProjectImageReader.loadAsync(rootPath, path, progress);
    if (!Resources.sharedImageExtensions.has(image.mediaType))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageNotShared, [path]);
    return new MessageAttachment(basename(path), image.mediaType, image.bytes.length, copies?.keep(image.bytes, image.mediaType) ?? image.target);
  }

  private static async loadAsync(rootPath: string, path: string, progress: ReadProgress): Promise<ProjectImage> {
    const root = await ProjectImageReader.orGoneAsync(path, progress, () => realpath(rootPath));
    const target = isAbsolute(path) ? await ProjectImageReader.orGoneAsync(path, progress, () => realpath(path)) : null;
    if (Object.isNull(target) || ProjectImageReader.isOutside(root, target))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageOutsideProject, [path]);
    if (await HeldDatabases.includesAsync(target))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageNotAnImage, [path]);
    const file = await ProjectImageReader.orGoneAsync(path, progress, () => open(target, Resources.nonBlockingReadFlags));
    try {
      return await ProjectImageReader.readOpenedAsync(file, path, target, progress);
    }
    finally {
      await file.close();
    }
  }

  private static async readOpenedAsync(file: FileHandle, path: string, target: string, progress: ReadProgress): Promise<ProjectImage> {
    const opened = await progress.afterAsync(file.stat({ bigint: true }));
    if (!await ProjectImageReader.stillLeadsToAsync(path, target, opened, progress))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageGone, [path]);
    const size = Number(opened.size);
    if (size > ProtocolResources.maximumAttachmentReadBytes)
      throw new ServiceException(ErrorCode.TooLarge,
        Resources.formatWrittenImageTooLargeToRead(size, ProtocolResources.maximumAttachmentReadBytes), [path]);
    const data = Buffer.alloc(size + 1);
    let length = 0;
    let read = 0;
    do {
      const rest = Math.min(data.length - length, ProjectImageReader.READ_CHUNK);
      read = (await ProjectImageReader.orGoneAsync(path, progress, () => file.read(data, length, rest, null))).bytesRead;
      length += read;
    } while (read > 0 && length < data.length);
    if (!opened.isFile() || length !== size || !await ProjectImageReader.stillLeadsToAsync(path, target, opened, progress))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageGone, [path]);
    const bytes = data.subarray(0, length);
    const mediaType = ImageSizeReader.mediaTypeOf(bytes);
    if (Object.isNull(mediaType))
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageNotAnImage, [path]);
    return new ProjectImage(target, mediaType, bytes);
  }

  private static async stillLeadsToAsync(path: string, target: string, opened: BigIntStats, progress: ReadProgress): Promise<boolean> {
    if (await ProjectImageReader.orGoneAsync(path, progress, () => realpath(path)) !== target)
      return false;
    const current = await ProjectImageReader.orGoneAsync(path, progress, () => stat(target, { bigint: true }));
    return current.dev === opened.dev && current.ino === opened.ino;
  }

  private static async orGoneAsync<T>(path: string, progress: ReadProgress, action: () => Promise<T>): Promise<T> {
    try {
      return await progress.afterAsync(action());
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      throw new ServiceException(ErrorCode.NotFound, Resources.writtenImageGone, [path]);
    }
  }

  private static isOutside(directory: string, path: string): boolean {
    const child = relative(directory, path);
    return isAbsolute(child) || child === Resources.parentDirectory || child.startsWith(Resources.parentDirectory + sep);
  }
}
