/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationRule } from "@noldova/teamrun.protocol";

import type { AutomationEvent } from "../models/automation-event.js";
import type { AutomationMode } from "../models/automation-mode.js";
import type { AutomationOrigin } from "../models/automation-origin.js";

export interface IAutomationChange {
  readonly rule?: AutomationRule;
  readonly mode?: AutomationMode;
  readonly isOn?: boolean;
  readonly dueAt?: number | null;
  readonly zone?: string;
  readonly ownChatId?: string | null;
  readonly failures?: number;
  readonly note?: string | null;
  readonly unread?: string | null;
  readonly cursor?: string | null;
  readonly origin?: AutomationOrigin | null;
  readonly events?: readonly AutomationEvent[];
  readonly starts?: readonly number[];
  readonly generation?: number;
}
