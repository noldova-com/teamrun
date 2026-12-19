/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AccountLimitsMigration, LimitPoolsMigration, SustainAttemptReasonsMigration, SustainAttemptsMigration } from "@noldova/teamrun.core";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class LimitPoolsMigrationTests {
  @TestMethod
  public async keepsEachLimitForItsWholeAccountAndStartsTheAttemptsAnewBothKeyedByPool(): Promise<void> {
    const migration = new LimitPoolsMigration();
    Assert.areEqual("20261219000000_LimitPools", migration.id);
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    const run = async (builder: MigrationBuilder): Promise<void> => {
      for (const operation of builder.toOperations())
        await connection.executeAsync(new SqlQuery(operation.render(new SQLiteDialect())));
    };
    await connection.executeAsync(new SqlQuery("DROP TABLE accountLimits"));
    await connection.executeAsync(new SqlQuery("DROP TABLE sustainAttempts"));
    const before = new MigrationBuilder();
    new AccountLimitsMigration().apply(before);
    new SustainAttemptsMigration().apply(before);
    new SustainAttemptReasonsMigration().apply(before);
    await run(before);
    await connection.executeAsync(new SqlQuery("INSERT INTO accountLimits (providerId, seenAt, resetsAt) VALUES ('p', 's', 'r'), ('q', 's', NULL)"));
    await connection.executeAsync(new SqlQuery("INSERT INTO sustainAttempts (chainId, teammateId, providerId, chatId) VALUES ('c', 't', 'p', ?)", [chat.id]));

    const builder = new MigrationBuilder();
    migration.apply(builder);
    await run(builder);
    await connection.executeAsync(new SqlQuery("INSERT INTO accountLimits (providerId, pool, seenAt, resetsAt) VALUES ('p', 'gemini', 's', NULL)"));
    const limits = (await connection.queryAsync(new SqlQuery("SELECT providerId, pool, resetsAt FROM accountLimits ORDER BY providerId, pool")))
      .map(t => `${t.readString("providerId")}:${t.readString("pool")}:${t.readNullableString("resetsAt")}`);
    const attempts = await connection.queryAsync(new SqlQuery("SELECT COUNT(*) AS n FROM sustainAttempts"));

    Assert.areEqual("p::r,p:gemini:null,q::null", limits.join(","));
    Assert.areEqual(0, attempts[0]?.readInteger("n"));
    await Assert.throwsAsync(() => connection.executeAsync(new SqlQuery("INSERT INTO accountLimits (providerId, pool, seenAt, resetsAt) VALUES ('p', 'gemini', 's', NULL)")), Error);
  }
}
