/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { UnflushedTransaction } from "@noldova/teamrun.core";

import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";

@TestClass
export class UnflushedTransactionTests {
  @TestMethod
  public async marksItsOwnTransactionAndNoOther(): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();

    const own = await UnflushedTransaction.runAsync(host.connection, async t => {
      await UnflushedTransactionTests.addAsync(t, "step");
      return UnflushedTransaction.isMarked(t);
    });
    const [before, after] = await host.connection.runInTransactionAsync(async t => {
      const isMarked = UnflushedTransaction.isMarked(t);
      UnflushedTransaction.mark(t);
      return [isMarked, UnflushedTransaction.isMarked(t)];
    });

    Assert.isTrue(own);
    Assert.areEqual(false, before);
    Assert.areEqual(true, after);
    Assert.areEqual("step", await UnflushedTransactionTests.readNamesAsync(host));
  }

  @TestMethod
  public async keepsNothingOfAStepThatFails(): Promise<void> {
    await using host = await UnflushedTransactionTests.createAsync();

    const failure = await Assert.throwsAsync(() => UnflushedTransaction.runAsync(host.connection, async t => {
      await UnflushedTransactionTests.addAsync(t, "step");
      throw new Error("The step fails.");
    }), Error);

    Assert.areEqual("The step fails.", failure.message);
    Assert.areEqual("", await UnflushedTransactionTests.readNamesAsync(host));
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
    await host.connection.executeAsync(new SqlQuery("CREATE TABLE steps (name TEXT PRIMARY KEY)"));
    return host;
  }

  private static async addAsync(transaction: SqlTransaction, name: string): Promise<void> {
    await transaction.executeAsync(new SqlQuery("INSERT INTO steps (name) VALUES (?)", [name]));
  }

  private static async readNamesAsync(host: MessageChangeHost): Promise<string> {
    return (await host.connection.queryAsync(new SqlQuery("SELECT name FROM steps ORDER BY rowid"))).map(t => t.readString("name")).join();
  }
}
