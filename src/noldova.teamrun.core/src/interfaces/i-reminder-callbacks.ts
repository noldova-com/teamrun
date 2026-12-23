/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestedSettings } from "@noldova/teamrun.protocol";

import type { SessionOpening } from "../enums/session-opening.js";
import type { ChatWake } from "../models/chat-wake.js";
import type { ReplyWork } from "../models/reply-work.js";
import type { SessionReminder } from "../models/session-reminder.js";
import type { WorkFolder } from "../models/work-folder.js";

export interface IReminderCallbacks {
  openSessionAsync(item: ReplyWork, folder: WorkFolder, requested: RequestedSettings, reminder: SessionReminder): Promise<SessionOpening>;
  showAsync(wake: ChatWake, text: string): Promise<void>;
  whenIdleAsync(chatId: string): Promise<void>;
}
