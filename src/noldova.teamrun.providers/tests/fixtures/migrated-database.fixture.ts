/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import "@noldova/context.data.sql.sqlite";
import { DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { DatabaseContext, Resources } from "@noldova/teamrun.core";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class MigratedDatabase {
  private static readonly SYNCHRONOUS_PRAGMA: string = "PRAGMA synchronous = OFF";

  private static empty: Promise<Buffer> | null = null;

  public static async openAsync(directory: string): Promise<DatabaseContext> {
    writeFileSync(join(directory, Resources.databaseFileName), await (MigratedDatabase.empty ??= MigratedDatabase.createEmptyAsync()));
    return MigratedDatabase.migrateAsync(directory);
  }

  private static async createEmptyAsync(): Promise<Buffer> {
    using directory = new TemporaryDirectory();
    await (await MigratedDatabase.migrateAsync(directory.path))[Symbol.asyncDispose]();
    return readFileSync(join(directory.path, Resources.databaseFileName));
  }

  private static async migrateAsync(directory: string): Promise<DatabaseContext> {
    const context = DatabaseContext.attach(new DbContextOptionsBuilder().useSQLite(join(directory, Resources.databaseFileName)), directory);
    await context.database.connection.executeAsync(new SqlQuery(MigratedDatabase.SYNCHRONOUS_PRAGMA));
    await context.database.migrateAsync();
    return context;
  }
}
