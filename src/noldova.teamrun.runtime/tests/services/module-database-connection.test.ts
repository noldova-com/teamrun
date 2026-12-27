/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataException, DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery, SqlTransaction } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { DataDirectory, ModuleDatabase } from "@noldova/desktop.runtime";
import { ChatsService, ConnectionReader, DatabaseContext, Guid, MessagesService, Resources as CoreResources, SaveUnfinishedException, UnflushedTransaction } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ChatCreateParams, ChatIdParams, ChatListParams, ChatRenameParams, ChatSearchParams, Message, MessagePageParams } from "@noldova/teamrun.protocol";
import { DiskWaits, HostedMigrations, ModuleDatabaseConnection, ModuleDatabaseProvider, ModuleDatabaseReader, Resources, SaveLog } from "@noldova/teamrun.runtime";
import { StressChatSeeder } from "@noldova/teamrun.runtime/development";

import { BoundedWait } from "../fixtures/bounded-wait.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { PowerCutDatabase } from "../fixtures/power-cut-database.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { SeededChat } from "../fixtures/seeded-chat.fixture.js";
import { SettableClock } from "../fixtures/settable-clock.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { UnpausedTimer } from "../fixtures/unpaused-timer.fixture.js";

@TestClass
export class ModuleDatabaseConnectionTests {
  private static readonly CHANGES: number = 20;
  private static readonly LONG_LOG_BYTES: number = 5_000_000;
  private static readonly SHORT_LOG_BYTES: number = 500_000;

  @TestMethod
  public async writesAndReadsTheModulesDatabaseWithForeignKeysAndSecureDeleteOn(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseProvider(database).openConnection(new DataSource("teamrun", "/module"));

    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT, size REAL)"));
    const first = await connection.insertAsync(new SqlQuery("INSERT INTO notes (text, size) VALUES (?, ?)", ["one", 1.5]));
    const second = await connection.insertAsync(new SqlQuery("INSERT INTO notes (text, size) VALUES (?, ?)", [null, 2]));
    const changed = await connection.executeAsync(new SqlQuery("UPDATE notes SET size = size + 1"));
    const rows = await connection.queryAsync(new SqlQuery("SELECT id, text, size FROM notes ORDER BY id"));

    Assert.areEqual(JSON.stringify([Resources.foreignKeysStatement, Resources.secureDeleteStatement]), JSON.stringify(database.statements.slice(0, 2)));
    Assert.isInstanceOf(connection.dialect, SQLiteDialect);
    Assert.areEqual(1, first);
    Assert.areEqual(2, second);
    Assert.areEqual(2, changed);
    Assert.areEqual("one", rows[0]?.readString("text"));
    Assert.areEqual(2.5, rows[0]?.readValue("size"));
    Assert.isNull(rows[1]?.readNullableString("text"));
  }

  @TestMethod
  public async commitsAndRollsBackThroughTheModulesDatabase(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));

    await connection.runInTransactionAsync(async t => t.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)")));
    await Assert.throwsAsync(async () => connection.runInTransactionAsync(async t => {
      await t.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)"));
      throw new Error("The test rolls back.");
    }), Error);
    const rows = await connection.queryAsync(new SqlQuery("SELECT id FROM notes"));

    Assert.areEqual(1, rows.length);
    Assert.areEqual(1, rows[0]?.readInteger("id"));
  }

  @TestMethod
  public async settlesAChangeOnceItIsOnTheDiskWhileReadsAndOtherWorkGoOn(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const flush = Promise.withResolvers<void>();
    database.backgroundSaves.flush = flush.promise;
    const settled: string[] = [];

    const changes = [
      connection.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)")).then(() => settled.push("execute")),
      connection.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)")).then(() => settled.push("insert")),
      connection.runInTransactionAsync(t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (3)"))).then(() => settled.push("transaction"))
    ];
    const readAsync = async (): Promise<number> => {
      const rows = await connection.runInTransactionAsync(t => t.queryAsync(new SqlQuery("SELECT id FROM notes")));
      await connection.executeAsync(new SqlQuery("DELETE FROM notes WHERE id = 9"));
      return rows.length;
    };
    let read = 0;
    let before = String.empty;
    try {
      read = await BoundedWait.endAsync(readAsync());
      before = settled.join();
    }
    finally {
      flush.resolve();
    }
    await Promise.all(changes);

    Assert.areEqual(3, read);
    Assert.areEqual(String.empty, before);
    Assert.areEqual("execute,insert,transaction", settled.join());
    Assert.areEqual(3, database.backgroundSaves.flushes);
  }

  @TestMethod
  public async asksForTheFlushOfEachChangeBeforeTheNextTransactionBegins(): Promise<void> {
    using directory = new TemporaryDirectory();
    const output = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(new DataDirectory(directory.path), "teamrun", [], new Date(), output);
    database.backgroundSaves.start();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", directory.path), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));

    await Promise.all(Array.from({ length: ModuleDatabaseConnectionTests.CHANGES }, (_, i) => {
      const insert = new SqlQuery("INSERT INTO notes (id) VALUES (?)", [i]);
      return i % 2 === 0 ? connection.runInTransactionAsync(t => t.executeAsync(insert)) : connection.executeAsync(insert);
    }));
    const rows = await connection.queryAsync(new SqlQuery("SELECT id FROM notes"));

    Assert.areEqual(ModuleDatabaseConnectionTests.CHANGES, rows.length);
    Assert.areEqual(String.empty, output.text);
  }

  @TestMethod
  public async startsTheFlushOfAnUnflushedTransactionWithoutWaitingForItAndAsksAgainOnlyForAChangeThatWaits(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const flush = Promise.withResolvers<void>();
    database.backgroundSaves.flush = flush.promise;

    await BoundedWait.endAsync(UnflushedTransaction.runAsync(connection, t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)"))));
    const change = connection.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)"));
    await new Promise(resolve => setImmediate(resolve));
    const before = database.backgroundSaves.flushes;
    database.backgroundSaves.flush = Promise.resolve();
    flush.reject(new Error("The disk is full."));
    await change;

    Assert.areEqual(2, before);
    Assert.areEqual(3, database.backgroundSaves.flushes);
    Assert.areEqual(2, (await connection.queryAsync(new SqlQuery("SELECT id FROM notes"))).length);
  }

  @TestMethod
  public async asksAgainForTheFailedFlushOfAFollowedTransactionThatSettledAlready(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const timer = new ManualTimer();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database, new DiskWaits(timer));
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const flush = Promise.withResolvers<void>();
    database.backgroundSaves.flush = flush.promise;

    await BoundedWait.endAsync(UnflushedTransaction.runFollowedAsync(connection, t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)"))));
    const before = database.backgroundSaves.flushes;
    database.backgroundSaves.flush = Promise.resolve();
    flush.reject(new Error("The disk is full."));
    await ModuleDatabaseConnectionTests.giveTurnsAsync();

    Assert.areEqual(1, before);
    Assert.areEqual(2, database.backgroundSaves.flushes);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async endsTheFollowingOfASettledTransactionWithoutAnErrorWhenTeamRunClosesWhileTheDiskFails(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const timer = new ManualTimer();
    const waits = new DiskWaits(timer);
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database, waits);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const before = database.backgroundSaves.flushes;
    database.backgroundSaves.failures = Number.POSITIVE_INFINITY;

    const insert = UnflushedTransaction.runFollowedAsync(connection, t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)")));
    waits.close();
    const inserted = await BoundedWait.endAsync(insert);
    await ModuleDatabaseConnectionTests.giveTurnsAsync();

    Assert.areEqual(1, inserted);
    Assert.areEqual(2, database.backgroundSaves.flushes - before);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async keepsAskingForAFlushThatFailedUntilTheChangeIsOnTheDiskOrTeamRunCloses(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const timer = new ManualTimer();
    const waits = new DiskWaits(timer);
    await using connection = new ModuleDatabaseProvider(database, waits).openConnection(new DataSource("teamrun", "/module"));
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const insert = (id: number): Promise<number> => connection.runInTransactionAsync(t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (?)", [id])));

    database.backgroundSaves.failures = 2;
    const first = insert(1);
    await new Promise(resolve => setImmediate(resolve));
    const failed = database.backgroundSaves.flushes;
    timer.advance(Resources.diskRetryPause);
    await first;
    const saved = database.backgroundSaves.flushes;
    database.backgroundSaves.failures = Number.POSITIVE_INFINITY;
    waits.close();
    await Assert.throwsAsync(() => insert(2), SaveUnfinishedException);

    Assert.areEqual("2,3", [failed, saved].join());
    Assert.areEqual(2, (await connection.queryAsync(new SqlQuery("SELECT id FROM notes"))).length);
  }

  @TestMethod
  public async logsWhichStepALongSaveIsInAndWhoHasTheTurn(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const timer = new ManualTimer();
    const clock = new SettableClock();
    const log = new RecordingLog();
    const provider = new ModuleDatabaseProvider(database, new DiskWaits(timer), new SaveLog(log, timer, clock));
    await using connection = provider.openConnection(new DataSource("teamrun", "/module"));
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const passAsync = async (milliseconds: number): Promise<void> => {
      await new Promise(resolve => setImmediate(resolve));
      clock.time += milliseconds;
      timer.advance(milliseconds);
      await new Promise(resolve => setImmediate(resolve));
    };
    const [ready, worked] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];

    database.backgroundSaves.ready = ready.promise;
    const restarting = connection.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)"));
    await passAsync(Resources.longSaveDelay);
    ready.resolve();
    await restarting;
    const working = connection.runInTransactionAsync(async t => {
      await t.queryAsync(new SqlQuery("SELECT id FROM notes"));
      await worked.promise;
    });
    await passAsync(1);
    const waiting = connection.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)"));
    await passAsync(Resources.longSaveDelay - 1);
    worked.resolve();
    await Promise.all([working, waiting]);
    database.backgroundSaves.failures = 3;
    const refused = connection.executeAsync(new SqlQuery("DELETE FROM notes"));
    await passAsync(Resources.diskRetryPause);
    await passAsync(Resources.diskRetryPause);
    await refused;
    database.backgroundSaves.failures = 3;
    const transaction = connection.runInTransactionAsync(async t => {
      await t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (3)"));
      await t.executeAsync(new SqlQuery("UPDATE notes SET id = 4 WHERE id = 3"));
      await t.queryAsync(new SqlQuery("SELECT id FROM notes"));
    });
    await passAsync(Resources.diskRetryPause);
    await passAsync(Resources.diskRetryPause);
    await transaction;
    database.backgroundSaves.failures = 3;
    await UnflushedTransaction.runFollowedAsync(connection, t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (5)")));
    await passAsync(Resources.diskRetryPause);
    await passAsync(Resources.diskRetryPause);

    Assert.areEqual([
      "A save takes long: INSERT notes, waiting for the database's log to start anew for 1000 ms, 1000 ms in all; the turn is with no other; "
        + "last error: none; other saves waiting: 0.",
      "The long save is done: INSERT notes, 1000 ms in all; its longest step was waiting for the database's log to start anew, 1000 ms.",
      "A save takes long: SELECT notes, writing for 1000 ms, 1000 ms in all; the turn is with no other; last error: none; other saves waiting: 1.",
      "The long save is done: SELECT notes, 1000 ms in all; its longest step was writing, 1000 ms.",
      "A save takes long: DELETE notes, waiting for the disk to flush it for 1000 ms, 1000 ms in all; the turn is with no other; "
        + "last error: Error; other saves waiting: 0.",
      "The long save is done: DELETE notes, 2000 ms in all; its longest step was waiting for the disk to flush it, 2000 ms.",
      "A save takes long: UPDATE notes, waiting for the disk to flush it for 1000 ms, 1000 ms in all; the turn is with no other; "
        + "last error: Error; other saves waiting: 0.",
      "The long save is done: UPDATE notes, 2000 ms in all; its longest step was waiting for the disk to flush it, 2000 ms.",
      "A save takes long: INSERT notes, waiting for the disk to flush it for 1000 ms, 1000 ms in all; the turn is with no other; "
        + "last error: Error; other saves waiting: 0.",
      "The long save is done: INSERT notes, 2000 ms in all; its longest step was waiting for the disk to flush it, 2000 ms."
    ].join("\n"), log.lines.join("\n"));
  }

  @TestMethod
  public async holdsNewChangesBackWhileTheLogStartsAnew(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const ready = Promise.withResolvers<void>();
    database.backgroundSaves.ready = ready.promise;
    const before = database.statements.length;

    const change = connection.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)"));
    await new Promise(resolve => setImmediate(resolve));
    const held = database.statements.length;
    ready.resolve();
    await change;
    const next = Promise.withResolvers<void>();
    database.backgroundSaves.ready = next.promise;
    const transaction = connection.runInTransactionAsync(t => t.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)")));
    await new Promise(resolve => setImmediate(resolve));
    const heldNext = database.statements.length;
    next.resolve();
    await transaction;

    Assert.areEqual(before, held);
    Assert.areEqual(before + 1, heldNext);
    Assert.areEqual(before + 4, database.statements.length);
  }

  @TestMethod
  public async holdsAStepOfTheVacuumBackWhileTheLogStartsAnewAndAsksForItsFlush(): Promise<void> {
    using folder = new TemporaryDirectory();
    using database = await PowerCutDatabase.openAsync(folder.path);
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", folder.path)), folder.path,
      new RecordingOutput(), new UnpausedTimer());
    const connection = context.database.connection;
    const fill = (count: number): Promise<number> => connection.executeAsync(new SqlQuery(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${count}) INSERT INTO filler (data) SELECT zeroblob(4000) FROM n`));
    await connection.executeAsync(new SqlQuery("CREATE TABLE filler (id INTEGER PRIMARY KEY, data BLOB)"));
    await fill(CoreResources.vacuumStepPages * 4);
    await connection.executeAsync(new SqlQuery("DELETE FROM filler WHERE id <= ?", [CoreResources.vacuumStepPages]));
    await connection.executeAsync(new SqlQuery(CoreResources.oweReclaim, [CoreResources.vacuumWork]));
    const saves = database.backgroundSaves;
    const asked: number[] = [];
    const readAll = database.readAll.bind(database);
    const reading = mock.method(database, "readAll", (...args: Parameters<typeof readAll>) => {
      if (args[0].startsWith("PRAGMA incremental_vacuum(")) {
        asked.push(saves.asks);
        if (asked.length === 1)
          saves.holdLog();
      }
      return readAll(...args);
    });

    context.reclaimSpace();
    while (asked.length === 0)
      await new Promise(resolve => setImmediate(resolve));
    await ModuleDatabaseConnectionTests.giveTurnsAsync();
    const held = asked.length;
    saves.releaseLog();
    await context.whenReclaimedAsync();
    reading.mock.restore();

    Assert.areEqual(1, held);
    Assert.isTrue(asked.length > 1, String(asked.length));
    Assert.isTrue(asked.every((t, i) => i === 0 || t > (asked[i - 1] ?? t)), asked.join());
  }

  @TestMethod
  public async listsTheChatsWhileTheLogIsCopiedAndOpensAChatAndSavesOnlyOnceTheLogHasStartedAnew(): Promise<void> {
    using folder = new TemporaryDirectory();
    using database = await PowerCutDatabase.openAsync(folder.path);
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", folder.path)), folder.path);
    const chats = new ChatsService(context);
    const chat = await chats.createAsync(new ChatCreateParams(null, "Before"));
    const saves = database.backgroundSaves;
    const order: string[] = [];
    const runAsync = async (name: string, start: () => Promise<unknown>): Promise<void> => {
      saves.holdLog();
      const work = start().then(() => order.push(name));
      await Promise.race([saves.whenLogAskedForAsync().then(() => order.push(`${name} asks`)), work]);
      await ModuleDatabaseConnectionTests.giveTurnsAsync();
      order.push("log");
      saves.releaseLog();
      await work;
    };

    await runAsync("list", () => chats.listAsync(new ChatListParams(null)));
    await runAsync("page", () => new MessagesService(context).pageAsync(new MessagePageParams(chat.id, null, null, 50)));
    await runAsync("save", () => chats.createAsync(new ChatCreateParams(null, "After")));

    Assert.areEqual("list,log,page asks,log,page,save asks,log,save", order.join());
    Assert.areEqual("Before,After", (await chats.listAsync(new ChatListParams(null))).map(t => t.title).join());
  }

  @TestMethod
  public async startsAChatAndTakesAnEmptyOneUpAgainWhileTheDiskStandsStillAndOnlyALaterChangeWaitsForIt(): Promise<void> {
    using folder = new TemporaryDirectory();
    using database = await PowerCutDatabase.openAsync(folder.path);
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", folder.path)), folder.path);
    const chats = new ChatsService(context);
    const saves = database.backgroundSaves;
    const order: string[] = [];

    saves.hold();
    const work: Promise<unknown>[] = [];
    try {
      const chat = await BoundedWait.endAsync(chats.createAsync(new ChatCreateParams(null, "Before")));
      await BoundedWait.endAsync(chats.touchAsync(new ChatIdParams(chat.id)));
      work.push(chats.renameAsync(new ChatRenameParams(chat.id, "After")).then(() => order.push("renamed")));
      await ModuleDatabaseConnectionTests.giveTurnsAsync();
      order.push("disk");
    }
    finally {
      saves.release();
    }
    await Promise.all(work);

    Assert.areEqual("disk,renamed", order.join());
    Assert.areEqual("After", (await chats.listAsync(new ChatListParams(null))).map(t => t.title).join());
  }

  @TestMethod
  public async letsTheLogStartAnewAfterALongSaveAndAPageOfAChat(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    const output = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), output);
    const saves = database.backgroundSaves;
    saves.start();
    const moduleFolder = directory.locateModuleFolder("teamrun");
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder);
    const chat = await new ChatsService(context).createAsync(new ChatCreateParams(null, "Before"));
    const connection = context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TABLE filler (data BLOB)"));
    await new MessagesService(context).pageAsync(new MessagePageParams(chat.id, null, null, 50));

    await connection.executeAsync(new SqlQuery("INSERT INTO filler (data) VALUES (zeroblob(?))", [ModuleDatabaseConnectionTests.LONG_LOG_BYTES]));
    await saves.readyAsync();
    const log = statSync(`${directory.locateModuleDatabase("teamrun")}-wal`).size;

    Assert.isTrue(log < ModuleDatabaseConnectionTests.SHORT_LOG_BYTES, String(log));
    Assert.areEqual(String.empty, output.text);
  }

  @TestMethod
  public async refusesABinaryValueAndAnyWorkOnceClosed(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);

    await Assert.throwsAsync(async () => connection.queryAsync(new SqlQuery("SELECT x'00' AS bytes")), DataException);
    await connection.closeAsync();

    Assert.isFalse(connection.isOpen);
    await Assert.throwsAsync(async () => connection.executeAsync(new SqlQuery("SELECT 1")), DataException);
    await Assert.throwsAsync(async () => connection.insertAsync(new SqlQuery("SELECT 1")), DataException);
    await Assert.throwsAsync(async () => connection.queryAsync(new SqlQuery("SELECT 1")), DataException);
  }

  @TestMethod
  public async aChatDeletedThroughTheModulesDatabaseLeavesNoneOfItsTextInTheFileAndGivesItsSpaceBack(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new StressChatSeeder(directory, new RecordingOutput()).seedAsync(200);
    const [chat] = (await SeededChat.readAsync(directory)).chats;
    Assert.isDefined(chat);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    const file = join(moduleFolder, Resources.formatDatabaseFileName("teamrun"));
    const log = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder, log,
      new UnpausedTimer());
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    const before = statSync(file).size;
    Assert.isTrue(readFileSync(file).includes("TURN-00001"));

    await new ChatsService(context).deleteAsync(new ChatIdParams(chat.id));
    await context.whenReclaimedAsync();

    const wal = `${file}-wal`;
    Assert.isFalse(readFileSync(file).includes("TURN-0"));
    Assert.isTrue(!existsSync(wal) || !readFileSync(wal).includes("TURN-0"));
    Assert.isTrue(statSync(file).size * 2 < before, `${statSync(file).size} of ${before} bytes`);
    Assert.areEqual("", log.text);
  }
  @TestMethod
  public async searchFindsTheRightMessagesAfterAVacuumOfADatabaseWhoseMessagesHaveGapsEvenWhenQueuedDuringItsTurnAndARewindRemovesTheirEntries(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new StressChatSeeder(directory, new RecordingOutput()).seedAsync(200);
    const seeded = await SeededChat.readAsync(directory);
    const [deleted] = seeded.chats;
    const [project] = seeded.projects;
    Assert.isDefined(deleted);
    Assert.isDefined(project);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    const file = join(moduleFolder, Resources.formatDatabaseFileName("teamrun"));
    const log = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder, log,
      new UnpausedTimer());
    const chats = new ChatsService(context);
    const messages = new MessagesService(context);
    const chat = await context.database.connection.runInTransactionAsync(async transaction => {
      const copy = await chats.createAsync(new ChatCreateParams(project.id, "Kept turns"), transaction);
      for (const message of seeded.messages.filter(t => t.chatId === deleted.id && t.sequence < 40))
        await messages.insertAsync(Message.fromJson({ ...message.toJson(), id: Guid.createVersion7().toString(), chatId: copy.id }), transaction);
      return copy;
    });
    const before = statSync(file).size;

    const queued: Promise<readonly string[]>[] = [];
    const run = SqlTransaction.prototype.executeAsync;
    const execute = mock.method(SqlTransaction.prototype, "executeAsync", async function (this: SqlTransaction, statement: SqlQuery) {
      if (statement.text === CoreResources.vacuumStatement && queued.length === 0)
        queued.push(chats.searchMessagesAsync(new ChatSearchParams("TURN-00017", 50)).then(t => t.hits.map(u => u.messageId)));
      return run.call(this, statement);
    });
    const query = mock.method(SqlTransaction.prototype, "queryAsync");

    await chats.deleteAsync(new ChatIdParams(deleted.id));
    const [gaps] = await context.database.connection.queryAsync(new SqlQuery("SELECT coalesce(max(rowid), 0) - count(*) AS count FROM messages"));
    await context.whenReclaimedAsync();
    const vacuums = execute.mock.calls.filter(t => t.arguments[0].text === CoreResources.vacuumStatement).length;
    const steps = query.mock.calls.filter(t => t.arguments[0].text.startsWith("PRAGMA incremental_vacuum(")).length;
    execute.mock.restore();
    query.mock.restore();
    const [during] = await Promise.all(queued);
    const late = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00017", 50));
    const early = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00005", 50));
    await chats.removeFromAsync(chat.id, Math.min(...late.hits.map(t => t.sequence)));
    const removed = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00017", 50));
    const kept = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00005", 50));
    const [edited] = kept.hits;
    Assert.isDefined(edited);
    const found = await messages.findAsync(edited.messageId);
    Assert.isNotNull(found);
    await messages.updateAsync(Message.fromJson(JSON.parse(JSON.stringify(found.toJson()).replaceAll("TURN-00005", "EDITED-00005"))));
    const renamed = await chats.searchMessagesAsync(new ChatSearchParams("EDITED-00005", 50));
    const left = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00005", 50));

    Assert.areEqual(1, vacuums);
    Assert.areEqual(0, steps);
    Assert.isTrue((gaps?.readInteger("count") ?? 0) > 0, String(gaps?.readInteger("count")));
    Assert.isTrue(statSync(file).size * 2 < before, `${statSync(file).size} of ${before} bytes`);
    Assert.isTrue(late.hits.length > 0 && early.hits.length > 0, `${late.hits.length} and ${early.hits.length} hits`);
    Assert.isTrue([...late.hits, ...early.hits].every(t => t.chatId === chat.id));
    Assert.areEqual(late.hits.map(t => t.messageId).join(","), during?.join(","));
    Assert.isTrue(late.hits.every(t => t.snippet.includes("TURN-00017")) && early.hits.every(t => t.snippet.includes("TURN-00005")));
    Assert.areEqual(0, removed.hits.length);
    Assert.areEqual(early.hits.map(t => t.messageId).join(","), kept.hits.map(t => t.messageId).join(","));
    Assert.areEqual(edited.messageId, renamed.hits.map(t => t.messageId).join(","));
    Assert.areEqual(kept.hits.slice(1).map(t => t.messageId).sort().join(","), left.hits.map(t => t.messageId).sort().join(","));
    Assert.areEqual("", log.text);
  }

  @TestMethod
  public async searchIsNotReadyWhileTheSearchIndexAVacuumOwedCannotBeMadeAgainAndFindsTheRightMessagesInTheSameSessionOnceTheReclaimMadeIt(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new StressChatSeeder(directory, new RecordingOutput()).seedAsync(200);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    const shifted = CoreResources.indexMessageText.replace("SELECT m.rowid,", "SELECT m.rowid + 1,");
    const log = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder, log,
      new UnpausedTimer());
    const connection = context.database.connection;
    await connection.runInTransactionAsync(async transaction => {
      await transaction.queryAsync(new SqlQuery(CoreResources.oweIndex));
      await transaction.executeAsync(new SqlQuery("DELETE FROM messageText"));
      await transaction.executeAsync(new SqlQuery(shifted));
    });
    const wrong = await connection.queryAsync(new SqlQuery(`SELECT count(*) AS count FROM messageText t JOIN messages m ON m.rowid = t.rowid
      WHERE t.text <> ${CoreResources.formatMessageText("m")}`));
    const execute = SqlTransaction.prototype.executeAsync;
    const failing = mock.method(SqlTransaction.prototype, "executeAsync", async function (this: SqlTransaction, statement: SqlQuery) {
      if (statement.text === CoreResources.clearMessageTextRange)
        throw new DataException("The disk is full.");
      return execute.call(this, statement);
    });
    const chats = new ChatsService(context);

    const refused = await Assert.throwsAsync(async () => chats.searchMessagesAsync(new ChatSearchParams("TURN-00017", 50)), Error);
    await context.whenReclaimedAsync();
    failing.mock.restore();
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    const differences = await ModuleDatabaseConnectionTests.differencesAsync(context, ["TURN-00017", "TURN-00005"]);
    const late = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00017", 50));
    const early = await chats.searchMessagesAsync(new ChatSearchParams("TURN-00005", 50));

    Assert.isTrue((wrong[0]?.readInteger("count") ?? 0) > 0);
    Assert.areEqual(CoreResources.searchNotReady, refused.message);
    Assert.areEqual("", differences.join("|"));
    Assert.isTrue(late.hits.length > 0 && early.hits.length > 0, `${late.hits.length} and ${early.hits.length} hits`);
    Assert.isFalse(late.hits.some(t => early.hits.some(e => e.messageId === t.messageId)));
    Assert.areEqual(0, (await connection.queryAsync(new SqlQuery(CoreResources.selectOwedReclaims))).length);
    Assert.areEqual([CoreResources.formatMessageTextNotRemade("DataException"), CoreResources.messageTextRemade].join(""), log.text);
  }

  @TestMethod
  public async searchesInNoldovaDesktopsThreadAndFindsWhatTheConnectionFinds(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new StressChatSeeder(directory, new RecordingOutput()).seedAsync(200);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder,
      new RecordingOutput(), new UnpausedTimer());
    const connection = new ConnectionReader(context);
    const plain = new ChatsService(context, null, null, connection);
    const threaded = new ChatsService(context, null, null, new ModuleDatabaseReader(database, connection));
    const words = ["TURN-00017", "turn", " the ", "th", "nowhere to be found"];
    const expected: string[] = [];
    for (const word of words)
      expected.push(JSON.stringify([(await plain.searchMessagesAsync(new ChatSearchParams(word, 50))).toJson(), (await plain.searchAsync(new ChatSearchParams(word, 50))).toJson()]));

    const own = mock.method(database, "readAll");
    const found: string[] = [];
    for (const word of words)
      found.push(JSON.stringify([(await threaded.searchMessagesAsync(new ChatSearchParams(word, 50))).toJson(), (await threaded.searchAsync(new ChatSearchParams(word, 50))).toJson()]));
    const statements = new Set(own.mock.calls.map(t => t.arguments[0]));
    own.mock.restore();

    Assert.areEqual(expected.join("\n"), found.join("\n"));
    for (const statement of [CoreResources.selectSearchStep, CoreResources.selectEdgeStep, CoreResources.selectPhraseStep, CoreResources.selectChatsMatching, CoreResources.selectChatsContaining])
      Assert.isFalse(statements.has(statement), statement);
    Assert.isTrue(statements.has(CoreResources.selectSearchHits));
  }

  private static async differencesAsync(context: DatabaseContext, texts: readonly string[]): Promise<readonly string[]> {
    const differences: string[] = [];
    for (const text of texts) {
      const found = (await new ChatsService(context).searchMessagesAsync(new ChatSearchParams(text, 50))).hits.map(t => t.messageId).sort().join(",");
      const rows = await context.database.connection.queryAsync(new SqlQuery(
        `SELECT m.id FROM messages m WHERE ${CoreResources.formatMessageText("m")} LIKE ?`, [`%${text}%`]));
      const expected = rows.map(t => t.readString("id")).sort().join(",");
      if (found !== expected)
        differences.push(`${text}: ${found} instead of ${expected}`);
    }
    return differences;
  }

  private static async giveTurnsAsync(): Promise<void> {
    for (let turn = 0; turn < ModuleDatabaseConnectionTests.CHANGES; turn++)
      await new Promise(resolve => setImmediate(resolve));
  }
}
