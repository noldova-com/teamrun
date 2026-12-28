/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

import type { LoweredMode } from "../models/lowered-mode.js";

export interface ILoweredModes {
  loweredModeOfAsync(before: Teammate, after: Teammate): Promise<LoweredMode | null>;
}
