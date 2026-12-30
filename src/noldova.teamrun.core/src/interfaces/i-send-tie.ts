/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message } from "@noldova/teamrun.protocol";

export interface ISendTie {
  beforeAsync(transaction: SqlTransaction): Promise<void>;
  afterAsync(replies: readonly Message[], transaction: SqlTransaction): Promise<void>;
  saved(): void;
}
