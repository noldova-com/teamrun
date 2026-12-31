/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationWatch } from "@noldova/teamrun.protocol";

import type { AutomationCheck } from "../models/automation-check.js";
import type { AutomationFindings } from "../models/automation-findings.js";
import type { AutomationOrigin } from "../models/automation-origin.js";

export interface IAutomationWatcher {
  readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings>;
  checkAsync(watch: AutomationWatch, origin: AutomationOrigin, actorIds: readonly string[], signal: AbortSignal): Promise<AutomationCheck>;
}
