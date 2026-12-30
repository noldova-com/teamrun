/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationRule } from "@noldova/teamrun.protocol";

import type { AutomationMode } from "../models/automation-mode.js";

export interface IAutomationChange {
  readonly rule?: AutomationRule;
  readonly mode?: AutomationMode;
  readonly isOn?: boolean;
  readonly dueAt?: number | null;
  readonly zone?: string;
  readonly ownChatId?: string | null;
  readonly failures?: number;
  readonly note?: string | null;
}
