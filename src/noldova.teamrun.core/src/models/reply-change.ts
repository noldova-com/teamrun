/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class ReplyChange {
  public readonly apply: (message: Message) => Message;
  public isShown: boolean = false;

  public constructor(apply: (message: Message) => Message) {
    this.apply = apply;
  }
}
