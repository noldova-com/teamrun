/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PlacedMessage } from "./placed-message.js";

export class EndedSession {
  public readonly divider: PlacedMessage;
  public readonly nativeSessionId: string | null;

  public constructor(divider: PlacedMessage, nativeSessionId: string | null) {
    this.divider = divider;
    this.nativeSessionId = nativeSessionId;
  }
}
