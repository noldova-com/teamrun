/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";

export interface ISendUndo {
  takeBackAsync(transaction: SqlTransaction): Promise<void>;
  finishAsync(): Promise<void>;
  end(): void;
}
