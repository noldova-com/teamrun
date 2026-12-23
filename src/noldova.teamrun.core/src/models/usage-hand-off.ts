/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMemberParams } from "@noldova/teamrun.protocol";

import type { MovedMessages } from "./moved-messages.js";
import type { ReplyWork } from "./reply-work.js";

export class UsageHandOff {
  public readonly next: ReplyWork | null;
  public readonly member: ChatMemberParams | null;
  public readonly moved: MovedMessages;

  public constructor(next: ReplyWork | null, member: ChatMemberParams | null, moved: MovedMessages) {
    this.next = next;
    this.member = member;
    this.moved = moved;
  }
}
