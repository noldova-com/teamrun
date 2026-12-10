/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MemberToken {
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly joinedAt: string | null;

  public constructor(chatId: string, teammateId: string | null, joinedAt: string | null) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.joinedAt = joinedAt;
  }
}
