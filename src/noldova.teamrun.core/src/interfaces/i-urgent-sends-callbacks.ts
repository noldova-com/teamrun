/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ReplyWork } from "../models/reply-work.js";
import type { ReplyRun } from "../services/engine/reply-run.js";

export interface IUrgentSendsCallbacks {
  raisesMode(item: ReplyWork, run: ReplyRun): boolean;
  noteStep(item: ReplyWork): void;
  personGoesFirstAsync(reply: Message, waits: boolean): Promise<boolean>;
  tellUnfinishedAsync(work: readonly ReplyWork[]): Promise<void>;
  showWaitingAsync(chatId: string): Promise<boolean>;
}
