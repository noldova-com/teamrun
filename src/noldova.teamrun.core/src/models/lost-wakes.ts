/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatWake } from "./chat-wake.js";
import type { PlacedMessage } from "./placed-message.js";

export class LostWakes {
  public readonly placed: PlacedMessage;
  public readonly settled: readonly ChatWake[];

  public constructor(placed: PlacedMessage, settled: readonly ChatWake[]) {
    this.placed = placed;
    this.settled = settled;
  }
}
