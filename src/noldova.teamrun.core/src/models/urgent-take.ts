/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class UrgentTake {
  public readonly message: Message;
  public readonly unread: Message | null;

  public constructor(message: Message, unread: Message | null) {
    this.message = message;
    this.unread = unread;
  }
}
