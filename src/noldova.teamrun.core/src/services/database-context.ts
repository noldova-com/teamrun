/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, rmSync, statfsSync } from "node:fs";
import { tmpdir } from "node:os";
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
  private readonly measureFreeBytes: (folder: string) => number;
  private readonly reclaimStop: AbortController = new AbortController();
  private reclaiming: Promise<void> = Promise.resolve();
  private isReclaimRunning: boolean = false;
  private isReclaimPending: boolean = false;
  private isMergeAsked: boolean = false;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null,
    measureFreeBytes: (folder: string) => number) {
    super(options, MigrationCatalog.all);

    this.dataDirectory = dataDirectory;
    this.chatFolders = new ChatFolders(dataDirectory);
    this.chatScratch = new ChatScratchFolders(dataDirectory);
    this.log = log;
    this.owedFile = join(dataDirectory, Resources.reclaimOwedFileName);
    this.measureFreeBytes = measureFreeBytes;
  }

  public static async openAsync(dataDirectory: string, log: ILog | null = null,
    measureFreeBytes: (folder: string) => number = DatabaseContext.measureDiskFreeBytes): Promise<DatabaseContext> {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    const context = new DatabaseContext(new DbContextOptionsBuilder().useSQLite(join(dataDirectory, Resources.databaseFileName)), dataDirectory, log,
      measureFreeBytes);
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

  public static attach(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null = null,
    measureFreeBytes: (folder: string) => number = DatabaseContext.measureDiskFreeBytes): DatabaseContext {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    return new DatabaseContext(options, dataDirectory, log, measureFreeBytes);
  }

  public async recordDeletionAsync(entity: string, entityId: string, transaction: SqlTransaction): Promise<void> {
    await this.database.changeFeed.removeAsync(entity, entityId, transaction);
    await this.database.changeFeed.appendAsync(entity, entityId, ChangeOperation.Delete, JSON.stringify({ [Resources.idColumn]: entityId }), transaction);
  }

  public reclaimSpace(): void {
    this.requestReclaim(true);
  }

  public reclaimOwedSpace(): void {
    this.requestReclaim(false);
  }

  public async whenReclaimedAsync(): Promise<void> {
    await this.reclaiming;
  }

  public override async [Symbol.asyncDispose](): Promise<void> {
    this.reclaimStop.abort();
    await this.reclaiming;
    await super[Symbol.asyncDispose]();
  }

  private requestReclaim(isMergeAsked: boolean): void {
    this.isMergeAsked ||= isMergeAsked;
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
    const isMarked = existsSync(this.owedFile);
    const isMergeAsked = this.isMergeAsked || isMarked;
    this.isMergeAsked = false;
    try {
      const owed = await this.oweAsync(isMergeAsked);
      if (isMarked)
        rmSync(this.owedFile, { force: true });
      if (owed.length === 0)
        return;
      await DatabaseContext.yieldAsync();
      if (owed.includes(Resources.mergeWork) && await this.mergeAsync(signal))
        await this.forgetAsync(Resources.mergeWork);
      if (owed.includes(Resources.vacuumWork) && await this.vacuumAsync(signal))
        await this.checkpointAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatSpaceNotReclaimed(Resources.formatFailureReason(error)));
    }
  }

  private async oweAsync(isMergeAsked: boolean): Promise<readonly string[]> {
    const asked = isMergeAsked ? [Resources.mergeWork, Resources.vacuumWork] : [];
    for (const work of asked)
      await this.oweWorkAsync(work);
    const recorded = await this.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims));
    return [...asked, ...recorded.map(t => t.readString(Resources.workColumn))];
  }

  private async oweWorkAsync(work: string): Promise<void> {
    await this.database.connection.executeAsync(new SqlQuery(Resources.oweReclaim, [work]));
  }

  private async forgetAsync(work: string): Promise<void> {
    await this.database.connection.executeAsync(new SqlQuery(Resources.forgetReclaim, [work]));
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
    if (await this.readCountAsync(Resources.selectAutoVacuum) !== Resources.incrementalAutoVacuum)
      return false;
    if (await this.vacuumWholeAsync())
      return !signal.aborted;
    for (let pages = Resources.firstVacuumStepPages; !signal.aborted && await this.readCountAsync(Resources.selectFreePages) > 0;) {
      const started = performance.now();
      await this.database.connection.queryAsync(new SqlQuery(Resources.formatVacuumStep(pages)));
      pages = DatabaseContext.nextStepPages(pages, performance.now() - started);
      await DatabaseContext.yieldAsync();
    }
    return !signal.aborted;
  }

  private async vacuumWholeAsync(): Promise<boolean> {
    const free = await this.readCountAsync(Resources.selectFreePages);
    const pages = await this.readCountAsync(Resources.selectPageCount);
    if (free * 2 <= pages)
      return false;
    const needed = Math.ceil((pages - free) * await this.readCountAsync(Resources.selectPageSize) * Resources.vacuumSpaceMargin);
    const available = Math.min(this.measureFreeBytes(this.dataDirectory) / 2, this.measureFreeBytes(tmpdir()));
    if (available < needed) {
      this.log?.write(Resources.formatVacuumSkipped(needed, available));
      return false;
    }
    try {
      await this.database.connection.executeAsync(new SqlQuery(Resources.vacuumStatement));
      return true;
    }
    catch (error) {
      this.log?.write(Resources.formatVacuumFailed(Resources.formatFailureReason(error)));
      return false;
    }
  }

  private async checkpointAsync(): Promise<void> {
    await this.database.connection.queryAsync(new SqlQuery(Resources.limitJournalSize));
    if (!await this.checkpointPassivelyAsync())
      return;
    await this.forgetAsync(Resources.vacuumWork);
    if (!await this.checkpointPassivelyAsync())
      await this.oweWorkAsync(Resources.vacuumWork);
  }

  private async checkpointPassivelyAsync(): Promise<boolean> {
    const [checkpoint] = await this.database.connection.queryAsync(new SqlQuery(Resources.passiveCheckpoint));
    return !Object.isUndefined(checkpoint) && checkpoint.readInteger(Resources.checkpointLogColumn) === checkpoint.readInteger(Resources.checkpointedColumn);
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

  private static measureDiskFreeBytes(folder: string): number {
    const space = statfsSync(folder);
    return space.bavail * space.bsize;
  }

  private static nextStepPages(pages: number, milliseconds: number): number {
    return Math.max(1, Math.min(pages * 2, Resources.vacuumStepPages, Math.floor(pages * Resources.vacuumStepMilliseconds / Math.max(milliseconds, 1))));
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
