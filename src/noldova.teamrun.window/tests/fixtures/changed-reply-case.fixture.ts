/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class ChangedReplyCase {
  public constructor(public readonly name: string, public readonly change: (reply: Message) => Message) {
  }
}
