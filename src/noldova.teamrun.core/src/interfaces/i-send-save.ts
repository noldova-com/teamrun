/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message } from "@noldova/teamrun.protocol";

export interface ISendSave<T> {
  readonly chatId: string;
  readonly releaseAsync: ((stored: T, transaction: SqlTransaction) => Promise<void>) | null;

  storeAsync(transaction: SqlTransaction): Promise<T>;
  requireAllowed(): void;
  repliesOf(stored: T): readonly Message[];
  discard(): void;
  takeBackAsync(stored: T, transaction: SqlTransaction): Promise<void>;
  finishTakeBackAsync(): Promise<void>;
  endTakeBack(): void;
}
