/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class AttachmentNames {
  public static ofChat(chatId: string, sentPaths: readonly string[]): readonly string[] {
    return [AttachmentNames.draftFolder(chatId), AttachmentNames.waitingFolder(chatId), ...AttachmentNames.sent(sentPaths)];
  }

  public static sent(paths: readonly string[]): readonly string[] {
    return [...new Set(paths.map(t => basename(t)).filter(t => AttachmentNames.isName(t)))];
  }

  public static draftFolder(chatId: string): string {
    return AttachmentNames.join(Resources.attachmentDraftFilesDirectoryName, chatId);
  }

  public static draft(chatId: string, paths: readonly string[]): readonly string[] {
    return AttachmentNames.sent(paths).map(t => AttachmentNames.join(AttachmentNames.draftFolder(chatId), t));
  }

  public static waitingFolder(chatId: string, waitingId: string | null = null): string {
    const folder = AttachmentNames.join(Resources.attachmentWaitingFilesDirectoryName, chatId);
    return Object.isNull(waitingId) ? folder : AttachmentNames.join(folder, waitingId);
  }

  public static waiting(chatId: string, waitingId: string, paths: readonly string[]): readonly string[] {
    return AttachmentNames.sent(paths).map(t => AttachmentNames.join(AttachmentNames.waitingFolder(chatId, waitingId), t));
  }

  public static withFolders(name: string): readonly string[] {
    const parts = name.split(Resources.attachmentNameSeparator);
    return parts.map((_, index) => parts.slice(0, index + 1).join(Resources.attachmentNameSeparator));
  }

  public static isName(name: string): boolean {
    return basename(name) === name && !String.isNullOrWhitespace(name) && name !== Resources.currentDirectory && name !== Resources.parentDirectory;
  }

  private static join(folder: string, name: string): string {
    return `${folder}${Resources.attachmentNameSeparator}${name}`;
  }
}
