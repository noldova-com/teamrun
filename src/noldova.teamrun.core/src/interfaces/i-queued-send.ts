/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";

export interface IQueuedSend {
  readonly waitingId: string;

  returnAsync(transaction: SqlTransaction): Promise<void>;
  endReturn(): void;
  endSend(replyIds: readonly string[]): void;
}
