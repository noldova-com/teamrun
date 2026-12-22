/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Chat, UrgentDelivery } from "@noldova/teamrun.protocol";

import type { ReplyWork } from "../models/reply-work.js";
import type { WorkFolder } from "../models/work-folder.js";

export interface ISendPlannerCallbacks {
  closeRun(item: ReplyWork): void;
  executeRepliesAsync(work: ReplyWork[], folder: WorkFolder): Promise<void>;
  failPendingRepliesAsync(work: readonly ReplyWork[], error: unknown): Promise<void>;
  requireUnmovedAsync(chat: Chat, transaction: SqlTransaction): Promise<void>;
  sendQueuedAsync(chatId: string): Promise<void>;
  settleWakesAsync(chatId: string, work: readonly ReplyWork[]): Promise<void>;
  deliverUrgentAsync(pending: readonly ReplyWork[]): Promise<UrgentDelivery | null>;
}
