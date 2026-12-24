/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { DataSource, DbContextOptionsBuilder, type DbContextOptions } from "@noldova/context.data";
import type { SqlConnection, SqlMigration } from "@noldova/context.data.sql";
import { DatabaseContext, type IClock, type ILog, type ITimer, Resources, StoredValues } from "@noldova/teamrun.core";

import { RecordedRests } from "./recorded-rests.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";
import { UnflushedSQLiteProvider } from "./unflushed-sqlite-provider.fixture.js";

export class TestDatabase {
  public static readonly FILE_NAME: string = Resources.databaseFileName;
  public static readonly IN_MEMORY: string = ":memory:";

  private static empty: Promise<Buffer> | null = null;

  public static options(location: string): DbContextOptions<SqlConnection, SqlMigration> {
    return new DbContextOptionsBuilder().use(new UnflushedSQLiteProvider(), new DataSource("teamrun", location));
  }

  public static async openAsync(directory: string, log: ILog | null = null,
    location: string = join(directory, TestDatabase.FILE_NAME)): Promise<DatabaseContext> {
    if (location !== TestDatabase.IN_MEMORY)
      await TestDatabase.copyEmptyAsync(location);
    return TestDatabase.migrateAsync(directory, log, location);
  }

  public static async openFlushedAsync(directory: string, log: ILog | null = null, timer: ITimer = new RecordedRests(),
    clock?: IClock): Promise<DatabaseContext> {
    await TestDatabase.copyEmptyAsync(join(directory, TestDatabase.FILE_NAME));
    return DatabaseContext.openAsync(directory, log, timer, new StoredValues(), clock);
  }

  public static async migrateAsync(directory: string, log: ILog | null = null,
    location: string = join(directory, TestDatabase.FILE_NAME)): Promise<DatabaseContext> {
    const context = DatabaseContext.attach(TestDatabase.options(location), directory, log, new RecordedRests());
    try {
      await context.database.migrateAsync();

      return context;
    }
    catch (error) {
      await context[Symbol.asyncDispose]();
      throw error;
    }
  }

  private static async copyEmptyAsync(location: string): Promise<void> {
    if (!existsSync(location))
      writeFileSync(location, await (TestDatabase.empty ??= TestDatabase.createEmptyAsync()));
  }

  private static async createEmptyAsync(): Promise<Buffer> {
    using directory = new TemporaryDataDirectory();
    await (await TestDatabase.migrateAsync(directory.path))[Symbol.asyncDispose]();
    return readFileSync(join(directory.path, TestDatabase.FILE_NAME));
  }
}
