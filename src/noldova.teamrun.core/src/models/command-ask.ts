/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CommandAsk {
  public readonly chatId: string;
  public readonly command: string;
  public readonly folder: string;
  public readonly description: string;

  public constructor(chatId: string, command: string, folder: string, description: string) {
    this.chatId = chatId;
    this.command = command;
    this.folder = folder;
    this.description = description;
  }
}
