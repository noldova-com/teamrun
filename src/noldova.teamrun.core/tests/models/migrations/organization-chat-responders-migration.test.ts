/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation } from "@noldova/context.data";
import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MigrationCatalog, OrganizationChatRespondersMigration, Resources } from "@noldova/teamrun.core";
import { Chat, ChatResponder, OrganizationChat, RequestedSettings } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class OrganizationChatRespondersMigrationTests {
  private static readonly created: string = "2026-12-01T09:00:00.000Z";
  private static readonly updated: string = "2026-12-02T10:00:00.000Z";

  @TestMethod
  public repairsTheChatsAndTheChangeFeed(): void {
    const migration = new OrganizationChatRespondersMigration();
    Assert.areEqual("20261225190000_OrganizationChatResponders", migration.id);
    Assert.isTrue(migration.id > Resources.notPutBackMigrationId);
    const builder = new MigrationBuilder();
    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual([Resources.giveOrganizationChatsTheirTeammate, Resources.giveOrganizationChatsTheirTeammateInChanges].join("\n"),
      statements.join("\n"));
  }

  @TestMethod
  public async givesAnOrganizationChatWithAnotherResponderOrNoneItsOwnTeammateAndLeavesEveryOtherChat(): Promise<void> {
    const byDefault = new ChatResponder(null, new RequestedSettings("codex", "gpt-5", "high"), "p1");
    const earlier = new ChatResponder(null, new RequestedSettings("claude", "opus", null), "p2");
    const chats = [
      OrganizationChatRespondersMigrationTests.chat("c1", byDefault, "t1"),
      OrganizationChatRespondersMigrationTests.chat("c2", null, "t2"),
      OrganizationChatRespondersMigrationTests.chat("c3", new ChatResponder("t1"), "t2"),
      OrganizationChatRespondersMigrationTests.chat("c4", new ChatResponder("t1"), "t1"),
      OrganizationChatRespondersMigrationTests.chat("c5", byDefault, null),
      OrganizationChatRespondersMigrationTests.chat("c6", null, null),
      OrganizationChatRespondersMigrationTests.chat("c8", earlier, "t2").withResponder(new ChatResponder("t1"))
    ];
    using directory = new TemporaryDataDirectory();
    {
      const before = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof OrganizationChatRespondersMigration));
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, before);
      for (const chat of chats) {
        await legacy.database.connection.executeAsync(new SqlQuery(Resources.insertChat, [chat.id, null, JSON.stringify(chat.toJson()),
          OrganizationChatRespondersMigrationTests.created, OrganizationChatRespondersMigrationTests.updated]));
        await legacy.database.changeFeed.appendAsync("Chat", chat.id, ChangeOperation.Update, JSON.stringify(chat.toJson()));
      }
      await legacy.database.changeFeed.appendAsync("Chat", "c7", ChangeOperation.Update, "not json");
      await legacy.database.changeFeed.appendAsync("Message", "m1", ChangeOperation.Insert, JSON.stringify({ organizationChat: { teammateId: "t1" } }));
    }
    await using current = await LegacyDatabaseContext.openAsync(directory.path,
      MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof OrganizationChatRespondersMigration) + 1));
    const rows = await current.database.connection.queryAsync(new SqlQuery("SELECT json, updatedAt FROM chats ORDER BY id"));
    const changes = await current.database.changeFeed.readAfterAsync(0);
    const repaired = [new ChatResponder("t1"), new ChatResponder("t2"), new ChatResponder("t2"), new ChatResponder("t1"),
      byDefault, null, new ChatResponder("t2")];
    const expected = chats.map((t, index) => JSON.stringify(t.withResponder(repaired[index] ?? null).toJson())).join("\n");
    const read = (json: string): string => JSON.stringify(Chat.fromJson(JsonReader.parse(json).toJson()).toJson());

    Assert.areEqual([byDefault, null, null, null, null, null, earlier].map(t => JSON.stringify(t?.toJson() ?? null)).join("\n"),
      rows.map(t => JSON.stringify(Chat.fromJson(JsonReader.parse(t.readString("json")).toJson()).defaultResponder?.toJson() ?? null)).join("\n"));
    Assert.areEqual(expected, rows.map(t => read(t.readString("json"))).join("\n"));
    Assert.areEqual(OrganizationChatRespondersMigrationTests.updated, [...new Set(rows.map(t => t.readString("updatedAt")))].join(","));
    Assert.areEqual(expected, changes.filter(t => t.entity === "Chat" && t.entityId !== "c7").map(t => read(t.payload)).join("\n"));
    Assert.areEqual("not json", changes.filter(t => t.entityId === "c7").map(t => t.payload).join(""));
    Assert.areEqual(JSON.stringify({ organizationChat: { teammateId: "t1" } }), changes.filter(t => t.entity === "Message").map(t => t.payload).join(""));
  }

  private static chat(id: string, responder: ChatResponder | null, teammateId: string | null): Chat {
    const organizationChat = Object.isNull(teammateId) ? null : new OrganizationChat(Resources.defaultOrganizationId, teammateId);
    return new Chat(id, null, "Chat", OrganizationChatRespondersMigrationTests.created, OrganizationChatRespondersMigrationTests.updated, false, null, responder,
      false, null, false, [], false, false, null, organizationChat);
  }
}
