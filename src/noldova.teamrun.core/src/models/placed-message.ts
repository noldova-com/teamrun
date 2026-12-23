/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { MovedMessages } from "./moved-messages.js";

export class PlacedMessage {
  public readonly message: Message;
  public readonly moved: MovedMessages;

  public constructor(message: Message, moved: MovedMessages) {
    this.message = message;
    this.moved = moved;
  }
}
