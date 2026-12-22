/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestedSettings } from "@noldova/teamrun.protocol";

import type { ReplyWork } from "../models/reply-work.js";

export interface IUrgentSendsCallbacks {
  raisesMode(item: ReplyWork, requested: RequestedSettings): boolean;
  noteStep(item: ReplyWork): void;
  steeringEndsAsync(chatId: string): Promise<void>;
  tellUnfinishedAsync(work: readonly ReplyWork[]): Promise<void>;
}
