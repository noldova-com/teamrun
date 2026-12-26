/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ChatWake } from "./chat-wake.js";
import type { MovedMessages } from "./moved-messages.js";
import type { ReplyWork } from "./reply-work.js";

export class DeliveredWake {
  public readonly stored: Message;
  public readonly item: ReplyWork | null;
  public readonly moved: MovedMessages;
  public readonly settled: readonly ChatWake[];
  public readonly returned: readonly Message[];
  public readonly joined: boolean;

  public constructor(stored: Message, item: ReplyWork | null, moved: MovedMessages, settled: readonly ChatWake[], returned: readonly Message[], joined: boolean) {
    this.stored = stored;
    this.item = item;
    this.moved = moved;
    this.settled = settled;
    this.returned = returned;
    this.joined = joined;
  }
}
