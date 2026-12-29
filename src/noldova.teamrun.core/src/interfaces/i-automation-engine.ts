/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, MessageSendResult } from "@noldova/teamrun.protocol";

import type { AutomationMode } from "../models/automation-mode.js";
import type { AutomationSend } from "../models/automation-send.js";

export interface IAutomationEngine {
  sendAutomationAsync(send: AutomationSend, stopped: AbortSignal): Promise<MessageSendResult>;
  listAutomationRepliesAsync(automationId: string | null): Promise<readonly Message[]>;
  automationModeAsync(teammateId: string, chatId: string | null, mode: string | null): Promise<AutomationMode>;
  startedByItselfAsync(senderToken: string): Promise<boolean>;
}
