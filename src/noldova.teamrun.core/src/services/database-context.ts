/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import "@noldova/context.data.sql.sqlite";
import { ChangeOperation, DataException, DbContext, type DbContextOptions, DbContextOptionsBuilder } from "@noldova/context.data";
import { type SqlConnection, type SqlMigration, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IClock } from "../interfaces/i-clock.js";
import type { ILog } from "../interfaces/i-log.js";
import type { IStoredContentSource } from "../interfaces/i-stored-content-source.js";
import type { ITimer } from "../interfaces/i-timer.js";
import { VacuumRoom } from "../models/vacuum-room.js";
import { Resources } from "../resources.js";
import { ChatFolders } from "./chats/chat-folders.js";
import { NotPutBackStore } from "./chats/not-put-back-store.js";
import { ChatScratchFolders } from "./chats/chat-scratch-folders.js";
import { ScratchActivity } from "./chats/scratch-activity.js";
import { DiskRoom } from "./disk-room.js";
import { InstructionEditStore } from "./instructions/instruction-edit-store.js";
import { MessageTable } from "./messages/message-table.js";
import { PersonFlagStore } from "./person-flags/person-flag-store.js";
import { MigrationCatalog } from "./migrations/migration-catalog.js";
import { NodeTimer } from "./node-timer.js";
import { BranchPushStore } from "./pushes/branch-push-store.js";
import { ProjectActivity } from "./projects/project-activity.js";
import { ProviderUpdateStore } from "./provider-kinds/provider-update-store.js";
import { OwedRemovalStore } from "./removals/owed-removal-store.js";
import { IssueStore } from "./issues/issue-store.js";
import { MessageChangeCut } from "./message-change-cut.js";
import { MessageCompaction } from "./message-compaction.js";
import { LightCopies } from "./messages/light-copies.js";
import { MessageShortening } from "./messages/message-shortening.js";
import { MissingValuesRepair } from "./messages/missing-values-repair.js";
import { StoredValues } from "./messages/stored-values.js";
import { SearchIndexRebuild } from "./search-index-rebuild.js";
import { SearchIndexStructure } from "./search-index-structure.js";
import { StepPace } from "./step-pace.js";
import { StepSize } from "./step-size.js";
import { UnflushedTransaction } from "./unflushed-transaction.js";
import { WorkResultStore } from "./works/work-result-store.js";
import { WorkStore } from "./works/work-store.js";

export class DatabaseContext extends DbContext<SqlConnection, SqlMigration> {
  public readonly projectActivity: ProjectActivity = new ProjectActivity();
  public readonly scratchActivity: ScratchActivity = new ScratchActivity();
  public readonly dataDirectory: string;
  public readonly chatFolders: ChatFolders;
  public readonly chatScratch: ChatScratchFolders;
  public readonly instructionEdits: InstructionEditStore;
  public readonly personFlags: PersonFlagStore;
  public readonly works: WorkStore;
  public readonly workResults: WorkResultStore;
  public readonly notPutBack: NotPutBackStore;
  public readonly branchPushes: BranchPushStore;
  public readonly issues: IssueStore;
  public readonly providerUpdates: ProviderUpdateStore;
  public readonly owedRemovals: OwedRemovalStore;
  public readonly messageTable: MessageTable;
  public readonly messageShortening: MessageShortening;
  private readonly log: ILog | null;
  private readonly owedFile: string;
  private readonly pace: StepPace;
  private readonly reclaimStop: AbortController = new AbortController();
  private reclaiming: Promise<void> = Promise.resolve();
  private isReclaimRunning: boolean = false;
  private isReclaimPending: boolean = false;
  private isVacuumed: boolean = false;
  private isRenumbered: boolean = false;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null, timer: ITimer, stored: StoredValues,
    clock?: IClock) {
    super(options, MigrationCatalog.all);

    this.dataDirectory = dataDirectory;
    this.chatFolders = new ChatFolders(dataDirectory);
    this.chatScratch = new ChatScratchFolders(dataDirectory);
    this.instructionEdits = new InstructionEditStore(this);
    this.personFlags = new PersonFlagStore(this);
    this.works = new WorkStore(this);
    this.workResults = new WorkResultStore(this);
    this.notPutBack = new NotPutBackStore(this);
    this.branchPushes = new BranchPushStore(this);
    this.issues = new IssueStore(this);
    this.providerUpdates = new ProviderUpdateStore(this);
    this.owedRemovals = new OwedRemovalStore(this);
    this.messageTable = new MessageTable(this, log, stored);
    this.log = log;
    this.owedFile = join(dataDirectory, Resources.reclaimOwedFileName);
    this.pace = new StepPace(timer, clock);
    const copies = new LightCopies(this.database.connection, this.messageTable);
    this.messageShortening = new MessageShortening(this.database.connection, stored, copies, new DiskRoom(dataDirectory), log, this.pace);
  }

  public static async openAsync(dataDirectory: string, log: ILog | null = null, timer: ITimer = new NodeTimer(),
    stored: StoredValues = new StoredValues(), clock?: IClock): Promise<DatabaseContext> {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    const context = new DatabaseContext(new DbContextOptionsBuilder().useSQLite(join(dataDirectory, Resources.databaseFileName)), dataDirectory, log, timer,
      stored, clock);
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
    timer: ITimer = new NodeTimer(), stored: StoredValues = new StoredValues()): DatabaseContext {
    ArgumentException.throwIfNullOrWhitespace(dataDirectory, Resources.dataDirectoryParameterName);

    return new DatabaseContext(options, dataDirectory, log, timer, stored);
  }

  public async recordDeletionAsync(entity: string, entityId: string, transaction: SqlTransaction): Promise<void> {
    await this.database.changeFeed.removeAsync(entity, entityId, transaction);
    await this.database.changeFeed.appendAsync(entity, entityId, ChangeOperation.Delete, JSON.stringify({ [Resources.idColumn]: entityId }), transaction);
  }

  public async oweReclaimAsync(transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.oweReclaims));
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
    this.messageShortening.fillCopies();
  }

  public bringBackValuesAsync(missing: string, source: IStoredContentSource, signal: AbortSignal): Promise<number> {
    return new MissingValuesRepair(this.messageTable, this.pace, this.log).runAsync(missing, source, signal);
  }

  public async whenReclaimedAsync(): Promise<void> {
    await this.reclaiming;
  }

  public override async [Symbol.asyncDispose](): Promise<void> {
    this.reclaimStop.abort();
    await this.messageShortening[Symbol.asyncDispose]();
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
      await StepPace.yieldAsync();
      const isIndexed = !owed.has(Resources.indexWork) || await this.remakeSearchIndexAsync(signal);
      const isMerged = isIndexed && await this.mergeOwedAsync(owed.has(Resources.mergeWork), signal);
      const cut = owed.has(Resources.changesWork) ? await this.cutMessageChangesAsync(signal) : owed;
      const compacted = cut.has(Resources.compactWork) ? await this.compactMessagesAsync(signal) : cut;
      const vacuum = compacted.get(Resources.vacuumWork);
      if (!Object.isUndefined(vacuum) && await this.vacuumAsync(signal, !compacted.has(Resources.compactWork)) && await this.checkpointAsync() && isMerged)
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

  private async remakeSearchIndexAsync(signal: AbortSignal): Promise<boolean> {
    try {
      const isDone = await new SearchIndexRebuild(this.database.connection, this.pace).runAsync(signal);
      if (isDone) {
        await this.database.connection.executeAsync(new SqlQuery(Resources.restartMerge));
        this.log?.write(Resources.messageTextRemade);
      }
      return isDone;
    }
    catch (error) {
      this.log?.write(Resources.formatMessageTextNotRemade(Resources.formatDatabaseFailure(error)));
      return false;
    }
  }

  private async cutMessageChangesAsync(signal: AbortSignal): Promise<ReadonlyMap<string, number>> {
    const cut = new MessageChangeCut(this.database.connection, this.pace);
    try {
      await cut.runAsync(signal);
    }
    catch (error) {
      this.log?.write(Resources.formatMessageChangesNotCut(Resources.formatDatabaseFailure(error)));
    }
    if (cut.keptCount > 0)
      this.log?.write(Resources.formatMessageChangesKept(cut.keptCount));
    return this.readOwedAsync();
  }

  private async compactMessagesAsync(signal: AbortSignal): Promise<ReadonlyMap<string, number>> {
    const compaction = new MessageCompaction(this.database.connection, this.messageTable.stored, new DiskRoom(this.dataDirectory), this.pace);
    try {
      await compaction.runAsync(signal);
    }
    catch (error) {
      this.log?.write(Resources.formatMessagesNotCompacted(Resources.formatDatabaseFailure(error)));
    }
    if (compaction.unreadableCount > 0)
      this.log?.write(Resources.formatMessagesKeptWhole(compaction.unreadableCount));
    return this.readOwedAsync();
  }

  private async mergeOwedAsync(isOwed: boolean, signal: AbortSignal): Promise<boolean> {
    if (!isOwed)
      return true;
    if (!await this.mergeAsync(signal))
      return false;
    if (await this.database.connection.runInTransactionAsync(t => DatabaseContext.finishMergeAsync(t)))
      this.isReclaimPending = true;
    return true;
  }

  private async mergeAsync(signal: AbortSignal): Promise<boolean> {
    for (let step = 0; step < Resources.mergeStepLimit && !signal.aborted; step++) {
      const started = this.pace.now();
      const isWorking = await this.database.connection.runInTransactionAsync(t => DatabaseContext.mergeStepAsync(t));
      await this.pace.restAsync(this.pace.now() - started, signal);
      if (!isWorking)
        return true;
    }
    return false;
  }

  private async vacuumAsync(signal: AbortSignal, isCompacted: boolean): Promise<boolean> {
    if (signal.aborted || await DatabaseContext.readCountAsync(this.database.connection, Resources.selectAutoVacuum) !== Resources.incrementalAutoVacuum)
      return false;
    if (isCompacted && await this.vacuumWholeAsync(signal))
      return true;
    const pages = new StepSize(Resources.firstVacuumStepPages, Resources.vacuumStepPages);
    while (!signal.aborted && await DatabaseContext.readCountAsync(this.database.connection, Resources.selectFreePages) > 0) {
      const started = this.pace.now();
      const step = new SqlQuery(Resources.formatVacuumStep(pages.value));
      await UnflushedTransaction.runAsync(this.database.connection, async transaction => {
        await transaction.queryAsync(step);
        await transaction.executeAsync(new SqlQuery(Resources.restartLog, [Resources.vacuumWork]));
      });
      const elapsed = this.pace.now() - started;
      pages.update(elapsed);
      await this.pace.restAsync(elapsed, signal);
    }
    return !signal.aborted;
  }

  private async vacuumWholeAsync(signal: AbortSignal): Promise<boolean> {
    this.isVacuumed = false;
    this.isRenumbered = false;
    try {
      const isDone = await this.database.connection.runInTransactionAsync(t => this.vacuumInTurnAsync(t, signal));
      if (this.isRenumbered) {
        this.log?.write(Resources.messagesRenumbered);
        this.isReclaimPending = true;
      }
      return isDone;
    }
    catch (error) {
      const reason = Resources.formatDatabaseFailure(error);
      this.log?.write(this.isVacuumed ? Resources.formatMessageTextNotRemade(reason) : Resources.formatVacuumFailed(reason));
      this.isReclaimPending ||= this.isVacuumed;
      return this.isVacuumed;
    }
  }

  private async vacuumInTurnAsync(transaction: SqlTransaction, signal: AbortSignal): Promise<boolean> {
    if (await SearchIndexRebuild.isOwedAsync(transaction))
      return false;
    const [file] = await transaction.queryAsync(new SqlQuery(Resources.selectVacuumInputs));
    if (Object.isUndefined(file))
      throw new DataException(Resources.formatCountUnread(Resources.selectVacuumInputs));
    const pages = file.readInteger(Resources.pagesColumn);
    const free = file.readInteger(Resources.freeColumn);
    if (signal.aborted || free * 2 <= pages || file.readInteger(Resources.openRepliesColumn) > 0)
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
    this.isRenumbered = await DatabaseContext.readCountAsync(transaction, Resources.selectMessageRowidGaps) !== gaps;
    if (!this.isRenumbered)
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.indexWork, index]));
    return true;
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

  private static async mergeStepAsync(transaction: SqlTransaction): Promise<boolean> {
    const isBegun = await DatabaseContext.readCountAsync(transaction, Resources.selectMergeBegun) > 0;
    if (!isBegun) {
      await transaction.executeAsync(new SqlQuery(Resources.allowMergeOfTwo));
      await transaction.executeAsync(new SqlQuery(Resources.recordMergeBegun));
    }
    await transaction.executeAsync(new SqlQuery(isBegun ? Resources.mergeMessageTextStep : Resources.beginMessageTextMerge));
    const [index] = await transaction.queryAsync(new SqlQuery(Resources.selectMessageTextStructure));
    if (Object.isUndefined(index))
      throw new DataException(Resources.formatCountUnread(Resources.selectMessageTextStructure));
    return SearchIndexStructure.isMerging(index.readString(Resources.structureColumn));
  }

  private static async finishMergeAsync(transaction: SqlTransaction): Promise<boolean> {
    await transaction.executeAsync(new SqlQuery(Resources.forgetMerge));
    await transaction.executeAsync(new SqlQuery(Resources.restartMerge));
    return await DatabaseContext.readCountAsync(transaction, Resources.countOwedMerges) > 0;
  }

  private static async readCountAsync(source: SqlConnection | SqlTransaction, statement: string): Promise<number> {
    const [row] = await source.queryAsync(new SqlQuery(statement));
    if (Object.isUndefined(row))
      throw new DataException(Resources.formatCountUnread(statement));
    return row.readInteger(Resources.countColumn);
  }

  private static refusalOf(room: VacuumRoom, dataDirectory: string): string | null {
    try {
      return room.refusalOf(DiskRoom.measureFreeBytes(dataDirectory), DiskRoom.measureFreeBytes(tmpdir()));
    }
    catch (error) {
      return Resources.formatVacuumSpaceUnread(Resources.formatDatabaseFailure(error));
    }
  }

  private static assertCompatible(applied: readonly string[]): void {
    const known = MigrationCatalog.all;
    if (applied.some((id, index) => known[index]?.id !== id))
      throw new ServiceException(ErrorCode.VersionMismatch, Resources.databaseVersionUnsupported, []);
  }
}
