/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import type { SqlQuery } from "@noldova/context.data.sql";

import type { IBackgroundReader } from "../interfaces/i-background.reader.js";
import type { DatabaseContext } from "./database-context.js";

export class ConnectionReader implements IBackgroundReader {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async readAsync(query: SqlQuery, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    signal?.throwIfAborted();
    return this.context.database.connection.queryAsync(query);
  }
}
