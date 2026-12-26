/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnreachedTeammate {
  public readonly teammateId: string;
  public readonly name: string;
  public readonly chatId: string | null;

  public constructor(teammateId: string, name: string, chatId: string | null) {
    this.teammateId = teammateId;
    this.name = name;
    this.chatId = chatId;
  }
}
