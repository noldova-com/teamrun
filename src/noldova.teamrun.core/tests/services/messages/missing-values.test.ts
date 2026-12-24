/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { BackupContents, MissingValues, StoredValues } from "@noldova/teamrun.core";
import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MissingValuesTests {
  private static readonly addWhole: string = "INSERT INTO messages (id, conversationId, sequence, status, json, createdAt, updatedAt) "
    + "VALUES (?, 'c', 1, 'Completed', ?, 't', 't')";

  @TestMethod
  public async findsAndBringsBackWhatABackupFromBeforeTheMigrationHoldsWholeInTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await MissingValuesTests.loseAsync(host);
    using directory = new TemporaryDataDirectory();
    await using _ = await LegacyDatabaseContext.openAsync(directory.path);
    const older = join(directory.path, TestDatabase.FILE_NAME);
    MissingValuesTests.change(older, MissingValuesTests.addWhole, reply.id, JSON.stringify(reply.toJson()));

    Assert.areEqual(JSON.stringify(reply.toJson()), await MissingValuesTests.bringBackAsync(host, older));
  }

  @TestMethod
  @TestData("UPDATE messages SET json = ?1")
  @TestData("INSERT INTO openReplySteps (messageId, position, json, updatedAt) VALUES ('reply-1', 0, json_extract(?1, '$.details[0]'), 't')")
  public async findsAndBringsBackWhatABackupHoldsWholeSinceItWasMadeBeforeTheMessageWasShortened(statement: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await MissingValuesTests.loseAsync(host);
    const older = await MissingValuesTests.copyAsync(host);
    MissingValuesTests.change(older, statement, JSON.stringify(reply.toJson()));

    Assert.areEqual(JSON.stringify(reply.toJson()), await MissingValuesTests.bringBackAsync(host, older));
  }

  @TestMethod
  public async bringsBackTheWholeValueWhenTheStoredOneIsDamaged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await MissingValuesTests.addAsync(host);
    const older = await MissingValuesTests.copyAsync(host);
    MissingValuesTests.change(older, "UPDATE messageContents SET data = x'00'");
    MissingValuesTests.change(older, "UPDATE messages SET json = ?", JSON.stringify(reply.toJson()));
    await MissingValuesTests.loseContentsAsync(host);

    Assert.areEqual(JSON.stringify(reply.toJson()), await MissingValuesTests.bringBackAsync(host, older));
  }

  @TestMethod
  public async listsOnlyWhatTheOlderBackupHoldsEvenDamaged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await MissingValuesTests.addAsync(host);
    const older = await MissingValuesTests.copyAsync(host);
    const whole = [...MissingValues.read(MissingValuesTests.fileOf(host), older)].length;
    await MissingValuesTests.loseContentsAsync(host);
    MissingValuesTests.change(older, "UPDATE messageContents SET data = x'00'");
    const damaged = [...MissingValues.read(MissingValuesTests.fileOf(host), older)];
    MissingValuesTests.change(older, "DELETE FROM messageContents WHERE id = (SELECT min(id) FROM messageContents)");

    Assert.areEqual(0, whole);
    Assert.areEqual(2, damaged.length);
    Assert.isTrue(damaged[0]?.startsWith("{\"messageId\":\"reply-1\",\"hash\":\"") === true);
    Assert.isTrue(damaged[0]?.endsWith("\",\"kind\":\"Command text\"}") === true);
    Assert.areEqual(1, [...MissingValues.read(MissingValuesTests.fileOf(host), older)].length);
  }

  @TestMethod
  public async findsNothingInABackupThatHoldsItsMessagesWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await MissingValuesTests.addAsync(host);
    using directory = new TemporaryDataDirectory();
    await using _ = await LegacyDatabaseContext.openAsync(directory.path);
    const newer = join(directory.path, TestDatabase.FILE_NAME);
    MissingValuesTests.change(newer, MissingValuesTests.addWhole, reply.id, JSON.stringify(reply.toJson()));

    Assert.areEqual(0, [...MissingValues.read(newer, MissingValuesTests.fileOf(host))].length);
  }

  private static async addAsync(host: CoreHost): Promise<Message> {
    const chat = await host.createChatAsync();
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "ran ".repeat(800), { output: "line ".repeat(800) }, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    return reply;
  }

  private static async loseAsync(host: CoreHost): Promise<Message> {
    const reply = await MissingValuesTests.addAsync(host);
    await MissingValuesTests.loseContentsAsync(host);
    return reply;
  }

  private static async loseContentsAsync(host: CoreHost): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageContents"));
  }

  private static async copyAsync(host: CoreHost): Promise<string> {
    const copy = join(host.context.dataDirectory, "older.sqlite");
    await host.context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [copy]));
    return copy;
  }

  private static async bringBackAsync(host: CoreHost, older: string): Promise<string> {
    const missing = [...MissingValues.read(MissingValuesTests.fileOf(host), older)];
    const backup = new DatabaseSync(older, { readOnly: true });
    await host.context.bringBackValuesAsync(missing.join("\n"), new BackupContents(backup), new AbortController().signal);
    backup.close();
    Assert.areEqual(2, missing.length);
    Assert.isTrue(StoredValues.isStored(await MissingValuesTests.readJsonAsync(host)));
    return JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson());
  }

  private static async readJsonAsync(host: CoreHost): Promise<string> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM messages"));
    return record?.readString("json") ?? "";
  }

  private static change(file: string, statement: string, ...values: readonly string[]): void {
    const database = new DatabaseSync(file, { enableForeignKeyConstraints: false });
    database.prepare(statement).run(...values);
    database.close();
  }

  private static fileOf(host: CoreHost): string {
    return join(host.context.dataDirectory, TestDatabase.FILE_NAME);
  }
}
