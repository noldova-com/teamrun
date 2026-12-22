/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation } from "@noldova/context.data";
import { MigrationBuilder, type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MigrationCatalog, OrganizationChatTitlesMigration, Resources } from "@noldova/teamrun.core";
import { Chat, Harness, OrganizationChat, Teammate } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class OrganizationChatTitlesMigrationTests {
  private static readonly created: string = "2026-12-01T09:00:00.000Z";
  private static readonly updated: string = "2026-12-02T10:00:00.000Z";

  @TestMethod
  public titlesEachOrganizationChatAfterItsTeammatesNameInTheChatsAndTheChangeFeed(): void {
    const migration = new OrganizationChatTitlesMigration();
    Assert.areEqual("20261211020000_OrganizationChatTitles", migration.id);
    Assert.isTrue(migration.id > Resources.replyPanelIndexesMigrationId);
    const builder = new MigrationBuilder();
    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual([Resources.matchOrganizationChatTitles, Resources.matchOrganizationChatTitlesInChanges].join("\n"), statements.join("\n"));
  }

  @TestMethod
  public async retitlesAnOrganizationChatLeftWithARenamedTeammatesOldNameAndKeepsAChosenTitleAGoneTeammatesChatAndEveryOtherChat(): Promise<void> {
    const ada = new Teammate("t1", "Adele", null, "p1", Harness.Provider, "opus", "high", "t", "t");
    const bob = new Teammate("t2", "Robert", null, "p1", Harness.Provider, "opus", "high", "t", "t");
    const stale = OrganizationChatTitlesMigrationTests.chat("c1", "Organization · Ada", false, "t1");
    const chosen = OrganizationChatTitlesMigrationTests.chat("c2", "Bob's desk", true, "t2");
    const plain = OrganizationChatTitlesMigrationTests.chat("c3", "Organization · Ada", false, null);
    const orphan = OrganizationChatTitlesMigrationTests.chat("c4", "Organization · Carol", false, "t3");
    using directory = new TemporaryDataDirectory();
    {
      const before = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof OrganizationChatTitlesMigration));
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, before);
      const connection = legacy.database.connection;
      for (const teammate of [ada, bob])
        await OrganizationChatTitlesMigrationTests.executeAsync(connection, "INSERT INTO teammates (id, name, json, createdAt, updatedAt) VALUES (?, ?, ?, 't', 't')",
          [teammate.id, teammate.name.toLowerCase(), JSON.stringify(teammate.toJson())]);
      for (const chat of [stale, chosen, plain, orphan])
        await OrganizationChatTitlesMigrationTests.executeAsync(connection, Resources.insertChat,
          [chat.id, null, JSON.stringify(chat.toJson()), OrganizationChatTitlesMigrationTests.created, OrganizationChatTitlesMigrationTests.updated]);
      for (const chat of [stale, chosen, plain, orphan])
        await legacy.database.changeFeed.appendAsync("Chat", chat.id, ChangeOperation.Update, JSON.stringify(chat.toJson()));
      await legacy.database.changeFeed.appendAsync("Chat", "c5", ChangeOperation.Update, "not json");
      await legacy.database.changeFeed.appendAsync("Message", "m1", ChangeOperation.Insert, JSON.stringify({ title: "Organization · Ada" }));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const rows = await current.database.connection.queryAsync(new SqlQuery("SELECT json, updatedAt FROM chats ORDER BY id"));
    const chats = rows.map(t => Chat.fromJson(JsonReader.parse(t.readString("json")).toJson()));
    const changes = await current.database.changeFeed.readAfterAsync(0);

    Assert.areEqual(MigrationCatalog.all.length, (await current.database.getAppliedMigrationsAsync()).length);
    Assert.areEqual("Organization · Adele|Bob's desk|Organization · Ada|Organization · Carol", chats.map(t => t.title).join("|"));
    Assert.areEqual(OrganizationChatTitlesMigrationTests.updated, [...new Set(rows.map(t => t.readString("updatedAt")))].join(","));
    Assert.areEqual("Organization · Adele|Bob's desk|Organization · Ada|Organization · Carol", changes.filter(t => t.entity === "Chat" && t.entityId !== "c5")
      .map(t => Chat.fromJson(JsonReader.parse(t.payload).toJson()).title).join("|"));
    Assert.areEqual("not json", changes.filter(t => t.entityId === "c5").map(t => t.payload).join(""));
    Assert.areEqual(JSON.stringify({ title: "Organization · Ada" }), changes.filter(t => t.entity === "Message").map(t => t.payload).join(""));
  }

  private static chat(id: string, title: string, titleChosen: boolean, teammateId: string | null): Chat {
    const created = OrganizationChatTitlesMigrationTests.created;
    const updated = OrganizationChatTitlesMigrationTests.updated;
    const organizationChat = Object.isNull(teammateId) ? null : new OrganizationChat(Resources.defaultOrganizationId, teammateId);
    return new Chat(id, null, title, created, updated, false, null, null, false, null, false, [], false, titleChosen, null, organizationChat);
  }

  private static async executeAsync(connection: SqlConnection, statement: string, parameters: readonly (string | null)[]): Promise<number> {
    return connection.executeAsync(new SqlQuery(statement, parameters));
  }
}
