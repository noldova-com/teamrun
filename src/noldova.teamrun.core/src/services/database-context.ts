/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.data.sql.sqlite";
import { ChangeOperation, DataException, DbContext, type DbContextOptions, DbContextOptionsBuilder } from "@noldova/context.data";
import { type SqlConnection, type SqlMigration, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ILog } from "../interfaces/i-log.js";
import { Resources } from "../resources.js";
import { ChatFolders } from "./chats/chat-folders.js";
import { ChatScratchFolders } from "./chats/chat-scratch-folders.js";
import { MigrationCatalog } from "./migrations/migration-catalog.js";
import { ProjectActivity } from "./projects/project-activity.js";

export class DatabaseContext extends DbContext<SqlConnection, SqlMigration> {
  public readonly projectActivity: ProjectActivity = new ProjectActivity();
  public readonly dataDirectory: string;
  public readonly chatFolders: ChatFolders;
  public readonly chatScratch: ChatScratchFolders;
  private readonly log: ILog | null;
  private readonly owedFile: string;
  private readonly reclaimStop: AbortController = new AbortController();
  private reclaiming: Promise<void> = Promise.resolve();
  private isReclaimRunning: boolean = false;
  private isReclaimPending: boolean = false;
  private isFreeCheck: boolean = false;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null) {
    super(options, MigrationCatalog.all);

    this.dataDirectory = dataDirectory;
    this.chatFolders = new ChatFolders(dataDirectory);
    this.chatScratch = new ChatScratchFolders(dataDirectory);
    this.log = log;
    this.owedFile = join(dataDirectory, Resources.reclaimOwedFileName);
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
    this.requestReclaim(false);
  }

  public reclaimOwedSpace(): void {
    this.requestReclaim(!existsSync(this.owedFile));
  }

  public async whenReclaimedAsync(): Promise<void> {
    await this.reclaiming;
  }

  public override async [Symbol.asyncDispose](): Promise<void> {
    this.reclaimStop.abort();
    await this.reclaiming;
    await super[Symbol.asyncDispose]();
  }

  private requestReclaim(isFreeCheck: boolean): void {
    this.isFreeCheck = isFreeCheck && (!this.isReclaimPending || this.isFreeCheck);
    this.isReclaimPending = true;
    if (this.isReclaimRunning)
      return;
    this.isReclaimRunning = true;
    this.reclaiming = this.runReclaimsAsync();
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
    const isFreeCheck = this.isFreeCheck;
    this.isFreeCheck = false;
    try {
      if (isFreeCheck && await this.readCountAsync(Resources.selectFreePages) < Resources.reclaimFreePages)
        return;
      writeFileSync(this.owedFile, "");
      await DatabaseContext.yieldAsync();
      const merged = isFreeCheck || await this.mergeAsync(signal);
      const vacuumed = await this.vacuumAsync(signal);
      if (!signal.aborted) {
        await this.database.connection.reclaimSpaceAsync();
        if (merged && vacuumed)
          rmSync(this.owedFile, { force: true });
      }
    }
    catch (error) {
      this.log?.write(Resources.formatSpaceNotReclaimed(Resources.formatFailureReason(error)));
    }
  }

  private async mergeAsync(signal: AbortSignal): Promise<boolean> {
    for (let step = 0; step < Resources.mergeStepLimit && !signal.aborted; step++) {
      if (!await this.mergeStepAsync())
        return true;
      await DatabaseContext.yieldAsync();
    }
    return false;
  }

  private async vacuumAsync(signal: AbortSignal): Promise<boolean> {
    for (let steps = Math.ceil(await this.readCountAsync(Resources.selectFreePages) / Resources.vacuumStepPages); steps > 0 && !signal.aborted; steps--) {
      await this.database.connection.queryAsync(new SqlQuery(Resources.vacuumStep));
      await DatabaseContext.yieldAsync();
    }
    return !signal.aborted;
  }

  private async mergeStepAsync(): Promise<boolean> {
    const before = await this.readCountAsync(Resources.selectTotalChanges);
    await this.database.connection.executeAsync(new SqlQuery(Resources.mergeMessageTextStep));
    return await this.readCountAsync(Resources.selectTotalChanges) - before > 1;
  }

  private async readCountAsync(statement: string): Promise<number> {
    const [row] = await this.database.connection.queryAsync(new SqlQuery(statement));
    if (Object.isUndefined(row))
      throw new DataException(Resources.formatCountUnread(statement));
    return row.readInteger(Resources.countColumn);
  }

  private static yieldAsync(): Promise<void> {
    return new Promise<void>(resolve => setImmediate(resolve));
  }

  private static assertCompatible(applied: readonly string[]): void {
    const known = MigrationCatalog.all;
    if (applied.some((id, index) => known[index]?.id !== id))
      throw new ServiceException(ErrorCode.VersionMismatch, Resources.databaseVersionUnsupported, []);
  }
}
