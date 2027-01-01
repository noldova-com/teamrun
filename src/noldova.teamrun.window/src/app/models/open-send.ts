/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenSend {
  public readonly id: string = crypto.randomUUID();
  public readonly chatId: string;
  public isTakenBack: boolean = false;

  public constructor(chatId: string) {
    this.chatId = chatId;
  }
}
