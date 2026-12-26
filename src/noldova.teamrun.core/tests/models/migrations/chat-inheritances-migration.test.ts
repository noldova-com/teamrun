/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation, DataException } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatInheritancesMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { Chat, ForkedSession, RequestedSettings } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ChatInheritancesMigrationTests {
  private static readonly created: string = "2026-12-01T09:00:00.000Z";
  private static readonly settings: JsonObject = new RequestedSettings("codex", "gpt-5", "high", null, "auto").toJson();
  private static readonly fork: JsonObject = new ForkedSession("codex", "p1", "thread-2").toJson();

  @TestMethod
  public comesAfterTheOrganizationChatsTeammates(): void {
    const migration = new ChatInheritancesMigration();

    Assert.areEqual("20261226090000_ChatInheritances", migration.id);
    Assert.isTrue(migration.id > Resources.organizationChatRespondersMigrationId);
  }

  @TestMethod
  public async leavesEachChatOfTheDefaultWhatItHadThereAndClearsItInEveryOtherChat(): Promise<void> {
    const settings = ChatInheritancesMigrationTests.settings;
    const byDefault = { teammateId: null, requested: settings, providerId: "p1" };
    const byTeammate = { teammateId: "t1", requested: null, providerId: null };
    const chats: readonly JsonObject[] = [
      ChatInheritancesMigrationTests.chat("c1", { responder: byDefault, sessionReset: true, approvedResponderPlan: true }),
      ChatInheritancesMigrationTests.chat("c2", { responder: null, defaultResponder: byDefault, forkedSession: ChatInheritancesMigrationTests.fork }),
      ChatInheritancesMigrationTests.chat("c3", { responder: null }),
      ChatInheritancesMigrationTests.chat("c4", { responder: byTeammate, defaultResponder: byDefault, sessionReset: true, approvedResponderPlan: true }),
      ChatInheritancesMigrationTests.chat("c5", { responder: byTeammate, organizationChat: { organizationId: "my-organization", teammateId: "t1" } })
    ];
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      for (const chat of chats) {
        await ChatInheritancesMigrationTests.addChatAsync(legacy, chat, ChatInheritancesMigrationTests.created);
        await legacy.database.changeFeed.appendAsync("Chat", String(chat["id"]), ChangeOperation.Update, JSON.stringify(chat));
      }
      await legacy.database.changeFeed.appendAsync("Chat", "c9", ChangeOperation.Update, "not json");
      await legacy.database.changeFeed.appendAsync("Message", "m1", ChangeOperation.Insert, JSON.stringify({ sessionReset: true }));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const rows = (await current.database.connection.queryAsync(new SqlQuery("SELECT json FROM chats ORDER BY id"))).map(t => t.readString("json"));
    const changes = await current.database.changeFeed.readAfterAsync(0);
    const none = { requested: null, providerId: null, sessionReset: false, forkedSession: null, planApproved: false };

    Assert.areEqual([
      { ...none, requested: settings, providerId: "p1", sessionReset: true, planApproved: true },
      { ...none, requested: settings, providerId: "p1", forkedSession: ChatInheritancesMigrationTests.fork }, none, null, null
    ].map(t => JSON.stringify(t)).join("\n"), rows.map(t => JSON.stringify(ChatInheritancesMigrationTests.read(t).inheritance?.toJson() ?? null)).join("\n"));
    Assert.areEqual("none,none,none,t1,t1", rows.map(t => ChatInheritancesMigrationTests.read(t).responder?.teammateId ?? "none").join());
    Assert.areEqual(String.empty, ["defaultResponder", "sessionReset", "forkedSession", "approvedResponderPlan"]
      .filter(name => rows.some(t => JsonReader.parse(t).hasField(name))).join());
    Assert.areEqual(rows.join("\n"), changes.filter(t => t.entity === "Chat" && t.entityId !== "c9").map(t => t.payload).join("\n"));
    Assert.areEqual("not json", changes.filter(t => t.entityId === "c9").map(t => t.payload).join());
    Assert.areEqual(JSON.stringify({ sessionReset: true }), changes.filter(t => t.entity === "Message").map(t => t.payload).join());
  }

  @TestMethod
  public async givesTheDefaultsFlagsAndRemindersToTheTeammateOfTheirChat(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      await ChatInheritancesMigrationTests.addChatAsync(legacy, ChatInheritancesMigrationTests.chat("c1", { responder: { teammateId: "t1" } }), "2026-12-02");
      await ChatInheritancesMigrationTests.addChatAsync(legacy, ChatInheritancesMigrationTests.chat("c2", { responder: null }), "2026-12-02");
      for (const [id, chatId, teammateId] of [["a", "c1", null], ["b", "c1", "t2"], ["c", "c2", null]]) {
        const json = JSON.stringify({ id, teammateId });
        await legacy.database.connection.executeAsync(new SqlQuery(Resources.insertPersonFlag, [String(id), String(chatId), "m1", json]));
        await legacy.database.connection.executeAsync(new SqlQuery(Resources.insertSessionReminder, [String(id), String(chatId), teammateId ?? null, json, "2026-12-02"]));
      }
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const flags = await current.database.connection.queryAsync(new SqlQuery("SELECT json FROM personFlags ORDER BY id"));
    const reminders = await current.database.connection.queryAsync(new SqlQuery("SELECT json, coalesce(teammateId, 'none') AS teammate FROM sessionReminders ORDER BY id"));
    const expected = [["a", "t1"], ["b", "t2"], ["c", null]].map(([id, teammateId]) => JSON.stringify({ id, teammateId })).join();

    Assert.areEqual(expected, flags.map(t => t.readString("json")).join());
    Assert.areEqual(expected, reminders.map(t => t.readString("json")).join());
    Assert.areEqual("t1,t2,none", reminders.map(t => t.readString("teammate")).join());
  }

  @TestMethod
  public async keepsTheTeammatesInTheOrderOfTheirLastUse(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      for (const [index, id] of ["older", "newer", "replied", "earlier", "latest", "first"].entries())
        await legacy.database.connection.executeAsync(new SqlQuery(Resources.insertTeammate, [id, id, "{}", `2026-11-0${index + 1}`, "2026-12-01"]));
      for (const [id, teammateId, updatedAt] of [["c1", "earlier", "2026-12-03"], ["c2", "latest", "2026-12-04"], ["c3", "earlier", "2026-12-01"], ["c4", "gone", "2026-12-09"]])
        await ChatInheritancesMigrationTests.addChatAsync(legacy, ChatInheritancesMigrationTests.chat(String(id), { responder: { teammateId: String(teammateId) } }), String(updatedAt));
      await legacy.database.connection.executeAsync(new SqlQuery("INSERT INTO messageFacts (messageId, chatId, sequence, teammateId, endedAt, isFinished, hasUsage, "
        + "hasAttachments, hasPlan, hasSubAgent, hasRunningSubAgent, hasWrites) VALUES ('m1', 'c1', 1, 'replied', '2026-12-05', 1, 0, 0, 0, 0, 0, 0)"));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const rows = await current.database.connection.queryAsync(new SqlQuery(Resources.selectPreference, [Resources.usedTeammatesPreference]));

    Assert.areEqual(JSON.stringify(["latest", "earlier", "replied", "first", "newer", "older"]), rows.map(t => t.readString("json")).join());
  }

  @TestMethod
  public async dropsTheDefaultTeammateAndTheMessageBoxsLastChoiceAndKeepsEveryOtherPreference(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      for (const name of ["defaultTeammate", "composerDefault", Resources.projectsLayoutPreference])
        await legacy.database.connection.executeAsync(new SqlQuery(Resources.upsertPreference, [name, "{}", "2026-12-01"]));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const rows = await current.database.connection.queryAsync(new SqlQuery("SELECT name FROM preferences ORDER BY name"));

    Assert.areEqual([Resources.projectsLayoutPreference, Resources.usedTeammatesPreference].join(), rows.map(t => t.readString("name")).join());
  }

  @TestMethod
  public async leavesTheDatabaseAsItWasWhenItsLastStepFailsAndDoesItAllTheNextTime(): Promise<void> {
    const rows = "SELECT json FROM chats UNION ALL SELECT name FROM preferences UNION ALL SELECT json FROM sessionReminders";
    const chat = ChatInheritancesMigrationTests.chat("c1", { responder: { teammateId: "t1" }, sessionReset: true });
    const reminder = JSON.stringify({ id: "a", teammateId: null });
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      const connection = legacy.database.connection;
      await ChatInheritancesMigrationTests.addChatAsync(legacy, chat, "2026-12-02");
      await connection.executeAsync(new SqlQuery(Resources.insertSessionReminder, ["a", "c1", null, reminder, "2026-12-02"]));
      await connection.executeAsync(new SqlQuery(Resources.upsertPreference, ["defaultTeammate", "{}", "2026-12-01"]));
      await connection.executeAsync(new SqlQuery("CREATE TRIGGER refused BEFORE DELETE ON preferences BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"));
    }
    const refusal = await Assert.throwsAsync(() => TestDatabase.migrateAsync(directory.path), DataException);
    let left: readonly string[];
    {
      await using legacy = await ChatInheritancesMigrationTests.openLegacyAsync(directory.path);
      left = (await legacy.database.connection.queryAsync(new SqlQuery(rows))).map(t => t.readString("json"));
      await legacy.database.connection.executeAsync(new SqlQuery("DROP TRIGGER refused"));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const [migrated, ...others] = (await current.database.connection.queryAsync(new SqlQuery(rows))).map(t => t.readString("json"));

    Assert.isTrue(refusal.message.includes("the disk is full"), refusal.message);
    Assert.areEqual([JSON.stringify(chat), "defaultTeammate", reminder].join("\n"), left.join("\n"));
    Assert.isFalse(JsonReader.parse(migrated ?? "{}").hasField("sessionReset"));
    Assert.areEqual([Resources.usedTeammatesPreference, JSON.stringify({ id: "a", teammateId: "t1" })].join("\n"), others.join("\n"));
  }

  private static openLegacyAsync(directory: string): Promise<LegacyDatabaseContext> {
    return LegacyDatabaseContext.openAsync(directory, MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof ChatInheritancesMigration)));
  }

  private static async addChatAsync(legacy: LegacyDatabaseContext, chat: JsonObject, updatedAt: string): Promise<void> {
    await legacy.database.connection.executeAsync(new SqlQuery(Resources.insertChat, [String(chat["id"]), null, JSON.stringify(chat),
      ChatInheritancesMigrationTests.created, updatedAt]));
  }

  private static chat(id: string, fields: JsonObject): JsonObject {
    return { ...new Chat(id, null, "Chat", ChatInheritancesMigrationTests.created, ChatInheritancesMigrationTests.created).toJson(), ...fields };
  }

  private static read(json: string): Chat {
    return Chat.fromJson(JsonReader.parse(json).toJson());
  }
}
