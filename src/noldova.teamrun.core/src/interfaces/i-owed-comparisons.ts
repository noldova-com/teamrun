/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OwedComparison } from "../models/owed-comparison.js";

export interface IOwedComparisons {
  oweAsync(owed: OwedComparison): Promise<boolean>;
  untilComparedAsync(folders: readonly string[], signal: AbortSignal): Promise<void>;
}
