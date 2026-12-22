/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatWake } from "./chat-wake.js";

export class ReplyOrigin {
  public readonly watch: ChatWake | null;

  public constructor(watch: ChatWake | null) {
    this.watch = watch;
  }
}
