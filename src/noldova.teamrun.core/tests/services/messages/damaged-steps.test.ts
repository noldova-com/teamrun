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
import { BackupContents, MissingValues, Resources, StoredValues } from "@noldova/teamrun.core";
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
import { FakeContentSource } from "../../fixtures/fake-content-source.fixture.js";
import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class DamagedStepsTests {
  private static readonly signal: AbortSignal = new AbortController().signal;
  private static readonly damageText: string = "UPDATE messages SET json = json_set(json, '$.details[1].kind', 'Unknown')";
  private static readonly addWhole: string = "INSERT INTO messages (id, conversationId, sequence, status, json, createdAt, updatedAt) "
    + "VALUES (?, 'c', 1, 'Completed', ?, 't', 't')";

  @TestMethod
  @TestData("UPDATE messages SET json = json_set(json, '$.details[0].text', 'cut')", "1")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[0].createdAt', 'x')", "1")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].kind', 'Unknown')", "1")
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].text')", "1")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1]', 5)", "1")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[0]', NULL, '$.details[1].text', 5)", "2")
  public async bringsBackAStepThatCannotBeReadAndFindsNothingAfterwards(damage: string, count: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    await DamagedStepsTests.runAsync(host, damage);
    await DamagedStepsTests.runAsync(host, "DELETE FROM messageText");
    const before = await host.messages.findAsync(reply.id);

    await DamagedStepsTests.repairAsync(host, older);

    Assert.areEqual(count, String(before?.details.filter(t => t.isUnreadable).length));
    Assert.areEqual(JSON.stringify(reply.toJson()), await DamagedStepsTests.readAsync(host));
    Assert.areEqual(0, DamagedStepsTests.listMissing(host, older).length);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`The daily backup found ${count} steps that couldn't be read: ${count} brought back`)).length);
    Assert.areEqual("The second needle", await DamagedStepsTests.readTextAsync(host, "SELECT text FROM messageText"));
  }

  @TestMethod
  @TestData("UPDATE messages SET json = ?1")
  @TestData("INSERT INTO openReplySteps (messageId, position, json, updatedAt) VALUES ('reply-1', 1, json_extract(?1, '$.details[1]'), 't')")
  public async readsTheStepFromAMessageKeptWholeAndFromAnOpenReply(statement: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    DamagedStepsTests.change(older, "UPDATE messages SET json = json_remove(json, '$.details[1]')");
    DamagedStepsTests.change(older, statement, JSON.stringify(reply.toJson()));
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);

    await DamagedStepsTests.repairAsync(host, older);

    Assert.areEqual(JSON.stringify(reply.toJson()), await DamagedStepsTests.readAsync(host));
  }

  @TestMethod
  @TestData("Running", "UPDATE messages SET json = json_set(json, '$.details[1].text', 'The sec')")
  @TestData("AwaitingApproval", "UPDATE messages SET json = json_set(json, '$.details[1].text', 'The sec')")
  @TestData("Damaged", "UPDATE messages SET json = json_set(json, '$.details[1].text', 'The sec')")
  @TestData("Running", "INSERT INTO openReplySteps (messageId, position, json, updatedAt) "
    + "SELECT id, 1, json_set(json, '$.text', 'The sec'), 't' FROM (SELECT id, json_extract(json, '$.details[1]') AS json FROM messages)")
  public async bringsNoStepBackFromAReplyThatHadNotEndedInTheOlderBackup(status: string, write: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    DamagedStepsTests.change(older, write);
    DamagedStepsTests.change(older, "UPDATE messages SET json = json_set(json, '$.status', ?1)", status);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);

    const missing = DamagedStepsTests.listMissing(host, older);
    await DamagedStepsTests.repairAsync(host, older);

    Assert.areEqual(0, missing.length);
    Assert.areEqual(Resources.storedStepUnreadable, (await host.messages.findAsync("reply-1"))?.details[1]?.text);
  }

  @TestMethod
  public async readsTheStepFromABackupFromBeforeTheMigration(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await DamagedStepsTests.addAsync(host);
    using directory = new TemporaryDataDirectory();
    await using _ = await LegacyDatabaseContext.openAsync(directory.path);
    const older = join(directory.path, TestDatabase.FILE_NAME);
    DamagedStepsTests.change(older, DamagedStepsTests.addWhole, reply.id, JSON.stringify(reply.toJson()));
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);

    await DamagedStepsTests.repairAsync(host, older);

    Assert.areEqual(JSON.stringify(reply.toJson()), await DamagedStepsTests.readAsync(host));
  }

  @TestMethod
  public async neverOverwritesAStepThatALaterSaveChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);
    const missing = DamagedStepsTests.listMissing(host, older);
    await DamagedStepsTests.runAsync(host, "UPDATE messages SET json = json_set(json, '$.details[1].kind', 'Text', '$.details[1].text', 'Changed since')");

    await DamagedStepsTests.bringBackAsync(host, older, missing);

    Assert.areEqual(1, missing.length);
    Assert.areEqual("Changed since", (await host.messages.findAsync("reply-1"))?.details[1]?.text);
    Assert.isFalse(host.log.lines.some(t => t.startsWith("The daily backup found")));
  }

  @TestMethod
  public async keepsTheStepWhenAMessageReadBeforeTheRepairIsSavedAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);
    const read = await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);
    await DamagedStepsTests.repairAsync(host, older);

    await host.messages.updateAsync(read);

    Assert.areEqual(JSON.stringify(reply.toJson()), await DamagedStepsTests.readAsync(host));
  }

  @TestMethod
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].kind', 'Unknown')")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].text', 5)")
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].kind', 'Error', '$.details[1].createdAt', 'later')")
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1]')")
  @TestData("DELETE FROM messages")
  public async showsOneLineAndCountsTheStepInTheLogWhenNoBackupHasIt(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    DamagedStepsTests.change(older, change);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);

    const missing = DamagedStepsTests.listMissing(host, older);
    const read = await host.messages.findAsync("reply-1");
    await host.messages.findAsync("reply-1");

    Assert.areEqual(0, missing.length);
    Assert.areEqual(1, read?.details.filter(t => t.text === Resources.storedStepUnreadable).length);
    Assert.areEqual(1, host.log.lines.filter(t => t === "1 of the 2 steps of the saved message reply-1 couldn't be read whole.").length);
  }

  @TestMethod
  public async listsNoStepWhoseStoredValueTheOlderBackupLacks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    DamagedStepsTests.change(older, "DELETE FROM messageContents");
    await DamagedStepsTests.runAsync(host, "UPDATE messages SET json = json_set(json, '$.details[0].text', 'cut')");

    Assert.areEqual(0, DamagedStepsTests.listMissing(host, older).length);
  }

  @TestMethod
  public async saysWhichStepItCouldNotBringBackAndPassesByADeletedMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);
    const missing = DamagedStepsTests.listMissing(host, older).join("\n");

    await host.context.bringBackValuesAsync(missing, new FakeContentSource(), DamagedStepsTests.signal);
    const line = host.log.lines.at(-1);
    await DamagedStepsTests.runAsync(host, "DELETE FROM messages");
    await host.context.bringBackValuesAsync(missing, new FakeContentSource(), DamagedStepsTests.signal);

    Assert.areEqual("The daily backup found 1 steps that couldn't be read: 0 brought back from an older backup, 1 not repairable."
      + " Text damaged in the older backup: 1, first in message reply-1.", line);
    Assert.areEqual(line, host.log.lines.at(-1));
  }

  @TestMethod
  public async countsAStepOnADamagedPageOfTheOlderBackupAsNotRepairable(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await DamagedStepsTests.addAsync(host);
    const older = await DamagedStepsTests.copyAsync(host);
    await DamagedStepsTests.runAsync(host, DamagedStepsTests.damageText);
    const source = new FakeContentSource(() => null, () => {
      throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
    });

    await host.context.bringBackValuesAsync(DamagedStepsTests.listMissing(host, older).join("\n"), source, DamagedStepsTests.signal);

    Assert.areEqual(Resources.storedStepUnreadable, (await host.messages.findAsync("reply-1"))?.details[1]?.text);
    Assert.isTrue(host.log.lines.some(t => t.startsWith("The daily backup found 1 steps that couldn't be read: 0 brought back from an older backup, 1 not")));
  }

  private static async addAsync(host: CoreHost): Promise<Message> {
    const chat = await host.createChatAsync();
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "ran ".repeat(800), { output: "line ".repeat(800) }, "t"),
        new MessageDetail(1, DetailKind.Text, "The second needle", null, "t1")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    Assert.isTrue(StoredValues.isStored(await DamagedStepsTests.readTextAsync(host, "SELECT json AS text FROM messages")));
    return reply;
  }

  private static async copyAsync(host: CoreHost): Promise<string> {
    const copy = join(host.context.dataDirectory, "older.sqlite");
    await host.context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [copy]));
    return copy;
  }

  private static listMissing(host: CoreHost, older: string): readonly string[] {
    return [...MissingValues.read(join(host.context.dataDirectory, TestDatabase.FILE_NAME), older)];
  }

  private static repairAsync(host: CoreHost, older: string): Promise<void> {
    return DamagedStepsTests.bringBackAsync(host, older, DamagedStepsTests.listMissing(host, older));
  }

  private static async bringBackAsync(host: CoreHost, older: string, missing: readonly string[]): Promise<void> {
    const backup = new DatabaseSync(older, { readOnly: true });
    try {
      await host.context.bringBackValuesAsync(missing.join("\n"), new BackupContents(backup), DamagedStepsTests.signal);
    }
    finally {
      backup.close();
    }
  }

  private static async readAsync(host: CoreHost): Promise<string> {
    return JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson());
  }

  private static async readTextAsync(host: CoreHost, statement: string): Promise<string> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery(statement));
    return record?.readString("text") ?? "";
  }

  private static async runAsync(host: CoreHost, statement: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(statement));
  }

  private static change(file: string, statement: string, ...values: readonly string[]): void {
    const database = new DatabaseSync(file, { enableForeignKeyConstraints: false });
    database.prepare(statement).run(...values);
    database.close();
  }
}
