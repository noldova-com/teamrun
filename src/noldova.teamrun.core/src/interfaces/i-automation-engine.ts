/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  Chat, ChatCreateParams, ChatSessionResetParams, Message, MessageIdParams, MessageSendResult, SenderAutomation
} from "@noldova/teamrun.protocol";

import type { AutomationMode } from "../models/automation-mode.js";
import type { AutomationSend } from "../models/automation-send.js";
import type { AutomationUsage } from "../models/automation-usage.js";

export interface IAutomationEngine {
  readonly areAgentsStopped: boolean;
  createChatAsync(params: ChatCreateParams): Promise<Chat>;
  resetSessionAsync(params: ChatSessionResetParams): Promise<Message>;
  cancelAsync(params: MessageIdParams): Promise<Message>;
  isChatBusyAsync(chatId: string): Promise<boolean>;
  sendAutomationAsync(send: AutomationSend, stopped: AbortSignal): Promise<MessageSendResult>;
  listAutomationRepliesAsync(automationId: string | null): Promise<readonly Message[]>;
  automationModeAsync(teammateId: string, chatId: string | null, mode: string | null): Promise<AutomationMode>;
  automationUsageAsync(teammateId: string, chatId: string | null, automation: SenderAutomation): Promise<AutomationUsage | null>;
  startedByItselfAsync(senderToken: string): Promise<boolean>;
}
