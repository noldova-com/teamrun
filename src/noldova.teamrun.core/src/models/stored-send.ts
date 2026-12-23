/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMember, Message, PersonFlagsPayload } from "@noldova/teamrun.protocol";

import type { ChatWake } from "./chat-wake.js";
import type { MovedMessages } from "./moved-messages.js";
import type { ReplyWork } from "./reply-work.js";

export class StoredSend {
  public readonly message: Message;
  public readonly pending: ReplyWork[];
  public readonly wake: ChatWake | null;
  public readonly opening: string | null;
  public readonly joined: readonly ChatMember[];
  public readonly joining: ReplyWork[] | null;
  public readonly flags: PersonFlagsPayload | null;
  public readonly moved: MovedMessages;

  public constructor(message: Message, pending: ReplyWork[], wake: ChatWake | null, opening: string | null, joined: readonly ChatMember[],
    joining: ReplyWork[] | null, flags: PersonFlagsPayload | null, moved: MovedMessages) {
    this.message = message;
    this.pending = pending;
    this.wake = wake;
    this.opening = opening;
    this.joined = joined;
    this.joining = joining;
    this.flags = flags;
    this.moved = moved;
  }
}
