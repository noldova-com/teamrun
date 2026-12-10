/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat } from "@noldova/teamrun.protocol";

export class OrganizationChatOpening {
  public readonly chat: Chat;
  public readonly made: boolean;

  public constructor(chat: Chat, made: boolean) {
    this.chat = chat;
    this.made = made;
  }
}
