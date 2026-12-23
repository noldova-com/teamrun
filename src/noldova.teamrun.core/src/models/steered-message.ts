/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PersonFlagsPayload } from "@noldova/teamrun.protocol";

import type { PlacedMessage } from "./placed-message.js";

export class SteeredMessage {
  public readonly placed: PlacedMessage;
  public readonly flags: PersonFlagsPayload | null;

  public constructor(placed: PlacedMessage, flags: PersonFlagsPayload | null) {
    this.placed = placed;
    this.flags = flags;
  }
}
