/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMergedState } from "./i-merged-state.ts";
import type { IVitestLogger } from "./i-vitest-logger.ts";

export interface IMergedRun {
  readonly logger: IVitestLogger;
  readonly state: IMergedState;
}
