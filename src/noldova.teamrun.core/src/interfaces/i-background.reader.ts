/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import type { SqlQuery } from "@noldova/context.data.sql";

export interface IBackgroundReader {
  readAsync(query: SqlQuery, signal?: AbortSignal): Promise<readonly DataRecord[]>;
}
