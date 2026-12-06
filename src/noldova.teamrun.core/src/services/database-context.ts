/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.data.sql.sqlite";
import { ChangeOperation, DbContext, type DbContextOptions, DbContextOptionsBuilder } from "@noldova/context.data";
import { type SqlConnection, type SqlMigration, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ILog } from "../interfaces/i-log.js";
import { Resources } from "../resources.js";
import { ChatFolders } from "./conversations/chat-folders.js";
import { ChatScratchFolders } from "./conversations/chat-scratch-folders.js";
import { MigrationCatalog } from "./migrations/migration-catalog.js";
import { ProjectActivity } from "./projects/project-activity.js";

export class DatabaseContext extends DbContext<SqlConnection, SqlMigration> {
  public readonly projectActivity: ProjectActivity = new ProjectActivity();
  public readonly dataDirectory: string;
  public readonly chatFolders: ChatFolders;
  public readonly chatScratch: ChatScratchFolders;
  private readonly log: ILog | null;
  private readonly reclaimStop: AbortController = new AbortController();
  private reclaiming: Promise<void> = Promise.resolve();
  private isReclaimRunning: boolean = false;
  private isReclaimPending: boolean = false;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null) {
    super(options, MigrationCatalog.all);

    this.dataDirectory = dataDirectory;
    this.chatFolders = new ChatFolders(dataDirectory);
    this.chatScratch = new ChatScratchFolders(dataDirectory);
    this.log = log;
  }

  public static async openAsync(dataDirectory: string, log: ILog | null = null): Promise<DatabaseContext> {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    const context = new DatabaseContext(new DbContextOptionsBuilder().useSQLite(join(dataDirectory, Resources.databaseFileName)), dataDirectory, log);
    try {
      DatabaseContext.assertCompatible(await context.database.getAppliedMigrationsAsync());
      await context.database.migrateAsync();
      return context;
    }
    catch (error) {
      await context[Symbol.asyncDispose]();
      throw error;
    }
  }

  public static attach(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null = null): DatabaseContext {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    return new DatabaseContext(options, dataDirectory, log);
  }

  public async recordDeletionAsync(entity: string, entityId: string, transaction: SqlTransaction): Promise<void> {
    await this.database.changeFeed.removeAsync(entity, entityId, transaction);
    await this.database.changeFeed.appendAsync(entity, entityId, ChangeOperation.Delete, JSON.stringify({ [Resources.idColumn]: entityId }), transaction);
  }

  public reclaimSpace(): void {
    this.isReclaimPending = true;
    if (this.isReclaimRunning)
      return;
    this.isReclaimRunning = true;
    this.reclaiming = this.runReclaimsAsync();
  }

  public async whenReclaimedAsync(): Promise<void> {
    await this.reclaiming;
  }

  public override async [Symbol.asyncDispose](): Promise<void> {
    this.reclaimStop.abort();
    await this.reclaiming;
    await super[Symbol.asyncDispose]();
  }

  private async runReclaimsAsync(): Promise<void> {
    try {
      while (this.isReclaimPending && !this.reclaimStop.signal.aborted) {
        this.isReclaimPending = false;
        await this.reclaimAsync();
      }
    }
    finally {
      this.isReclaimRunning = false;
    }
  }

  private async reclaimAsync(): Promise<void> {
    const signal = this.reclaimStop.signal;
    try {
      for (let step = 0; step < Resources.mergeStepLimit && !signal.aborted && await this.mergeStepAsync(); step++)
        await new Promise<void>(resolve => setImmediate(resolve));
      if (!signal.aborted)
        await this.database.connection.reclaimSpaceAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatSpaceNotReclaimed(Resources.formatFailureReason(error)));
    }
  }

  private async mergeStepAsync(): Promise<boolean> {
    const before = await this.readTotalChangesAsync();
    await this.database.connection.executeAsync(new SqlQuery(Resources.mergeMessageTextStep));
    return await this.readTotalChangesAsync() - before > 1;
  }

  private async readTotalChangesAsync(): Promise<number> {
    const [row] = await this.database.connection.queryAsync(new SqlQuery(Resources.selectTotalChanges));
    return Object.isUndefined(row) ? 0 : row.readInteger(Resources.countColumn);
  }

  private static assertCompatible(applied: readonly string[]): void {
    const known = MigrationCatalog.all;
    if (applied.some((id, index) => known[index]?.id !== id))
      throw new ServiceException(ErrorCode.VersionMismatch, Resources.databaseVersionUnsupported, []);
  }
}
