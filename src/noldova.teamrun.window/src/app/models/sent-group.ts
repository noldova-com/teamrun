/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SentMessage } from "./sent-message";

export class SentGroup {
  public readonly sequence: number;

  public constructor(public readonly messages: readonly SentMessage[]) {
    this.sequence = Math.min(...messages.map(t => t.sequence));
  }
}
