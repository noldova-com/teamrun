/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMemberParams } from "@noldova/teamrun.protocol";

import type { ReplyWork } from "./reply-work.js";

export class UsageHandOff {
  public readonly next: ReplyWork | null;
  public readonly member: ChatMemberParams | null;

  public constructor(next: ReplyWork | null, member: ChatMemberParams | null) {
    this.next = next;
    this.member = member;
  }
}
