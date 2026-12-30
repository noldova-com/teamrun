/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationWatch } from "@noldova/teamrun.protocol";

import type { AutomationFindings } from "../models/automation-findings.js";

export interface IAutomationWatcher {
  readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings>;
}
