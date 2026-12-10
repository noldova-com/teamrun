/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OutsideChatOpening {
  public readonly chatId: string;
  public readonly made: boolean;

  public constructor(chatId: string, made: boolean) {
    this.chatId = chatId;
    this.made = made;
  }
}
