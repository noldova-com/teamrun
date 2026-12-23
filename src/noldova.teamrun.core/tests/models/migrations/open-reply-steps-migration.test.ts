/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MigrationCatalog, OpenReplyStepsMigration, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class OpenReplyStepsMigrationTests {
  @TestMethod
  public createsOneTableAfterTheHistoryIndexes(): void {
    const migration = new OpenReplyStepsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261214110000_OpenReplySteps", migration.id);
    Assert.isTrue(migration.id > Resources.historyIndexesMigrationId);
    Assert.areEqual(1, builder.toOperations().length);
  }

  @TestMethod
  public async upgradesADatabaseWithARunningReplyLeavingTheReplyAsItIsAndItsTableEmpty(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const json = "{\"details\":[{\"sequence\":0}],\"status\":\"Running\"}";
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof OpenReplyStepsMigration)));
      const connection = legacy.database.connection;
      await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
      await connection.executeAsync(new SqlQuery(
        "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES ('m1', 'c1', 0, 'Running', ?, 't', 't')", [json]));
    }

    await using current = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual(json, await OpenReply.readStoredAsync(current, "m1"));
    Assert.areEqual("", await OpenReply.readRowsAsync(current));
  }
}
