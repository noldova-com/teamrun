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
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MigrationCatalog, ProviderNamesMigration, Resources } from "@noldova/teamrun.core";
import {
  AuthStatus,
  Chat,
  ChatInheritance,
  ChatResponder,
  DetailKind,
  ForkedSession,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Project,
  Provenance,
  Provider,
  RequestedSettings,
  Teammate
} from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

interface IStoredModel {
  toJson(): JsonObject;
}

interface IStoredModelType {
  fromJson(value: unknown): IStoredModel;
}

@TestClass
export class ProviderNamesMigrationTests {
  private static readonly toolPayload: JsonObject = { provider: "aws", input: { provider: "gcp", providerAccountId: "theirs" } };

  @TestMethod
  public renamesTheTableItsColumnAndIndexAndEachKnownFieldUnderItsOwnId(): void {
    const migration = new ProviderNamesMigration();
    Assert.areEqual("20261023210000_ProviderNames", migration.id);
    const builder = new MigrationBuilder();
    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual(6 + 2 * Resources.renamedProviderFields.length, statements.length);
    Assert.areEqual("ALTER TABLE providerAccounts RENAME TO providers", statements[0]);
    Assert.areEqual("ALTER TABLE providers RENAME COLUMN provider TO kind", statements[1]);
    Assert.areEqual("DROP INDEX IX_providerAccounts_provider", statements[2]);
    Assert.areEqual("CREATE INDEX \"IX_providers_kind\" ON \"providers\" (\"kind\")", statements[3]);
    Assert.areEqual("UPDATE __changes SET entity = 'Provider' WHERE entity = 'ProviderAccount'", statements[5]);
    Assert.areEqual("UPDATE preferences SET json = json_remove(json_insert(json, '$.requested.kind', json_extract(json, '$.requested.provider')), "
      + "'$.requested.provider') WHERE name = 'defaultTeammate' AND json_type(json, '$.requested.provider') IS NOT NULL", statements.at(-2));
    Assert.areEqual("UPDATE __changes SET payload = json_remove(json_insert(payload, '$.requested.kind', json_extract(payload, '$.requested.provider')), "
      + "'$.requested.provider') WHERE entity = 'Preference' AND entityId = 'defaultTeammate' AND json_type(payload, '$.requested.provider') IS NOT NULL",
    statements.at(-1));
  }

  @TestMethod
  public async keepsEveryProviderTeammateChatMessageAndDefaultOfADatabaseFromBeforeIt(): Promise<void> {
    const project = new Project("pr1", "Work", "/work", "t");
    const provider = new Provider("p1", "claude", "Work", "/profiles/work", AuthStatus.Unknown, null, null, null, null, "t");
    const teammate = new Teammate("t1", "Alice", null, "p1", Harness.Provider, "opus", "high", "t", "t");
    const requested = new RequestedSettings("claude", "opus", null);
    const conversation = new Chat("c1", "pr1", "Chat", "t", "t", false, new ForkedSession("claude", "p1", "s1"), new ChatResponder(null, requested, "p1"));
    const message = new Message("m1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(1, DetailKind.Text, "Done", ProviderNamesMigrationTests.toolPayload, "t")],
      new Provenance("p1", requested, new ObservedSettings("claude", "opus", null, "2.1"), "s1", false), "t", "t", "t");
    const defaultTeammate: JsonObject = { requested: requested.toJson(), providerId: "p1" };
    const old = {
      provider: ProviderNamesMigrationTests.renamed(provider.toJson(), "kind", "provider"),
      teammate: ProviderNamesMigrationTests.renamed(teammate.toJson(), "providerId", "providerAccountId"),
      conversation: ProviderNamesMigrationTests.oldConversation(conversation),
      message: ProviderNamesMigrationTests.oldMessage(message),
      defaultTeammate: ProviderNamesMigrationTests.oldDefault(defaultTeammate)
    };
    using directory = new TemporaryDataDirectory();
    {
      const before = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof ProviderNamesMigration));
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, before);
      const execute = async (statement: string, parameters: readonly (string | number)[]): Promise<number> => legacy.database.connection.executeAsync(new SqlQuery(statement, parameters));
      await execute("INSERT INTO projects (id, rootPath, json, createdAt, updatedAt) VALUES (?, ?, ?, 't', 't')", [project.id, project.rootPath, JSON.stringify(project.toJson())]);
      await execute("INSERT INTO providerAccounts (id, provider, json, createdAt, updatedAt) VALUES (?, ?, ?, 't', 't')", ["p1", "claude", JSON.stringify(old.provider)]);
      await execute("INSERT INTO teammates (id, name, json, createdAt, updatedAt) VALUES (?, ?, ?, 't', 't')", ["t1", "alice", JSON.stringify(old.teammate)]);
      await execute("INSERT INTO conversations (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, 't', 't')", ["c1", "pr1", JSON.stringify(old.conversation)]);
      await execute("INSERT INTO messages (id, conversationId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 't', 't')",
        ["m1", "c1", 1, MessageStatus.Completed, JSON.stringify(old.message)]);
      await execute("INSERT INTO preferences (name, json, updatedAt) VALUES (?, ?, 't')", [Resources.defaultTeammatePreference, JSON.stringify(old.defaultTeammate)]);
      await legacy.database.changeFeed.appendAsync("ProviderAccount", "p1", ChangeOperation.Insert, JSON.stringify(old.provider));
      await legacy.database.changeFeed.appendAsync("Message", "m1", ChangeOperation.Update, JSON.stringify(old.message));
      await legacy.database.changeFeed.appendAsync("Preference", Resources.defaultTeammatePreference, ChangeOperation.Update, JSON.stringify(old.defaultTeammate));
      await legacy.database.changeFeed.appendAsync("Approval", "a1", ChangeOperation.Insert, JSON.stringify({ input: { provider: "theirs" }, provider: "theirs" }));
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const json = async (statement: string): Promise<string> => (await current.database.connection.queryAsync(new SqlQuery(statement)))[0]?.readString("json") ?? "";

    Assert.areEqual(MigrationCatalog.all.length, (await current.database.getAppliedMigrationsAsync()).length);
    Assert.areEqual("claude", (await current.database.connection.queryAsync(new SqlQuery("SELECT kind FROM providers WHERE id = 'p1'")))[0]?.readString("kind"));
    Assert.areEqual("IX_providers_kind", (await current.database.connection.queryAsync(
      new SqlQuery("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'providers' AND name LIKE 'IX_%'")))
      .map(t => t.readString("name")).join(","));
    Assert.areEqual(JSON.stringify(provider.toJson()), ProviderNamesMigrationTests.read(await json("SELECT json FROM providers"), Provider));
    Assert.areEqual(JSON.stringify(teammate.toJson()), ProviderNamesMigrationTests.read(await json("SELECT json FROM teammates"), Teammate));
    const inheritance = new ChatInheritance(requested, "p1", false, conversation.forkedSession);
    Assert.areEqual(JSON.stringify({ ...conversation.toJson(), forkedSession: null, responder: null, inheritance: inheritance.toJson() }), ProviderNamesMigrationTests.read(await json("SELECT json FROM chats"), Chat));
    Assert.areEqual(JSON.stringify(message.toJson()), ProviderNamesMigrationTests.read(await json("SELECT json FROM messages"), Message));
    const details = JsonReader.parse(await json("SELECT json FROM messages")).readObjectArray("details");
    Assert.areEqual(JSON.stringify(ProviderNamesMigrationTests.toolPayload), JSON.stringify(details[0]?.readValue("payload")));
    const changes = await current.database.changeFeed.readAfterAsync(0);
    Assert.areEqual("Provider,Message,Preference,Approval", changes.map(t => t.entity).join(","));
    Assert.areEqual(JSON.stringify(provider.toJson()), ProviderNamesMigrationTests.read(changes[0]?.payload ?? "", Provider));
    Assert.areEqual(JSON.stringify(message.toJson()), ProviderNamesMigrationTests.read(changes[1]?.payload ?? "", Message));
    Assert.areEqual(JSON.stringify(ProviderNamesMigrationTests.sorted(defaultTeammate)),
      JSON.stringify(ProviderNamesMigrationTests.sorted(JsonReader.parse(changes[2]?.payload ?? "{}").toJson())));
    Assert.areEqual(JSON.stringify({ input: { provider: "theirs" }, provider: "theirs" }), changes[3]?.payload);
  }

  private static read(json: string, model: IStoredModelType): string {
    return JSON.stringify(model.fromJson(JsonReader.parseValue(json)).toJson());
  }

  private static oldConversation(conversation: Chat): JsonObject {
    const json = JsonReader.fromValue(conversation.toJson());
    const responder = json.readObject("responder");
    const requested = ProviderNamesMigrationTests.renamed(responder.readObject("requested").toJson(), "kind", "provider");
    return {
      ...json.toJson(),
      forkedSession: ProviderNamesMigrationTests.renamed(ProviderNamesMigrationTests.renamed(json.readObject("forkedSession").toJson(), "kind", "provider"),
        "providerId", "providerAccountId"),
      responder: ProviderNamesMigrationTests.renamed({ ...responder.toJson(), requested }, "providerId", "providerAccountId")
    };
  }

  private static oldMessage(message: Message): JsonObject {
    const json = JsonReader.fromValue(message.toJson());
    const provenance = json.readObject("provenance");
    return {
      ...json.toJson(),
      provenance: ProviderNamesMigrationTests.renamed({
        ...provenance.toJson(),
        requested: ProviderNamesMigrationTests.renamed(provenance.readObject("requested").toJson(), "kind", "provider"),
        observed: ProviderNamesMigrationTests.renamed(provenance.readObject("observed").toJson(), "kind", "provider")
      }, "providerId", "providerAccountId")
    };
  }

  private static sorted(defaultTeammate: JsonObject): JsonObject {
    const json = JsonReader.fromValue(defaultTeammate);
    return { providerId: json.readString("providerId"), requested: RequestedSettings.fromJson(json.readObject("requested").toJson()).toJson() };
  }

  private static oldDefault(defaultTeammate: JsonObject): JsonObject {
    const json = JsonReader.fromValue(defaultTeammate);
    const requested = ProviderNamesMigrationTests.renamed(json.readObject("requested").toJson(), "kind", "provider");
    return ProviderNamesMigrationTests.renamed({ ...json.toJson(), requested }, "providerId", "providerAccountId");
  }

  private static renamed(value: JsonObject, from: string, to: string): JsonObject {
    const renamed: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value))
      renamed[key === from ? to : key] = item;
    return renamed;
  }
}
