/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HelperPlanner } from "../models/helper-planner.js";

export interface ITrackedSubAgent {
  readonly id: string;
  readonly planner: HelperPlanner | null;
}
