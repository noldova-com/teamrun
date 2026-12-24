/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { mock } from "node:test";

import { ChangeOperation, DataException, DbContext, DbContextOptionsBuilder } from "@noldova/context.data";
import { type SqlConnection, SqlChangeFeed, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteConnection } from "@noldova/context.data.sql.sqlite";
import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, CoalescedChangesMigration, DatabaseContext, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { LegacyDatabaseContext } from "../fixtures/legacy-database-context.fixture.js";
import { RecordedRests } from "../fixtures/recorded-rests.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";
import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../fixtures/test-database.fixture.js";
import { WorkingRests } from "../fixtures/working-rests.fixture.js";

@TestClass
export class DatabaseContextTests {
  private static readonly EARLIER: string = "2026-11-01T00:00:00.000Z";
  private static readonly KEPT: string = "{\"kept\":true}";
  private static readonly SYNCHRONOUS_FULL: number = 2;
  private static readonly SLOW_COMMIT: number = 1_000;
  private static readonly VACUUM_STEP: string = "PRAGMA incremental_vacuum(";
  private static readonly SELECT_LIVE_BYTES: string =
    "SELECT (page_count - freelist_count) * page_size AS count FROM pragma_page_count(), pragma_freelist_count(), pragma_page_size()";
  private static readonly TEMPORARY_VARIABLES: readonly string[] = ["TMPDIR", "TMP", "TEMP"];
  private static readonly SELECT_SCHEMA: string =
    "SELECT sql FROM sqlite_master AS t WHERE sql IS NOT NULL AND tbl_name NOT IN ('__migrations', '__changes', 'sqlite_sequence') "
    + "AND NOT EXISTS (SELECT 1 FROM sqlite_master AS v WHERE v.sql LIKE 'CREATE VIRTUAL TABLE %' AND substr(t.name, 1, length(v.name) + 1) = v.name || '_') "
    + "ORDER BY rowid";
  private static readonly EARLIER_STATEMENTS: readonly string[] = [
    "PRAGMA journal_mode = WAL",
    "CREATE TABLE IF NOT EXISTS __migrations (id TEXT PRIMARY KEY, appliedAt TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS __changes (sequence INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entityId TEXT NOT NULL, operation TEXT NOT NULL, payload TEXT NOT NULL, createdAt TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS IX___changes_entity_entityId ON __changes (entity, entityId)"
  ];

  private static async readSchemaAsync(directory: string): Promise<readonly string[]> {
    await using context = await DatabaseContext.openAsync(directory);
    return (await context.database.connection.queryAsync(new SqlQuery(DatabaseContextTests.SELECT_SCHEMA))).map(t => t.readString("sql").replaceAll("\"", ""));
  }

  private static async oweBothAsync(context: DatabaseContext): Promise<void> {
    await context.database.connection.runInTransactionAsync(t => context.oweReclaimAsync(t));
  }

  private static async owedAsync(connection: SqlConnection): Promise<string> {
    return (await connection.queryAsync(new SqlQuery(`${Resources.selectOwedReclaims} ORDER BY work`))).map(t => t.readString(Resources.workColumn)).join(",");
  }

  private static async indexAsync(connection: SqlConnection, first: number, count: number): Promise<void> {
    await connection.executeAsync(new SqlQuery(`WITH RECURSIVE n(i) AS (SELECT ${first} UNION ALL SELECT i + 1 FROM n WHERE i < ${first + count - 1}) `
      + "INSERT INTO messageText (rowid, text) SELECT i, 'entry word' || i || ' and other' || (i * 7) || ' then more' || (i * 13) FROM n"));
  }

  private static async countIndexedAsync(connection: SqlConnection): Promise<number> {
    return (await connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageText")))[0]?.readInteger("count") ?? -1;
  }

  private static async countFreeAsync(connection: SqlConnection): Promise<number> {
    return (await connection.queryAsync(new SqlQuery(Resources.selectFreePages)))[0]?.readInteger(Resources.countColumn) ?? -1;
  }

  private static async reclaimMostlyFreeAsync(directory: string, log: RecordingLog, failsVacuum: boolean): Promise<string> {
    await using context = await TestDatabase.openFlushedAsync(directory, log);
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    let vacuums = 0;
    {
      using trap = new StatementTrap(connection, t => {
        if (failsVacuum && t.text === Resources.vacuumStatement)
          throw new DataException("The disk is full.");
        return t;
      });
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      vacuums = trap.count(Resources.vacuumStatement);
    }
    return `${vacuums} ${await DatabaseContextTests.countFreeAsync(connection)} ${await DatabaseContextTests.owedAsync(connection)}`;
  }

  private static renumber(statement: SqlQuery): SqlQuery {
    return statement.text === Resources.selectMessageRowidGaps ? new SqlQuery("SELECT -1 AS count") : statement;
  }

  private static async keepPagesAsync(connection: SqlConnection, pages: number): Promise<void> {
    await connection.executeAsync(new SqlQuery("CREATE TABLE kept (text TEXT)"));
    await connection.executeAsync(new SqlQuery("INSERT INTO kept (text) VALUES (?)", ["k".repeat(pages * 4096)]));
  }

  private static async freePagesAsync(connection: SqlConnection, pages: number): Promise<void> {
    await connection.executeAsync(new SqlQuery("CREATE TABLE filler (text TEXT)"));
    await connection.executeAsync(new SqlQuery("INSERT INTO filler (text) VALUES (?)", ["x".repeat(pages * 4096)]));
    await connection.executeAsync(new SqlQuery("DROP TABLE filler"));
  }

  private static writeEarlierDatabase(directory: string, schema: readonly string[]): void {
    const database = new DatabaseSync(join(directory, Resources.databaseFileName));
    try {
      for (const statement of [...DatabaseContextTests.EARLIER_STATEMENTS, ...schema])
        database.exec(statement);
      for (const migration of MigrationCatalog.all)
        database.prepare("INSERT INTO __migrations (id, appliedAt) VALUES (?, ?)").run(migration.id, DatabaseContextTests.EARLIER);
      database.prepare("INSERT INTO preferences (name, json, updatedAt) VALUES (?, ?, ?)").run("kept", DatabaseContextTests.KEPT, DatabaseContextTests.EARLIER);
      database.prepare("INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES (?, ?, ?, ?, ?)")
        .run(ChangeEntity.Preference, "kept", ChangeOperation.Update, DatabaseContextTests.KEPT, DatabaseContextTests.EARLIER);
    }
    finally {
      database.close();
    }
  }

  @TestMethod
  public async opensADatabaseTheEarlierDataPackagesWroteWithoutReapplyingItsMigrations(): Promise<void> {
    using schemaDirectory = new TemporaryDataDirectory();
    using directory = new TemporaryDataDirectory();
    const schema = await DatabaseContextTests.readSchemaAsync(schemaDirectory.path);
    Assert.isTrue(schema.length > 0);
    Assert.isFalse(schema.some(t => t.includes("\"")));
    DatabaseContextTests.writeEarlierDatabase(directory.path, schema);

    await using context = await DatabaseContext.openAsync(directory.path);
    const changes = await context.database.changeFeed.readAfterAsync(0);
    const json = (await context.database.connection.queryAsync(new SqlQuery(Resources.selectPreference, ["kept"])))[0]?.readString(Resources.jsonColumn);
    const recorded = (await context.database.connection.queryAsync(new SqlQuery("SELECT COUNT(*) AS count FROM __migrations WHERE appliedAt = ?", [DatabaseContextTests.EARLIER])))[0]?.readInteger("count");

    Assert.areEqual(MigrationCatalog.all.map(t => t.id).join(","), (await context.database.getAppliedMigrationsAsync()).join(","));
    Assert.areEqual(0, (await context.database.getPendingMigrationsAsync()).length);
    Assert.areEqual(MigrationCatalog.all.length, recorded);
    Assert.areEqual(DatabaseContextTests.KEPT, json);
    Assert.areEqual(JSON.stringify([[1, ChangeEntity.Preference, "kept", ChangeOperation.Update, DatabaseContextTests.KEPT]]),
      JSON.stringify(changes.map(t => [t.sequence, t.entity, t.entityId, t.operation, t.payload])));
    Assert.areEqual(2, (await context.database.changeFeed.appendAsync(ChangeEntity.Preference, "kept", ChangeOperation.Update, "{}")).sequence);
  }

  @TestMethod
  public async opensTheDatabaseFileWithTheSchemaCurrent(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const nested = join(directory.path, "nested");
    await using context = await DatabaseContext.openAsync(nested);

    Assert.isInstanceOf(context, DbContext);
    Assert.isTrue(existsSync(join(nested, "teamrun.db")));
    Assert.isInstanceOf(context.database.connection, SQLiteConnection);
    Assert.areEqual("teamrun", context.database.connection.dataSource.name);
    Assert.isTrue(context.database.connection.isOpen);
    Assert.areEqual(Resources.initialMigrationId, (await context.database.getAppliedMigrationsAsync())[0]);
    Assert.areEqual(0, (await context.database.getPendingMigrationsAsync()).length);
    Assert.isInstanceOf(context.database.changeFeed, SqlChangeFeed);
    Assert.areEqual(1, (await context.database.changeFeed.appendAsync(ChangeEntity.Project, "prj-1", ChangeOperation.Insert, "{}")).sequence);
  }

  @TestMethod
  public async flushesEveryCommitToDiskBeforeItReturns(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);

    const rows = await context.database.connection.queryAsync(new SqlQuery("PRAGMA synchronous"));

    Assert.areEqual(DatabaseContextTests.SYNCHRONOUS_FULL, rows[0]?.readInteger("synchronous"));
  }

  @TestMethod
  public async rejectsABlankDataDirectory(): Promise<void> {
    await Assert.throwsAsync(() => DatabaseContext.openAsync(" "), ArgumentException);
  }

  @TestMethod
  public async reopensAnExistingDataDirectoryWithoutReapplyingMigrations(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using context = await DatabaseContext.openAsync(directory.path);
      await context.database.changeFeed.appendAsync(ChangeEntity.Project, "prj-1", ChangeOperation.Insert, "{}");
    }
    await using reopened = await DatabaseContext.openAsync(directory.path);

    Assert.areEqual(1, (await reopened.database.changeFeed.readAfterAsync(0)).length);
    Assert.areEqual(MigrationCatalog.all.length, (await reopened.database.getAppliedMigrationsAsync()).length);
  }

  @TestMethod
  public async opensADatabaseAtAnEarlierPrefixOfItsMigrationsAndAppliesTheRest(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const earlier = MigrationCatalog.all.slice(0, Math.floor(MigrationCatalog.all.length / 2));
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, earlier);
      Assert.areEqual(earlier.length, (await legacy.database.getAppliedMigrationsAsync()).length);
    }

    await using context = await DatabaseContext.openAsync(directory.path);

    Assert.areEqual(MigrationCatalog.all.map(t => t.id).join(","), (await context.database.getAppliedMigrationsAsync()).join(","));
    Assert.areEqual(0, (await context.database.getPendingMigrationsAsync()).length);
  }

  @TestMethod
  public async attachesToADatabaseWithoutMigratingItAndRejectsABlankDataDirectory(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const options = new DbContextOptionsBuilder().useSQLite(join(directory.path, "hosted.sqlite"));
    await using context = DatabaseContext.attach(options, directory.path);

    Assert.areEqual(directory.path, context.dataDirectory);
    Assert.areEqual("hosted", context.database.connection.dataSource.name);
    Assert.areEqual(MigrationCatalog.all.length, (await context.database.getPendingMigrationsAsync()).length);
    Assert.throws(() => DatabaseContext.attach(options, " "), ArgumentException);
  }

  @TestMethod
  public async refusesANewerOrDifferentMigrationHistory(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    await context.database.connection.executeAsync(new SqlQuery("INSERT INTO __migrations (id,appliedAt) VALUES ('9999-future','t')"));
    Assert.areEqual(ErrorCode.VersionMismatch, (await Assert.throwsAsync(() => DatabaseContext.openAsync(directory.path), ServiceException)).info.name);

    await context.database.connection.executeAsync(new SqlQuery("DELETE FROM __migrations WHERE id='9999-future'"));
    await context.database.connection.executeAsync(new SqlQuery(`UPDATE __migrations SET id='0000-other' WHERE id='${Resources.initialMigrationId}'`));
    Assert.areEqual(ErrorCode.VersionMismatch, (await Assert.throwsAsync(() => DatabaseContext.openAsync(directory.path), ServiceException)).info.name);
  }

  @TestMethod
  public async movesTheOwedMarkAnEarlierVersionLeftIntoTheTableAndRunsBothKindsOfWork(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const owed = join(directory.path, Resources.reclaimOwedFileName);
    writeFileSync(owed, "");
    using trap = new StatementTrap(context.database.connection);

    context.reclaimOwedSpace();
    await context.whenReclaimedAsync();

    Assert.isFalse(existsSync(owed));
    Assert.areEqual(1, trap.count(Resources.beginMessageTextMerge));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(context.database.connection));
  }

  @TestMethod
  public async aReclaimGivesFreePagesBackInStepsSizedToItsPaceTillNoneIsLeftThoughAnotherDeleteFreesMoreMeanwhile(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.keepPagesAsync(connection, Resources.vacuumStepPages * 8);
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 3);
    const free = await DatabaseContextTests.countFreeAsync(connection);
    const deletes: Promise<void>[] = [];
    const steps = new StatementTrap(connection, t => {
      if (t.text.startsWith(DatabaseContextTests.VACUUM_STEP) && deletes.length === 0)
        deletes.push(DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 6));
      return t;
    });

    await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    await Promise.all(deletes);
    steps[Symbol.dispose]();
    const vacuums = steps.statements.filter(t => t.includes("incremental_vacuum"));
    const pages = vacuums.map(t => Number(t.slice(DatabaseContextTests.VACUUM_STEP.length, -1)));

    Assert.areEqual(vacuums.join("|"), pages.map(t => Resources.formatVacuumStep(t)).join("|"));
    Assert.areEqual(Resources.firstVacuumStepPages, pages[0]);
    Assert.isTrue(pages.every((t, i) => t >= Resources.firstVacuumStepPages && t <= Resources.vacuumStepPages && t <= 2 * (pages[i - 1] ?? t)), pages.join(","));
    Assert.isTrue(vacuums.length > Math.ceil(free / Resources.vacuumStepPages), `${vacuums.length} steps for ${free} pages`);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async aReclaimsStepsGrowOnADiskWhoseCommitAloneTakesLongerThanAStepShould(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.keepPagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages);
    const smallest = Math.ceil(await DatabaseContextTests.countFreeAsync(connection) / Resources.firstVacuumStepPages);
    await DatabaseContextTests.oweBothAsync(context);
    const now = performance.now.bind(performance);
    let commits = 0;
    const clock = mock.method(performance, "now", () => now() + commits);
    using steps = new StatementTrap(connection, t => {
      if (t.text.startsWith(DatabaseContextTests.VACUUM_STEP))
        commits += DatabaseContextTests.SLOW_COMMIT;
      return t;
    });

    try {
      context.reclaimSpace();
      await context.whenReclaimedAsync();
    }
    finally {
      clock.mock.restore();
    }
    const vacuums = steps.statements.filter(t => t.startsWith(DatabaseContextTests.VACUUM_STEP));

    Assert.isTrue(vacuums.length > 1 && vacuums.length < smallest / 2, `${vacuums.length} steps, ${smallest} of the smallest`);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
  }

  @TestMethod
  public async restsAfterEveryStepOfTheRebuildTheMergeAndTheVacuum(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    const rests = new RecordedRests();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, rests);
    const connection = context.database.connection;
    await DatabaseContextTests.keepPagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages);
    await connection.executeAsync(new SqlQuery(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i <= ${Resources.indexStepRows}) `
      + "INSERT INTO messageText (rowid, text) SELECT i, 'stray entry ' || i FROM n"));
    await connection.queryAsync(new SqlQuery(Resources.oweIndex));
    await DatabaseContextTests.oweBothAsync(context);
    const steps = new Map([[Resources.clearMessageTextRange, "index"], [Resources.beginMessageTextMerge, "merge"], [Resources.mergeMessageTextStep, "merge"]]);
    const trap = new StatementTrap(connection, t => {
      const step = t.text.startsWith(DatabaseContextTests.VACUUM_STEP) ? "vacuum" : steps.get(t.text);
      if (!Object.isUndefined(step))
        rests.events.push(step);
      return t;
    });

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    for (let part = 0; part < 3; part++)
      await DatabaseContextTests.indexAsync(connection, 1 + part * 10_000, 10_000);
    await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();
    const events = rests.events;

    for (const step of ["index", "merge", "vacuum"])
      Assert.isTrue(events.filter(t => t === step).length > 1, events.join(","));
    Assert.isTrue(events.every((t, i) => t === RecordedRests.REST || events[i + 1] === RecordedRests.REST), events.join(","));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual(Resources.messageTextRemade, log.lines.join("|"));
  }

  @TestMethod
  public async disposalEndsARestAtOnceAndTheNextStartGoesOnWithTheWork(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const timer = new ManualTimer();
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, null, timer);
      await DatabaseContextTests.keepPagesAsync(context.database.connection, Resources.vacuumStepPages * 2);
      await DatabaseContextTests.freePagesAsync(context.database.connection, Resources.vacuumStepPages);
      await DatabaseContextTests.oweBothAsync(context);
      const resting = timer.delayed;
      context.reclaimSpace();
      await resting;
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
    const connection = reopened.database.connection;
    const owed = await DatabaseContextTests.owedAsync(connection);
    const free = await DatabaseContextTests.countFreeAsync(connection);
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();

    Assert.areEqual(Resources.vacuumWork, owed);
    Assert.isTrue(free > 0, String(free));
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async givesTheFreePagesBackInStepsWithoutAVacuumWhileAReplyIsOpen(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
    await connection.executeAsync(new SqlQuery(
      "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES ('m1', 'c1', 1, 'Running', '{}', 't', 't')"));
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection);

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual(0, trap.count(Resources.vacuumStatement));
    Assert.isTrue(trap.countStarting(DatabaseContextTests.VACUUM_STEP) > 0);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async vacuumsTheWholeFileOnceWhenMoreThanHalfOfItIsFreeAndItsDisksHoldTheCopyAndTheLog(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection);

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual(1, trap.count(Resources.vacuumStatement));
    Assert.areEqual(0, trap.countStarting(DatabaseContextTests.VACUUM_STEP));
    Assert.areEqual([Resources.commitStatement, Resources.vacuumStatement, Resources.beginStatement].join("|"),
      trap.statements.filter(t => [Resources.commitStatement, Resources.vacuumStatement, Resources.beginStatement].includes(t)).join("|"));
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async givesTheFreePagesBackInStepsInsteadOfAVacuumWhenTheVacuumFails(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();

    const reclaimed = await DatabaseContextTests.reclaimMostlyFreeAsync(directory.path, log, true);

    Assert.areEqual("1 0 ", reclaimed);
    Assert.areEqual(Resources.formatVacuumFailed("DataException"), log.lines.join("|"));
  }

  @TestMethod
  public async givesTheFreePagesBackInStepsWithoutAVacuumWhenTheTemporaryFoldersFreeSpaceCantBeRead(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    const previous = new Map<string, string | undefined>();
    let reclaimed = "";
    for (const name of DatabaseContextTests.TEMPORARY_VARIABLES) {
      previous.set(name, process.env[name]);
      process.env[name] = join(directory.path, "missing");
    }
    try {
      reclaimed = await DatabaseContextTests.reclaimMostlyFreeAsync(directory.path, log, false);
    }
    finally {
      for (const [name, value] of previous)
        if (Object.isUndefined(value))
          delete process.env[name];
        else
          process.env[name] = value;
    }

    Assert.areEqual("0 0 ", reclaimed);
    Assert.areEqual(1, log.lines.length, log.lines.join("|"));
    Assert.isTrue(log.lines[0]?.startsWith("The free space for VACUUM's copy couldn't be read: ") === true, log.lines[0]);
  }

  @TestMethod
  public async givesBackThePagesAMigrationFreedAtTheNextStartWithoutMergingTheSearchIndexHoweverFewItFreed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof CoalescedChangesMigration)));
      for (const payload of ["a".repeat(100 * 4096), "b"])
        await legacy.database.connection.executeAsync(new SqlQuery(
          "INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES ('Chat', 'm1', 'Update', ?, 't')", [payload]));
    }
    let free = 0;
    {
      await using migrated = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
      free = await DatabaseContextTests.countFreeAsync(migrated.database.connection);
      Assert.areEqual(Resources.vacuumWork, await DatabaseContextTests.owedAsync(migrated.database.connection));
    }

    await using context = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
    using trap = new StatementTrap(context.database.connection);
    context.reclaimOwedSpace();
    await context.whenReclaimedAsync();

    Assert.isTrue(free > 0 && free < Resources.vacuumStepPages, String(free));
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(context.database.connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(context.database.connection));
    Assert.areEqual(0, trap.count(Resources.beginMessageTextMerge));
  }

  @TestMethod
  public async aReclaimLeavesTheLogToAReaderHoldingAnOldSnapshotWithoutWaitingForItAndStaysOwedTillItCanCheckpoint(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, 8);
    const reader = new DatabaseSync(join(directory.path, Resources.databaseFileName));
    let owed = "";
    try {
      reader.exec("BEGIN");
      reader.prepare("SELECT COUNT(*) AS count FROM __changes").get();
      await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
      await context.whenReclaimedAsync();
      owed = await DatabaseContextTests.owedAsync(connection);
      reader.exec("COMMIT");
    }
    finally {
      reader.close();
    }
    const free = await DatabaseContextTests.countFreeAsync(connection);
    context.reclaimOwedSpace();
    await context.whenReclaimedAsync();

    Assert.areEqual(Resources.vacuumWork, owed);
    Assert.areEqual(0, free);
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async aReclaimStaysOwedWhenAWriteBeforeItsLastCheckpointKeepsTheLogFromRestarting(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, 8);
    const file = join(directory.path, Resources.databaseFileName);
    const reader = new DatabaseSync(file);
    const writer = new DatabaseSync(file);
    const query = connection.queryAsync.bind(connection);
    let checkpoints = 0;
    const holding = mock.method(connection, "queryAsync", async (statement: SqlQuery) => {
      if (statement.text === Resources.passiveCheckpoint && ++checkpoints === 2) {
        reader.exec("BEGIN");
        reader.prepare("SELECT COUNT(*) AS count FROM __changes").get();
        writer.exec("PRAGMA user_version = 7");
      }
      return query(statement);
    });
    try {
      await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
      await context.whenReclaimedAsync();
      reader.exec("COMMIT");
    }
    finally {
      holding.mock.restore();
      reader.close();
      writer.close();
    }

    Assert.areEqual(2, checkpoints);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual(Resources.vacuumWork, await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async keepsWhatADeleteOwedTillAReclaimFinishesItAndRunsNothingWhenNoneIsOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
      const connection = context.database.connection;
      const execute = mock.method(connection, "executeAsync");
      using trap = new StatementTrap(connection);
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      Assert.areEqual(0, execute.mock.callCount());

      await DatabaseContextTests.oweBothAsync(context);
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
      Assert.areEqual(1, trap.count(Resources.beginMessageTextMerge));

      const query = connection.queryAsync.bind(connection);
      const failing = mock.method(connection, "queryAsync", async (statement: SqlQuery) => {
        if (statement.text === Resources.passiveCheckpoint)
          throw new DataException("The disk is full.");
        return query(statement);
      });
      await DatabaseContextTests.oweBothAsync(context);
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      failing.mock.restore();
      Assert.areEqual(Resources.vacuumWork, await DatabaseContextTests.owedAsync(connection));
      const merges = trap.count(Resources.beginMessageTextMerge);
      context.reclaimOwedSpace();
      await context.whenReclaimedAsync();
      Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
      Assert.areEqual(merges, trap.count(Resources.beginMessageTextMerge));

      await DatabaseContextTests.oweBothAsync(context);
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, log, new RecordedRests());
    const owed = await DatabaseContextTests.owedAsync(reopened.database.connection);
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();

    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, owed);
    Assert.areEqual("", await DatabaseContextTests.owedAsync(reopened.database.connection));
    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), log.lines.join("|"));
  }

  @TestMethod
  public async runsOneMoreReclaimForOneAskedWhileAnotherRunsAndNoneWhenNothingIsOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const query = mock.method(context.database.connection, "queryAsync");
    const counts: number[] = [];

    for (const owes of [true, false, true]) {
      query.mock.resetCalls();
      if (owes)
        await DatabaseContextTests.oweBothAsync(context);
      context.reclaimSpace();
      context.reclaimOwedSpace();
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      counts.push(query.mock.calls.filter(t => t.arguments[0].text === Resources.selectOwedReclaims).length,
        query.mock.calls.filter(t => t.arguments[0].text === Resources.limitJournalSize).length);
    }

    Assert.areEqual("2,1,2,0,2,1", counts.join(","));
  }

  @TestMethod
  public async startsNoVacuumOnceDisposalAskedTheReclaimToStopAndLeavesItsWorkOwedForTheNextStart(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const vacuums: number[] = [];
    for (const stopsAtGaps of [false, true]) {
      const context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
      const connection = context.database.connection;
      await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
      await DatabaseContextTests.oweBothAsync(context);
      let disposing = Promise.resolve();
      const trap = new StatementTrap(connection, t => {
        if (stopsAtGaps && t.text === Resources.selectVacuumInputs)
          disposing = context[Symbol.asyncDispose]();
        return t;
      });
      context.reclaimSpace();
      if (!stopsAtGaps)
        disposing = context[Symbol.asyncDispose]();
      await context.whenReclaimedAsync();
      trap[Symbol.dispose]();
      vacuums.push(trap.count(Resources.vacuumStatement));
      await disposing;
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
    const owed = await DatabaseContextTests.owedAsync(reopened.database.connection);
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();

    Assert.areEqual("0,0", vacuums.join(","));
    Assert.areEqual(Resources.vacuumWork, owed);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(reopened.database.connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(reopened.database.connection));
  }

  @TestMethod
  public async keepsTheVacuumOwedTillTheSearchIndexMergeFinishesAndVacuumsAfterAMergeOwedAlone(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    let capped = "";
    let steps = 0;
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
      const connection = context.database.connection;
      await DatabaseContextTests.oweBothAsync(context);
      using trap = new StatementTrap(connection, t => t.text === Resources.selectMessageTextStructure
        ? new SqlQuery("SELECT '000000000102000202' AS structure") : t);
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      steps = trap.count(Resources.beginMessageTextMerge) + trap.count(Resources.mergeMessageTextStep);
      capped = await DatabaseContextTests.owedAsync(connection);
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
    const connection = reopened.database.connection;
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();
    const resumed = await DatabaseContextTests.owedAsync(connection);
    await DatabaseContextTests.freePagesAsync(connection, 8);
    await connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.mergeWork]));
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();

    Assert.areEqual(Resources.mergeStepLimit, steps);
    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, capped);
    Assert.areEqual("", resumed);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async endsTheSearchIndexMergeItBeganThoughMessagesAreAddedBetweenItsStepsAndGoesOnWithItAfterAReopen(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    let begun = 0;
    {
      const rests = new WorkingRests();
      await using context = await TestDatabase.openFlushedAsync(directory.path, null, rests);
      const connection = context.database.connection;
      for (let part = 0; part < 3; part++)
        await DatabaseContextTests.indexAsync(connection, 1 + part * 10_000, 10_000);
      await DatabaseContextTests.oweBothAsync(context);
      const isPartway = Promise.withResolvers<undefined>();
      using trap = new StatementTrap(connection, t => {
        if (trap.count(Resources.mergeMessageTextStep) === 3)
          isPartway.resolve(undefined);
        return t;
      });
      context.reclaimSpace();
      await isPartway.promise;
      begun = trap.count(Resources.beginMessageTextMerge);
    }
    const rests = new WorkingRests();
    await using reopened = await DatabaseContext.openAsync(directory.path, null, rests);
    const connection = reopened.database.connection;
    const partway = await DatabaseContextTests.owedAsync(connection);
    let added = 0;
    rests.work = () => DatabaseContextTests.indexAsync(connection, 100_001 + added++ * 20, 20);
    using trap = new StatementTrap(connection);
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();
    const steps = trap.count(Resources.mergeMessageTextStep);

    Assert.areEqual(1, begun);
    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, partway);
    Assert.areEqual(0, trap.count(Resources.beginMessageTextMerge));
    Assert.isTrue(steps > 20 && steps < Resources.mergeStepLimit / 4, String(steps));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async mergesTheSearchIndexAgainWhenADeleteOwesItAfterTheMergeBeganOrTheIndexWasMadeAgain(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const rests = new WorkingRests();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, rests);
    const connection = context.database.connection;
    for (let part = 0; part < 3; part++)
      await DatabaseContextTests.indexAsync(connection, 1 + part * 10_000, 10_000);
    await DatabaseContextTests.oweBothAsync(context);
    let turns = 0;
    rests.work = async () => {
      if (++turns === 2)
        await connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.mergeWork]));
    };
    using trap = new StatementTrap(connection);

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    const again = trap.count(Resources.beginMessageTextMerge);
    const owed = await DatabaseContextTests.owedAsync(connection);
    await connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.mergeWork]));
    await connection.executeAsync(new SqlQuery(Resources.recordMergeBegun));
    await connection.queryAsync(new SqlQuery(Resources.oweIndex));
    context.reclaimSpace();
    await context.whenReclaimedAsync();

    Assert.areEqual("2 ", `${again} ${owed}`);
    Assert.areEqual(3, trap.count(Resources.beginMessageTextMerge));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async aDeleteDuringAReclaimOwesBothKindsOfWorkInItsOwnTransactionAndTheReclaimLeavesThemOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
      const connection = context.database.connection;
      await DatabaseContextTests.freePagesAsync(connection, 8);
      await connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.vacuumWork]));
      const deletes: Promise<void>[] = [];
      using _ = new StatementTrap(connection, t => {
        if (t.text.startsWith(DatabaseContextTests.VACUUM_STEP) && deletes.length === 0)
          deletes.push(DatabaseContextTests.oweBothAsync(context));
        return t;
      });
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      await Promise.all(deletes);
      Assert.areEqual(1, deletes.length);
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, null, new RecordedRests());
    const owed = await DatabaseContextTests.owedAsync(reopened.database.connection);
    using trap = new StatementTrap(reopened.database.connection);
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();

    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, owed);
    Assert.areEqual(1, trap.count(Resources.beginMessageTextMerge));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(reopened.database.connection));
  }

  @TestMethod
  public async keepsTheVacuumOwedWhenACheckpointIsBusyReadsNoCountOrGivesNone(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
    const connection = context.database.connection;
    const query = connection.queryAsync.bind(connection);
    const owed: string[] = [];

    for (const answer of ["SELECT 1 AS busy, -1 AS log, -1 AS checkpointed", "SELECT 0 AS busy, -1 AS log, -1 AS checkpointed", "SELECT 1 AS busy WHERE 0"]) {
      const busy = mock.method(connection, "queryAsync", async (statement: SqlQuery) =>
        query(statement.text === Resources.passiveCheckpoint ? new SqlQuery(answer) : statement));
      await DatabaseContextTests.oweBothAsync(context);
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      busy.mock.restore();
      owed.push(await DatabaseContextTests.owedAsync(connection));
    }

    Assert.areEqual([Resources.vacuumWork, Resources.vacuumWork, Resources.vacuumWork].join("|"), owed.join("|"));
  }

  @TestMethod
  public async keepsTheVacuumOwedAcrossARestartWhenAReaderAtTheLatestFrameKeepsTheLogFromRestartingOrTheLastCheckpointFails(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    const owed: string[] = [];
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
      const connection = context.database.connection;
      await DatabaseContextTests.freePagesAsync(connection, 8);
      const reader = new DatabaseSync(join(directory.path, Resources.databaseFileName));
      const query = connection.queryAsync.bind(connection);
      let checkpoints = 0;
      const reading = mock.method(connection, "queryAsync", async (statement: SqlQuery) => {
        if (statement.text === Resources.passiveCheckpoint && ++checkpoints === 1) {
          reader.exec("BEGIN");
          reader.prepare("SELECT COUNT(*) AS count FROM __changes").get();
        }
        return query(statement);
      });
      try {
        await DatabaseContextTests.oweBothAsync(context);
        context.reclaimSpace();
        await context.whenReclaimedAsync();
        reader.exec("COMMIT");
      }
      finally {
        reading.mock.restore();
        reader.close();
      }
      owed.push(await DatabaseContextTests.owedAsync(connection));

      let calls = 0;
      const failing = mock.method(connection, "queryAsync", async (statement: SqlQuery) => {
        if (statement.text === Resources.passiveCheckpoint && ++calls === 3)
          throw new DataException("The disk is full.");
        return query(statement);
      });
      context.reclaimSpace();
      await context.whenReclaimedAsync();
      failing.mock.restore();
      owed.push(await DatabaseContextTests.owedAsync(connection));
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, log, new RecordedRests());
    owed.push(await DatabaseContextTests.owedAsync(reopened.database.connection));
    reopened.reclaimOwedSpace();
    await reopened.whenReclaimedAsync();
    owed.push(await DatabaseContextTests.owedAsync(reopened.database.connection));

    Assert.areEqual([Resources.vacuumWork, Resources.vacuumWork, Resources.vacuumWork, ""].join("|"), owed.join("|"));
    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), log.lines.join("|"));
  }

  @TestMethod
  public async makesTheSearchIndexAgainInOneMoreReclaimWhenAVacuumRenumberedTheMessages(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await connection.executeAsync(new SqlQuery("INSERT INTO messageText (rowid, text) VALUES (999, 'stray entry')"));
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection, DatabaseContextTests.renumber);

    context.reclaimSpace();
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual(1, trap.count(Resources.selectMessageRowidGaps));
    Assert.areEqual(1, trap.count(Resources.vacuumStatement));
    Assert.areEqual(1, trap.count(Resources.clearMessageTextRange));
    Assert.areEqual(0, await DatabaseContextTests.countIndexedAsync(connection));
    Assert.areEqual([Resources.messagesRenumbered, Resources.messageTextRemade].join("|"), log.lines.join("|"));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async keepsTheMergeAndTheVacuumOwedWithoutRewritingTheFileWhileTheSearchIndexCannotBeMadeAgain(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await connection.queryAsync(new SqlQuery(Resources.oweIndex));
    await connection.executeAsync(new SqlQuery("INSERT INTO messageText (rowid, text) VALUES (999, 'stray entry')"));
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection, t => {
      if (t.text === Resources.clearMessageTextRange)
        throw new DataException("The disk is full.");
      return t;
    });

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();
    const owed = await DatabaseContextTests.owedAsync(connection);
    const free = await DatabaseContextTests.countFreeAsync(connection);
    const kept = await DatabaseContextTests.countIndexedAsync(connection);
    context.reclaimSpace();
    await context.whenReclaimedAsync();

    Assert.areEqual([Resources.indexWork, Resources.mergeWork, Resources.vacuumWork].join(","), owed);
    Assert.areEqual("0 0 1", `${trap.count(Resources.vacuumStatement)} ${free} ${kept}`);
    Assert.areEqual(0, trap.count(Resources.beginMessageTextMerge));
    Assert.areEqual(0, await DatabaseContextTests.countIndexedAsync(connection));
    Assert.areEqual([Resources.formatMessageTextNotRemade("DataException"), Resources.messageTextRemade].join("|"), log.lines.join("|"));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async givesFreeSpaceBackInStepsWithoutRewritingTheFileWhileTheCompactionCannotFinish(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    await connection.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.compactWork]));
    const freed = await DatabaseContextTests.countFreeAsync(connection);
    const trap = new StatementTrap(connection, t => {
      if (t.text === Resources.selectCompactionStepRows)
        throw new DataException("The disk is full.");
      return t;
    });

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();
    const owed = await DatabaseContextTests.owedAsync(connection);
    const free = await DatabaseContextTests.countFreeAsync(connection);
    context.reclaimSpace();
    await context.whenReclaimedAsync();

    Assert.isTrue(freed > 0);
    Assert.areEqual(`0 0 ${Resources.compactWork}`, `${trap.count(Resources.vacuumStatement)} ${free} ${owed}`);
    Assert.isTrue(trap.count(Resources.passiveCheckpoint) > 0);
    Assert.areEqual(Resources.formatMessagesNotCompacted("DataException"), log.lines.join("|"));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async makesTheSearchIndexAgainWhenReadingWhetherAVacuumRenumberedTheMessagesFails(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection, t => {
      if (t.text === Resources.selectMessageRowidGaps)
        throw new DataException("The disk is full.");
      return t;
    });

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual([Resources.formatMessageTextNotRemade("DataException"), Resources.messageTextRemade].join("|"), log.lines.join("|"));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async stopsMakingTheSearchIndexAgainWhenDisposedAndLeavesItOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    {
      await using context = await TestDatabase.openFlushedAsync(directory.path, log);
      await context.database.connection.queryAsync(new SqlQuery(Resources.oweIndex));
      context.reclaimSpace();
    }
    await using reopened = await DatabaseContext.openAsync(directory.path, log);

    Assert.areEqual(Resources.indexWork, await DatabaseContextTests.owedAsync(reopened.database.connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async opensWithTheSearchIndexStillOwedAndOnlyTheReclaimMakesItAgain(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    {
      await using earlier = await TestDatabase.openFlushedAsync(directory.path, null, new RecordedRests());
      await earlier.database.connection.queryAsync(new SqlQuery(Resources.oweIndex));
    }

    await using context = await DatabaseContext.openAsync(directory.path, log, new RecordedRests());
    const opened = `${await DatabaseContextTests.owedAsync(context.database.connection)} ${log.lines.length}`;
    context.reclaimOwedSpace();
    await context.whenReclaimedAsync();

    Assert.areEqual(`${Resources.indexWork} 0`, opened);
    Assert.areEqual("", await DatabaseContextTests.owedAsync(context.database.connection));
    Assert.areEqual(Resources.messageTextRemade, log.lines.join("|"));
  }

  @TestMethod
  public async givesTheFreePagesBackInStepsWithoutAVacuumWhenThePagesInUseHoldMoreThanItsLimit(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection, t =>
      t.text === Resources.selectVacuumInputs ? new SqlQuery(t.text.replace("page_size AS pageSize", `${Resources.vacuumLiveBytesLimit} AS pageSize`)) : t);

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual(0, trap.count(Resources.vacuumStatement));
    Assert.isTrue(trap.countStarting(DatabaseContextTests.VACUUM_STEP) > 0);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async checksTheLimitAgainstAWriteQueuedBeforeTheVacuumsTurnAndGivesThePagesBackInStepsWhenItCrossesIt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TABLE late (text TEXT)"));
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 8);
    await DatabaseContextTests.oweBothAsync(context);
    const [live] = await connection.queryAsync(new SqlQuery(DatabaseContextTests.SELECT_LIVE_BYTES));
    const limit = (live?.readInteger("count") ?? 0) + Resources.vacuumStepPages * 2048;
    const scaled = `CAST(page_size * ${Resources.vacuumLiveBytesLimit} / ${limit} AS INTEGER) AS pageSize`;
    let writing = Promise.resolve(0);
    const trap = new StatementTrap(connection, t => {
      if (t.text === Resources.selectAutoVacuum)
        writing = connection.executeAsync(new SqlQuery("INSERT INTO late (text) VALUES (?)", ["l".repeat(Resources.vacuumStepPages * 4096)]));
      return t.text === Resources.selectVacuumInputs ? new SqlQuery(t.text.replace("page_size AS pageSize", scaled)) : t;
    });

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();
    await writing;
    const written = trap.statements.findIndex(t => t.startsWith("INSERT INTO late"));

    Assert.isTrue(written >= 0 && written < trap.statements.indexOf(Resources.selectVacuumInputs), trap.statements.join("|"));
    Assert.areEqual(0, trap.count(Resources.vacuumStatement));
    Assert.isTrue(trap.countStarting(DatabaseContextTests.VACUUM_STEP) > 0);
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual("", log.lines.join("|"));
  }

  @TestMethod
  public async aReclaimThatReadsNoVacuumInputsFailsTheVacuumWithTheFailureLoggedAndGivesThePagesBackInSteps(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    await DatabaseContextTests.freePagesAsync(connection, Resources.vacuumStepPages * 2);
    await DatabaseContextTests.oweBothAsync(context);
    const trap = new StatementTrap(connection, t => t.text === Resources.selectVacuumInputs ? new SqlQuery(`${t.text} WHERE 0`) : t);

    context.reclaimSpace();
    await context.whenReclaimedAsync();
    trap[Symbol.dispose]();

    Assert.areEqual(0, trap.count(Resources.vacuumStatement));
    Assert.areEqual(0, await DatabaseContextTests.countFreeAsync(connection));
    Assert.areEqual("", await DatabaseContextTests.owedAsync(connection));
    Assert.areEqual(Resources.formatVacuumFailed("DataException"), log.lines.join("|"));
  }

  @TestMethod
  public async aReclaimThatReadsNoCountFailsWithTheFailureLoggedAndStaysOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    const empty = new StatementTrap(connection, t => t.text === Resources.selectMergeBegun ? new SqlQuery("SELECT 1 WHERE 0") : t);

    await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    empty[Symbol.dispose]();

    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), log.lines.join("|"));
    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async aReclaimThatReadsNoIndexStructureFailsWithTheFailureLoggedAndStaysOwed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    await using context = await TestDatabase.openFlushedAsync(directory.path, log, new RecordedRests());
    const connection = context.database.connection;
    const empty = new StatementTrap(connection, t => t.text === Resources.selectMessageTextStructure ? new SqlQuery("SELECT 1 WHERE 0") : t);

    await DatabaseContextTests.oweBothAsync(context);
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    empty[Symbol.dispose]();

    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), log.lines.join("|"));
    Assert.areEqual(`${Resources.mergeWork},${Resources.vacuumWork}`, await DatabaseContextTests.owedAsync(connection));
  }

  @TestMethod
  public async disposalClosesTheConnection(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const context = await TestDatabase.openFlushedAsync(directory.path);
    await context[Symbol.asyncDispose]();

    Assert.isFalse(context.database.connection.isOpen);
  }
}
