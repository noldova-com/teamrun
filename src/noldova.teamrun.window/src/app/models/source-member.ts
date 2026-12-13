/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { Message } from "@noldova/teamrun.protocol";

import type { WakeReceived } from "./wake-received";

export class SourceMember {
  public constructor(public readonly message: Message, public readonly received: WakeReceived) {
  }

  public get lineCount(): number {
    return this.received.replies.length;
  }
}
