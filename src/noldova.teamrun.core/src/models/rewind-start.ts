/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class RewindStart {
  public readonly message: Message;
  public readonly draft: Message;
  public readonly reason: string | null;

  public constructor(message: Message, draft: Message, reason: string | null) {
    this.message = message;
    this.draft = draft;
    this.reason = reason;
  }
}
