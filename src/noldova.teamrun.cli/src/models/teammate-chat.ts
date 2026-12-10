/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat } from "@noldova/teamrun.protocol";

export class TeammateChat {
  public readonly chat: Chat;
  public readonly members: readonly string[];

  public constructor(chat: Chat, members: readonly string[]) {
    this.chat = chat;
    this.members = members;
  }
}
