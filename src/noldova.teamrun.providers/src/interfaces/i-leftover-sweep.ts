/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LeftProcess } from "../models/left-process.js";

export interface ILeftoverSweep {
  endAllLeftoversAsync(exits: readonly LeftProcess[]): Promise<void>;
}
