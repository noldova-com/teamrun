/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, PersonFlagsPayload } from "@noldova/teamrun.protocol";

export class SteeredMessage {
  public readonly message: Message;
  public readonly flags: PersonFlagsPayload | null;

  public constructor(message: Message, flags: PersonFlagsPayload | null) {
    this.message = message;
    this.flags = flags;
  }
}
