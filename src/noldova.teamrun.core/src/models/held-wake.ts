/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename } from "node:path";

import "@noldova/context.core";

export class HeldWake {
  public readonly messageId: string;
  public readonly chatId: string;
  public readonly folder: string;

  public constructor(messageId: string, chatId: string, folder: string) {
    this.messageId = messageId;
    this.chatId = chatId;
    this.folder = folder;
  }

  public get folderName(): string {
    const name = basename(this.folder);
    return String.isNullOrEmpty(name) ? this.folder : name;
  }
}
