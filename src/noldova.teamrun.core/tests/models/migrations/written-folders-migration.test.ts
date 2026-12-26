/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MigrationCatalog, Resources, WrittenFoldersMigration } from "@noldova/teamrun.core";
import { MessageStatus } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";
import { ToldReplies } from "../../fixtures/told-replies.fixture.js";

@TestClass
export class WrittenFoldersMigrationTests {
  @TestMethod
  public async leavesTheFoldersOfOlderRepliesOpenUntilTheyAreAskedFor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [ToldReplies.changed]));
    const dropped = Resources.addWrittenFolders.replace("ADD COLUMN writtenFolders TEXT", "DROP COLUMN writtenFolders");
    await connection.runInTransactionAsync(async t => {
      for (const statement of [dropped, Resources.addWrittenFolders])
        await t.executeAsync(new SqlQuery(statement));
    });

    const before = await StoredFacts.readFoldersAsync(connection);
    const { folders } = await host.messages.listWrittenFoldersAsync(chat.id, null);

    Assert.areEqual("20261224040000_WrittenFolders", new WrittenFoldersMigration().id);
    Assert.isTrue(MigrationCatalog.all.some(t => t instanceof WrittenFoldersMigration));
    Assert.areEqual("r1 -", before);
    Assert.areEqual(project.rootPath, folders.join());
    Assert.areEqual("r1 [\".\"]", await StoredFacts.readFoldersAsync(connection));
  }
}
