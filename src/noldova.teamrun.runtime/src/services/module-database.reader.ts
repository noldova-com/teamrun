/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDatabase } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import type { SqlQuery } from "@noldova/context.data.sql";
import type { IBackgroundReader } from "@noldova/teamrun.core";

import { ModuleDatabaseSession } from "./module-database-session.js";

export class ModuleDatabaseReader implements IBackgroundReader {
  private readonly database: IModuleDatabase;
  private readonly without: IBackgroundReader;

  public constructor(database: IModuleDatabase, without: IBackgroundReader) {
    this.database = database;
    this.without = without;
  }

  public async readAsync(query: SqlQuery, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    if (Object.isUndefined(this.database.readAllAsync))
      return this.without.readAsync(query, signal);
    return (await this.database.readAllAsync(query.text, query.parameters, signal)).map(t => ModuleDatabaseSession.toRecord(t));
  }
}
