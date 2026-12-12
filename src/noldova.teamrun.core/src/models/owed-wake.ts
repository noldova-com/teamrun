/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OwedWake {
  public readonly messageId: string;
  public readonly chatId: string;
  public readonly taskId: string | null;

  public constructor(messageId: string, chatId: string, taskId: string | null) {
    this.messageId = messageId;
    this.chatId = chatId;
    this.taskId = taskId;
  }
}
