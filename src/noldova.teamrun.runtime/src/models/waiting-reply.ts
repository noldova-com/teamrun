/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WaitingReply {
  public readonly chatId: string;
  public readonly teammateName: string;

  public constructor(chatId: string, teammateName: string) {
    this.chatId = chatId;
    this.teammateName = teammateName;
  }
}
