/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReplyWork } from "../models/reply-work.js";

export interface IReplyTurnsCallbacks {
  releaseAdopted(item: ReplyWork): void;
  waitAgainAsync(item: ReplyWork, work: ReplyWork[]): Promise<void>;
}
