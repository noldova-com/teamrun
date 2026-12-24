/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatabaseContext } from "@noldova/teamrun.core";

import { OpenDatabaseCalls } from "./open-database-calls.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

@TestClass
export class OpenDatabaseCallsTests {
  private static readonly NONE: string = "no database call is open";

  @TestMethod
  public async nameATransactionThatStandsStillAndEveryCallBehindIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const { connection } = context.database;
    const calls = new OpenDatabaseCalls(connection);
    const begun = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();

    const holding = connection.runInTransactionAsync(async transaction => {
      await transaction.queryAsync(new SqlQuery("SELECT 1"));
      begun.resolve();
      await gate.promise;
    });
    const read = connection.queryAsync(new SqlQuery("SELECT\n  2"));
    const next = connection.runInTransactionAsync(() => Promise.resolve());
    await begun.promise;
    const during = calls.describe();
    gate.resolve();
    await Promise.all([holding, read, next]);

    Assert.areEqual("open database calls: transaction (begun, no statement runs); SELECT 2; transaction (not begun)", during);
    Assert.areEqual(OpenDatabaseCallsTests.NONE, calls.describe());
  }

  @TestMethod
  public async nameTheStatementsThatATransactionRuns(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const { connection } = context.database;
    const calls = new OpenDatabaseCalls(connection);

    const during = await connection.runInTransactionAsync(async transaction => {
      const statements = [transaction.queryAsync(new SqlQuery("SELECT 1")), transaction.queryAsync(new SqlQuery("SELECT 2"))];
      const described = calls.describe();
      await Promise.all(statements);
      return described;
    });

    Assert.areEqual("open database calls: transaction (running SELECT 1, SELECT 2)", during);
    Assert.areEqual(OpenDatabaseCallsTests.NONE, calls.describe());
  }

  @TestMethod
  public async forgetACallThatFailed(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const { connection } = context.database;
    const calls = new OpenDatabaseCalls(connection);

    const failing = connection.runInTransactionAsync(() => Promise.reject(new RangeError("No room.")));
    const error = await Assert.throwsAsync(() => failing, RangeError);

    Assert.areEqual("No room.", error.message);
    Assert.areEqual(OpenDatabaseCallsTests.NONE, calls.describe());
  }
}
