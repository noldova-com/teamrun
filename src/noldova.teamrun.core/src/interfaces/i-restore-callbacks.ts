/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { MessageSender } from "@noldova/teamrun.protocol";

import type { ChatWake } from "../models/chat-wake.js";
import type { LostWake } from "../models/lost-wake.js";

export interface IRestoreCallbacks {
  lostOfAsync(wake: ChatWake, transaction: SqlTransaction): Promise<LostWake>;
  wakeSenderOfAsync(wake: ChatWake, transaction: SqlTransaction): Promise<MessageSender>;
}
