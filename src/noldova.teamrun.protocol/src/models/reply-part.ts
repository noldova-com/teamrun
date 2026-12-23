/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "./message.js";
import type { MessageDetail } from "./message-detail.js";

export class ReplyPart {
  public readonly details: readonly MessageDetail[];
  public readonly steer: Message | null;

  public constructor(details: readonly MessageDetail[], steer: Message | null) {
    this.details = details;
    this.steer = steer;
  }
}
