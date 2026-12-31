/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IHeldTime } from "../interfaces/i-held-time.js";

export class NeverHeld implements IHeldTime {
  public readonly heldTime: number = 0;
}
