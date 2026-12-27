/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FreedOrganizationChatsMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { Chat, ChatResponder, OrganizationChat } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class FreedOrganizationChatsMigrationTests {
  private static readonly created: string = "2026-12-01T09:00:00.000Z";
  private static readonly updated: string = "2026-12-02T10:00:00.000Z";

  @TestMethod
  public async makesTheOrganizationChatsOfGoneTeammatesOrdinaryChatsInTheFolderTheyWorkedInAndLeavesEveryOtherChat(): Promise<void> {
    const at = MigrationCatalog.all.findIndex(t => t instanceof FreedOrganizationChatsMigration);
    const { updated } = FreedOrganizationChatsMigrationTests;
    const unfoldered = FreedOrganizationChatsMigrationTests.chat("c2", "gone", Resources.defaultOrganizationId);
    const foldered = FreedOrganizationChatsMigrationTests.chat("c5", "gone");
    const attached = FreedOrganizationChatsMigrationTests.chat("c6", "gone").withAttachedFolder("/work/own", updated);
    const projected = FreedOrganizationChatsMigrationTests.chat("c7", "gone", "studio", "p1");
    const others = [FreedOrganizationChatsMigrationTests.chat("c1", "t1"), FreedOrganizationChatsMigrationTests.chat("c3", null)];
    const chats = [others[0], unfoldered, others[1], foldered, attached, projected].filter(t => !Object.isUndefined(t));
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, MigrationCatalog.all.slice(0, at));
      const { connection, changeFeed } = legacy.database;
      await connection.executeAsync(new SqlQuery(Resources.insertTeammate, ["t1", "alice", "{}",
        FreedOrganizationChatsMigrationTests.created, FreedOrganizationChatsMigrationTests.updated]));
      await connection.executeAsync(new SqlQuery(Resources.insertOrganization, ["studio", JSON.stringify({ folder: "/work/studio" }),
        FreedOrganizationChatsMigrationTests.created, updated]));
      for (const chat of chats) {
        const json = JSON.stringify(chat.toJson());
        await connection.executeAsync(new SqlQuery(Resources.insertChat, [chat.id, null, json, chat.createdAt, chat.updatedAt]));
        await changeFeed.appendAsync("Chat", chat.id, ChangeOperation.Update, json);
      }
      await changeFeed.appendAsync("Chat", "c4", ChangeOperation.Update, "not json");
      await changeFeed.appendAsync("Message", "m1", ChangeOperation.Insert, JSON.stringify({ organizationChat: { teammateId: "gone" } }));
    }
    await using current = await LegacyDatabaseContext.openAsync(directory.path, MigrationCatalog.all.slice(0, at + 1));
    const rows = await current.database.connection.queryAsync(new SqlQuery("SELECT json, updatedAt FROM chats ORDER BY id"));
    const changes = await current.database.changeFeed.readAfterAsync(0);
    const expected = [others[0], unfoldered.withoutOrganizationChat(), others[1],
      foldered.withAttachedFolder("/work/studio", updated).withoutOrganizationChat(),
      attached.withoutOrganizationChat(), projected.withoutOrganizationChat()].map(t => JSON.stringify(t?.toJson())).join("\n");
    const read = (json: string): string => JSON.stringify(Chat.fromJson(JsonReader.parse(json).toJson()).toJson());

    Assert.isTrue(new FreedOrganizationChatsMigration().id > Resources.spaceMovesMigrationId);
    Assert.areEqual(expected, rows.map(t => read(t.readString("json"))).join("\n"));
    Assert.areEqual(FreedOrganizationChatsMigrationTests.updated, [...new Set(rows.map(t => t.readString("updatedAt")))].join(","));
    Assert.areEqual(expected, changes.filter(t => t.entity === "Chat" && t.entityId !== "c4").map(t => read(t.payload)).join("\n"));
    Assert.areEqual("not json", changes.filter(t => t.entityId === "c4").map(t => t.payload).join(""));
    Assert.areEqual(JSON.stringify({ organizationChat: { teammateId: "gone" } }), changes.filter(t => t.entity === "Message").map(t => t.payload).join(""));
  }

  private static chat(id: string, teammateId: string | null, organizationId: string = "studio", projectId: string | null = null): Chat {
    return new Chat(id, projectId, "Chat", FreedOrganizationChatsMigrationTests.created, FreedOrganizationChatsMigrationTests.updated, false, null,
      Object.isNull(teammateId) ? null : new ChatResponder(teammateId), false, null, false, [], false, false, null,
      Object.isNull(teammateId) ? null : new OrganizationChat(organizationId, teammateId));
  }
}
