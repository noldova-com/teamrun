/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SQLInputValue, SQLOutputValue, StatementResultingChanges } from "node:sqlite";

import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { DataDirectory, type IModuleDatabase, ModuleDatabase } from "@noldova/desktop.runtime";
import { DatabaseContext } from "@noldova/teamrun.core";
import { HostedMigrations, ModuleDatabaseProvider } from "@noldova/teamrun.runtime";

import { HeldDiskSaves } from "./held-disk-saves.fixture.js";
import { RecordingOutput } from "./recording-output.fixture.js";

export class PowerCutDatabase implements IModuleDatabase, Disposable {
  private static readonly MODULE_ID: string = "teamrun";
  private static readonly LOG: string = "-wal";

  private readonly folder: string;
  private readonly file: string;
  private readonly database: ModuleDatabase;
  private flushedBytes: number = 0;

  public readonly backgroundSaves: HeldDiskSaves = new HeldDiskSaves(() => {
    this.flushedBytes = statSync(`${this.file}${PowerCutDatabase.LOG}`).size;
  });

  private constructor(folder: string, file: string, database: ModuleDatabase) {
    this.folder = folder;
    this.file = file;
    this.database = database;
  }

  public static async openAsync(folder: string): Promise<PowerCutDatabase> {
    const directory = new DataDirectory(join(folder, "running"));
    const database = await ModuleDatabase.openAsync(directory, PowerCutDatabase.MODULE_ID, HostedMigrations.all, new Date(), new RecordingOutput());
    database.readAll("PRAGMA wal_checkpoint(TRUNCATE)");
    database.readAll("PRAGMA wal_autocheckpoint = 0");
    return new PowerCutDatabase(folder, directory.locateModuleDatabase(PowerCutDatabase.MODULE_ID), database);
  }

  public read(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue> | undefined {
    return this.database.read(statement, ...values);
  }

  public readAll(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue>[] {
    return this.database.readAll(statement, ...values);
  }

  public run(statement: string, ...values: SQLInputValue[]): StatementResultingChanges {
    return this.database.run(statement, ...values);
  }

  public transaction<T>(action: () => T & ([T] extends [PromiseLike<unknown>] ? never : unknown)): T {
    return this.database.transaction(action);
  }

  public reclaimSpaceAsync(): Promise<void> {
    return this.database.reclaimSpaceAsync();
  }

  public async readAfterCutAsync<T>(read: (context: DatabaseContext) => Promise<T>): Promise<T> {
    const directory = new DataDirectory(join(this.folder, "after the cut"));
    const file = directory.locateModuleDatabase(PowerCutDatabase.MODULE_ID);
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(this.file, file);
    writeFileSync(`${file}${PowerCutDatabase.LOG}`, readFileSync(`${this.file}${PowerCutDatabase.LOG}`).subarray(0, this.flushedBytes));
    using database = await ModuleDatabase.openAsync(directory, PowerCutDatabase.MODULE_ID, HostedMigrations.all, new Date(), new RecordingOutput());
    const folder = directory.locateModuleFolder(PowerCutDatabase.MODULE_ID);
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource(PowerCutDatabase.MODULE_ID, folder)), folder);
    return await read(context);
  }

  public [Symbol.dispose](): void {
    this.database.close();
  }
}
