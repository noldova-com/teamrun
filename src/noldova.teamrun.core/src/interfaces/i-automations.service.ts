/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  AutomationAgreeParams, AutomationHoldParams, AutomationIdParams, AutomationRule, AutomationSaveParams, AutomationsPayload,
  AutomationSwitchParams
} from "@noldova/teamrun.protocol";

import type { AutomationMode } from "../models/automation-mode.js";

export interface IAutomationsService {
  listAsync(): Promise<AutomationsPayload>;
  saveAsync(params: AutomationSaveParams): Promise<AutomationsPayload>;
  addAsync(rule: AutomationRule, shown: AutomationMode): Promise<AutomationsPayload>;
  removeAsync(params: AutomationIdParams): Promise<AutomationsPayload>;
  switchAsync(params: AutomationSwitchParams): Promise<AutomationsPayload>;
  runNowAsync(params: AutomationIdParams): Promise<AutomationsPayload>;
  stopAsync(params: AutomationIdParams): Promise<AutomationsPayload>;
  agreeAsync(params: AutomationAgreeParams): Promise<AutomationsPayload>;
  holdAsync(params: AutomationHoldParams): Promise<AutomationsPayload>;
}
