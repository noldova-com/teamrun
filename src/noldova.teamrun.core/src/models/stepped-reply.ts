/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SteppedReply {
  public readonly messageId: string;
  public readonly chatId: string;

  public constructor(messageId: string, chatId: string) {
    this.messageId = messageId;
    this.chatId = chatId;
  }
}
