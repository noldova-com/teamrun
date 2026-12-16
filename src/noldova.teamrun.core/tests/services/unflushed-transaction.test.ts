/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, UnflushedTransaction } from "@noldova/teamrun.core";

import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";

@TestClass
export class UnflushedTransactionTests {
  private static readonly LEVEL: SqlQuery = new SqlQuery("SELECT synchronous AS count FROM pragma_synchronous");
  private static readonly NORMAL: number = 1;
  private static readonly FULL: number = 2;

  @TestMethod
  public async commitsWithoutAFlushWhileASaveThatWaitsForItsTurnIsFlushed(): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();
    const saves: Promise<unknown>[] = [];
    let before = 0;

    const level = await UnflushedTransaction.runAsync(host.connection, async t => {
      before = await UnflushedTransactionTests.readLevelAsync(t);
      saves.push(host.connection.runInTransactionAsync(async save => {
        const own = await UnflushedTransactionTests.readLevelAsync(save);
        await UnflushedTransactionTests.addAsync(save, `flushed at ${own}`);
      }));
      await UnflushedTransactionTests.addAsync(t, "step");
      return await UnflushedTransactionTests.readLevelAsync(t);
    });
    await Promise.all(saves);

    Assert.areEqual(UnflushedTransactionTests.NORMAL, before);
    Assert.areEqual(UnflushedTransactionTests.NORMAL, level);
    Assert.areEqual(`step,flushed at ${UnflushedTransactionTests.FULL}`, await UnflushedTransactionTests.readNamesAsync(host));
  }

  @TestMethod
  @TestData("The step fails.")
  @TestData("The database rolled it back.")
  @TestData("Its commit fails.")
  public async flushesTheNextSaveAfterAFailureAndKeepsNothingOfTheStep(way: string): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();

    const failure = await Assert.throwsAsync(() => UnflushedTransaction.runAsync(host.connection, async t => {
      await UnflushedTransactionTests.addAsync(t, "step");
      if (way === "The database rolled it back.")
        await t.executeAsync(new SqlQuery("ROLLBACK"));
      if (way !== "Its commit fails.")
        throw new Error(way);
      await t.executeAsync(new SqlQuery("INSERT INTO steps (name, parent) VALUES ('orphan', 'none')"));
    }), Error);
    const level = await host.connection.runInTransactionAsync(async t => {
      await UnflushedTransactionTests.addAsync(t, "save");
      return await UnflushedTransactionTests.readLevelAsync(t);
    });

    Assert.isTrue(way === "Its commit fails." ? failure.message.includes("FOREIGN KEY") : failure.message === way, failure.message);
    Assert.areEqual(UnflushedTransactionTests.FULL, level);
    Assert.areEqual("save", await UnflushedTransactionTests.readNamesAsync(host));
  }

  @TestMethod
  public async keepsNothingOfAStepWhoseFailedStatementItCaught(): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();

    const failure = await Assert.throwsAsync(() => UnflushedTransaction.runAsync(host.connection, async t => {
      await UnflushedTransactionTests.addAsync(t, "step");
      await Assert.throwsAsync(() => UnflushedTransactionTests.addAsync(t, "step"), Error);
      await UnflushedTransactionTests.addAsync(t, "after");
    }), Error);
    const level = await host.connection.runInTransactionAsync(async t => {
      await UnflushedTransactionTests.addAsync(t, "save");
      return await UnflushedTransactionTests.readLevelAsync(t);
    });

    Assert.areEqual(Resources.unflushedStepFailed, failure.message);
    Assert.areEqual(UnflushedTransactionTests.FULL, level);
    Assert.areEqual("save", await UnflushedTransactionTests.readNamesAsync(host));
  }

  @TestMethod
  public async aPowerLossNeverKeepsASaveWithoutEveryStepBeforeIt(): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();
    await host.connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
    await UnflushedTransaction.runAsync(host.connection, t => UnflushedTransactionTests.addAsync(t, "first"));
    await UnflushedTransaction.runAsync(host.connection, t => UnflushedTransactionTests.addAsync(t, "second"));
    await host.connection.runInTransactionAsync(t => UnflushedTransactionTests.addAsync(t, "save"));
    const frames = host.countLogFrames();
    const left = new Set<string>();

    for (let frame = 0; frame < frames; frame++) {
      await using after = await host.openCopyAsync(frame);
      left.add(await UnflushedTransactionTests.readNamesAsync(after));
    }
    await using whole = await host.openCopyAsync();

    Assert.areEqual(["", "first", "first,second"].join("|"), [...left].join("|"));
    Assert.areEqual("first,second,save", await UnflushedTransactionTests.readNamesAsync(whole));
  }

  private static async createAsync(): Promise<MessageChangeHost> {
    const host = await MessageChangeHost.createAsync();
    await host.connection.executeAsync(new SqlQuery("CREATE TABLE steps (name TEXT PRIMARY KEY, parent TEXT REFERENCES steps (name) DEFERRABLE INITIALLY DEFERRED)"));
    return host;
  }

  private static async addAsync(transaction: SqlTransaction, name: string): Promise<void> {
    await transaction.executeAsync(new SqlQuery("INSERT INTO steps (name) VALUES (?)", [name]));
  }

  private static async readLevelAsync(transaction: SqlTransaction): Promise<number> {
    return (await transaction.queryAsync(UnflushedTransactionTests.LEVEL))[0]?.readInteger(Resources.countColumn) ?? 0;
  }

  private static async readNamesAsync(host: MessageChangeHost): Promise<string> {
    return (await host.connection.queryAsync(new SqlQuery("SELECT name FROM steps ORDER BY rowid"))).map(t => t.readString("name")).join();
  }
}
