/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MovedMessages } from "./moved-messages.js";
import type { ReplyWork } from "./reply-work.js";

export class PlacedReply {
  public readonly work: ReplyWork;
  public readonly moved: MovedMessages;

  public constructor(work: ReplyWork, moved: MovedMessages) {
    this.work = work;
    this.moved = moved;
  }
}
