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
import { VacuumRoom } from "../models/vacuum-room.js";
import { Resources } from "../resources.js";
import { ChatFolders } from "./chats/chat-folders.js";
import { ChatScratchFolders } from "./chats/chat-scratch-folders.js";
import { InstructionEditStore } from "./instructions/instruction-edit-store.js";
import { MigrationCatalog } from "./migrations/migration-catalog.js";
import { ProjectActivity } from "./projects/project-activity.js";

export class DatabaseContext extends DbContext<SqlConnection, SqlMigration> {
  public readonly projectActivity: ProjectActivity = new ProjectActivity();
  public readonly dataDirectory: string;
  public readonly chatFolders: ChatFolders;
  public readonly chatScratch: ChatScratchFolders;
  public readonly instructionEdits: InstructionEditStore;
  private readonly log: ILog | null;
  private readonly owedFile: string;
  private readonly reclaimStop: AbortController = new AbortController();
  private reclaiming: Promise<void> = Promise.resolve();
  private isReclaimRunning: boolean = false;
  private isReclaimPending: boolean = false;
  private isVacuumed: boolean = false;
  private isMessageTextRemade: boolean = false;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null) {
    super(options, MigrationCatalog.all);

    this.dataDirectory = dataDirectory;
    this.chatFolders = new ChatFolders(dataDirectory);
    this.chatScratch = new ChatScratchFolders(dataDirectory);
    this.instructionEdits = new InstructionEditStore(this);
    this.log = log;
    this.owedFile = join(dataDirectory, Resources.reclaimOwedFileName);
  }

  public static async openAsync(dataDirectory: string, log: ILog | null = null): Promise<DatabaseContext> {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    const context = new DatabaseContext(new DbContextOptionsBuilder().useSQLite(join(dataDirectory, Resources.databaseFileName)), dataDirectory, log);
    try {
      DatabaseContext.assertCompatible(await context.database.getAppliedMigrationsAsync());
      await context.database.migrateAsync();
      await context.resumeSearchIndexAsync();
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

  public async oweReclaimAsync(transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.oweReclaims));
  }

  public async remakeOwedSearchIndexAsync(): Promise<void> {
    const index = (await this.readOwedAsync()).get(Resources.indexWork);
    if (!Object.isUndefined(index))
      await this.remakeMessageTextAsync(index);
  }

  public async resumeSearchIndexAsync(): Promise<void> {
    const index = (await this.readOwedAsync()).get(Resources.indexWork);
    if (Object.isUndefined(index))
      return;
    try {
      await this.remakeMessageTextAsync(index);
    }
    catch (error) {
      this.log?.write(Resources.formatSearchIndexStillOwed(Resources.formatDatabaseFailure(error)));
    }
  }

  public async isSearchIndexOwedAsync(transaction: SqlTransaction): Promise<boolean> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).some(t => t.readString(Resources.workColumn) === Resources.indexWork);
  }

  public reclaimSpace(): void {
    this.isReclaimPending = true;
    if (this.isReclaimRunning)
      return;
    this.isReclaimRunning = true;
    this.reclaiming = this.runReclaimsAsync();
  }

  public reclaimOwedSpace(): void {
    this.reclaimSpace();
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
      const owed = await this.oweAsync();
      if (owed.size === 0)
        return;
      await DatabaseContext.yieldAsync();
      await this.remakeOwedSearchIndexAsync();
      const isMerged = await this.mergeOwedAsync(owed.get(Resources.mergeWork), signal);
      const vacuum = owed.get(Resources.vacuumWork);
      if (!Object.isUndefined(vacuum) && await this.vacuumAsync(signal) && await this.checkpointAsync() && isMerged)
        await this.forgetAsync(Resources.vacuumWork, vacuum);
    }
    catch (error) {
      this.log?.write(Resources.formatSpaceNotReclaimed(Resources.formatDatabaseFailure(error)));
    }
  }

  private async oweAsync(): Promise<ReadonlyMap<string, number>> {
    if (existsSync(this.owedFile)) {
      await this.database.connection.executeAsync(new SqlQuery(Resources.oweReclaims));
      rmSync(this.owedFile, { force: true });
    }
    const owed = await this.readOwedAsync();
    if (!owed.has(Resources.mergeWork) || owed.has(Resources.vacuumWork))
      return owed;
    await this.database.connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.vacuumWork]));
    return await this.readOwedAsync();
  }

  private async readOwedAsync(): Promise<ReadonlyMap<string, number>> {
    const rows = await this.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims));
    return new Map(rows.map(t => [t.readString(Resources.workColumn), t.readInteger(Resources.generationColumn)]));
  }

  private async forgetAsync(work: string, generation: number): Promise<void> {
    await this.database.connection.executeAsync(new SqlQuery(Resources.forgetReclaim, [work, generation]));
  }

  private async mergeOwedAsync(generation: number | undefined, signal: AbortSignal): Promise<boolean> {
    if (Object.isUndefined(generation))
      return true;
    if (!await this.mergeAsync(signal))
      return false;
    await this.forgetAsync(Resources.mergeWork, generation);
    return true;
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
    if (signal.aborted || await DatabaseContext.readCountAsync(this.database.connection, Resources.selectAutoVacuum) !== Resources.incrementalAutoVacuum)
      return false;
    if (await this.vacuumWholeAsync(signal))
      return true;
    for (let pages = Resources.firstVacuumStepPages; !signal.aborted && await DatabaseContext.readCountAsync(this.database.connection, Resources.selectFreePages) > 0;) {
      const started = performance.now();
      await this.database.connection.queryAsync(new SqlQuery(Resources.formatVacuumStep(pages)));
      pages = DatabaseContext.nextStepPages(pages, performance.now() - started);
      await DatabaseContext.yieldAsync();
    }
    return !signal.aborted;
  }

  private async vacuumWholeAsync(signal: AbortSignal): Promise<boolean> {
    this.isVacuumed = false;
    this.isMessageTextRemade = false;
    try {
      const isDone = await this.database.connection.runInTransactionAsync(t => this.vacuumInTurnAsync(t, signal));
      if (this.isMessageTextRemade)
        this.log?.write(Resources.messageTextRemade);
      return isDone;
    }
    catch (error) {
      const reason = Resources.formatDatabaseFailure(error);
      this.log?.write(this.isVacuumed ? Resources.formatMessageTextNotRemade(reason) : Resources.formatVacuumFailed(reason));
      return this.isVacuumed;
    }
  }

  private async vacuumInTurnAsync(transaction: SqlTransaction, signal: AbortSignal): Promise<boolean> {
    const [file] = await transaction.queryAsync(new SqlQuery(Resources.selectVacuumInputs));
    if (Object.isUndefined(file))
      throw new DataException(Resources.formatCountUnread(Resources.selectVacuumInputs));
    const pages = file.readInteger(Resources.pagesColumn);
    const free = file.readInteger(Resources.freeColumn);
    if (signal.aborted || free * 2 <= pages)
      return false;
    const room = new VacuumRoom((pages - free) * file.readInteger(Resources.pageSizeColumn));
    if (!room.isWithinLimit)
      return false;
    const refusal = DatabaseContext.refusalOf(room, this.dataDirectory);
    if (!Object.isNull(refusal)) {
      this.log?.write(refusal);
      return false;
    }
    const gaps = file.readInteger(Resources.gapsColumn);
    const index = await DatabaseContext.readCountAsync(transaction, Resources.oweIndex);
    await transaction.executeAsync(new SqlQuery(Resources.commitStatement));
    try {
      await transaction.executeAsync(new SqlQuery(Resources.vacuumStatement));
    }
    catch (error) {
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.indexWork, index]));
      throw error;
    }
    finally {
      await transaction.executeAsync(new SqlQuery(Resources.beginStatement));
    }
    this.isVacuumed = true;
    if (await DatabaseContext.readCountAsync(transaction, Resources.selectMessageRowidGaps) === gaps)
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.indexWork, index]));
    else {
      await this.remakeMessageTextInTurnAsync(transaction, index);
      this.isMessageTextRemade = true;
    }
    return true;
  }

  private async remakeMessageTextAsync(generation: number): Promise<void> {
    await this.database.connection.runInTransactionAsync(t => this.remakeMessageTextInTurnAsync(t, generation));
    this.log?.write(Resources.messageTextRemade);
  }

  private async remakeMessageTextInTurnAsync(transaction: SqlTransaction, generation: number): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.clearMessageText));
    await transaction.executeAsync(new SqlQuery(Resources.indexMessageText));
    await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.indexWork, generation]));
  }

  private async checkpointAsync(): Promise<boolean> {
    await this.database.connection.queryAsync(new SqlQuery(Resources.limitJournalSize));
    if (Object.isNull(await this.checkpointPassivelyAsync()))
      return false;
    await this.restartLogAsync();
    const restarted = await this.checkpointPassivelyAsync();
    if (Object.isNull(restarted))
      return false;
    await this.restartLogAsync();
    return await this.checkpointPassivelyAsync() === restarted;
  }

  private async restartLogAsync(): Promise<void> {
    await this.database.connection.executeAsync(new SqlQuery(Resources.restartLog, [Resources.vacuumWork]));
  }

  private async checkpointPassivelyAsync(): Promise<number | null> {
    const [checkpoint] = await this.database.connection.queryAsync(new SqlQuery(Resources.passiveCheckpoint));
    if (Object.isUndefined(checkpoint))
      return null;
    const log = checkpoint.readInteger(Resources.checkpointLogColumn);
    return checkpoint.readInteger(Resources.checkpointBusyColumn) === 0 && log >= 0 && log === checkpoint.readInteger(Resources.checkpointedColumn) ? log : null;
  }

  private async mergeStepAsync(): Promise<boolean> {
    const before = await DatabaseContext.readCountAsync(this.database.connection, Resources.selectTotalChanges);
    await this.database.connection.executeAsync(new SqlQuery(Resources.mergeMessageTextStep));
    return await DatabaseContext.readCountAsync(this.database.connection, Resources.selectTotalChanges) - before > 1;
  }

  private static async readCountAsync(source: SqlConnection | SqlTransaction, statement: string): Promise<number> {
    const [row] = await source.queryAsync(new SqlQuery(statement));
    if (Object.isUndefined(row))
      throw new DataException(Resources.formatCountUnread(statement));
    return row.readInteger(Resources.countColumn);
  }

  private static refusalOf(room: VacuumRoom, dataDirectory: string): string | null {
    try {
      return room.refusalOf(DatabaseContext.measureFreeBytes(dataDirectory), DatabaseContext.measureFreeBytes(tmpdir()));
    }
    catch (error) {
      return Resources.formatVacuumSpaceUnread(Resources.formatDatabaseFailure(error));
    }
  }

  private static measureFreeBytes(folder: string): number {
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
