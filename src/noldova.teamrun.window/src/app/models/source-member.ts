/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, type Message } from "@noldova/teamrun.protocol";

import type { WakeReceived } from "./wake-received";

export class SourceMember {
  public constructor(public readonly message: Message, public readonly received: WakeReceived) {
  }

  public get lineCount(): number {
    return this.received.replies.length;
  }

  public get hasNote(): boolean {
    return this.message.details.some(t => t.kind === DetailKind.Note);
  }
}
