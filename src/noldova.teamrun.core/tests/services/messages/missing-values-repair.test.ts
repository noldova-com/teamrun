/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, MissingValues, type PreparedContent, Resources, StoredValues } from "@noldova/teamrun.core";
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
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MissingValuesRepairTests {
  private static readonly SHARED: string = "shared ".repeat(600);
  private static readonly loseAll: string = "DELETE FROM messageContents";
  private static readonly signal: AbortSignal = new AbortController().signal;

  @TestMethod
  public async bringsBackEveryValueLostFromTheDatabaseAndFindsNothingAfterwards(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await MissingValuesRepairTests.addAsync(host, 2);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = MissingValuesRepairTests.findMissing(host);
    const changes = await MissingValuesRepairTests.countAsync(host, "__changes");

    await host.context.bringBackValuesAsync(missing, MissingValuesRepairTests.sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await MissingValuesRepairTests.readAsync(host, replies));
    Assert.areEqual(JSON.stringify([...kept]), JSON.stringify([...await MissingValuesRepairTests.readContentsAsync(host)]));
    Assert.areEqual("", MissingValuesRepairTests.findMissing(host));
    Assert.areEqual(changes + 2, await MissingValuesRepairTests.countAsync(host, "__changes"));
    Assert.isTrue(host.log.lines.includes("The daily backup found 3 saved values missing: 3 brought back from an older backup, 0 not repairable."));
    const lengths = [...replies.map(t => t.details[0]?.text ?? ""), MissingValuesRepairTests.SHARED].map(t => JSON.stringify(t).length);
    Assert.areEqual(JSON.stringify(lengths), JSON.stringify(await MissingValuesRepairTests.readLengthsAsync(host)));
  }

  @TestMethod
  public async leavesAMessageThePersonDeletedDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await MissingValuesRepairTests.addAsync(host, 2);
    Assert.isDefined(first);
    Assert.isDefined(second);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = MissingValuesRepairTests.findMissing(host);
    await MissingValuesRepairTests.runAsync(host, `DELETE FROM messages WHERE id = '${first.id}'`);

    await host.context.bringBackValuesAsync(missing, MissingValuesRepairTests.sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual("null", String(await host.messages.findAsync(first.id)));
    Assert.areEqual(JSON.stringify([second.toJson()]), await MissingValuesRepairTests.readAsync(host, [second]));
    Assert.areEqual(2, await MissingValuesRepairTests.countAsync(host, "messageContents"));
    await MissingValuesRepairTests.runAsync(host, `DELETE FROM messages WHERE id = '${second.id}'`);
    Assert.areEqual(0, await MissingValuesRepairTests.countAsync(host, "messageContents"));
    Assert.areEqual(0, await MissingValuesRepairTests.countAsync(host, "messageContentUses"));
  }

  @TestMethod
  public async keepsAValueWrittenWhileTheRepairWasOnItsWay(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await MissingValuesRepairTests.addAsync(host, 1);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = MissingValuesRepairTests.findMissing(host);
    const insert = "INSERT INTO messageContents (hash, length, data) VALUES (?, -1, unhex(?))";
    using trap = new StatementTrap(host.context.database.connection);

    await host.context.bringBackValuesAsync(missing, {
      read: (_, t) => {
        const data = kept.get(t) ?? "";
        const database = new DatabaseSync(MissingValuesRepairTests.fileOf(host));
        database.prepare(insert).run(t, data);
        database.close();
        return StoredValues.restored(t, data);
      }
    }, MissingValuesRepairTests.signal);

    Assert.areEqual(0, trap.count(Resources.insertMessageContent));
    Assert.areEqual("[-1,-1]", JSON.stringify(await MissingValuesRepairTests.readLengthsAsync(host)));
    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await MissingValuesRepairTests.readAsync(host, replies));
    Assert.isFalse(host.log.lines.some(t => t.startsWith("The daily backup found")));
  }

  @TestMethod
  @TestData("28B52FFD00")
  @TestData("other")
  @TestData("damaged")
  public async writesNothingForAValueTheBackupHoldsDamaged(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [reply] = await MissingValuesRepairTests.addAsync(host, 1);
    Assert.isDefined(reply);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    const [, other] = [...kept.keys()];
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const source = new FakeContentSource(t => MissingValuesRepairTests.readDamaged(kept, t, state));

    await host.context.bringBackValuesAsync(MissingValuesRepairTests.findMissing(host), source, MissingValuesRepairTests.signal);

    Assert.areEqual(other, [...(await MissingValuesRepairTests.readContentsAsync(host)).keys()].join());
    Assert.areEqual(1, (await host.messages.findAsync(reply.id))?.details.filter(t => t.text === Resources.storedStepIncomplete).length);
    Assert.isTrue(host.log.lines.includes("The daily backup found 2 saved values missing: 1 brought back from an older backup, 1 not repairable."
      + ` Command text damaged in the older backup: 1, first in message ${reply.id}.`));
  }

  @TestMethod
  public async saysEachKindItCouldNotBringBackAndCountsASharedValueOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await MissingValuesRepairTests.addAsync(host, 2);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(MissingValuesRepairTests.findMissing(host), new FakeContentSource(), MissingValuesRepairTests.signal);

    Assert.isTrue(host.log.lines.includes("The daily backup found 3 saved values missing: 0 brought back from an older backup, 3 not repairable."
      + " Command text damaged in the older backup: 2, first in message reply-1. Command payload damaged in the older backup: 1, first in message reply-1."));
  }

  @TestMethod
  public async leavesEachValueWholeOrMissingWhenItIsCutShortAndGoesOnWithTheRestTheNextTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await MissingValuesRepairTests.addAsync(host, 2);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const source = MissingValuesRepairTests.sourceOf(kept);
    let writes = 0;
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text === Resources.insertMessageContentUses && ++writes === 2)
          throw new Error("the process ended here");
        return t;
      });
      const missing = MissingValuesRepairTests.findMissing(host);
      await Assert.throwsAsync(() => host.context.bringBackValuesAsync(missing, source, MissingValuesRepairTests.signal), Error);
    }
    const contents = await MissingValuesRepairTests.countAsync(host, "messageContents");
    const uses = await MissingValuesRepairTests.countAsync(host, "messageContentUses");
    const left = MissingValuesRepairTests.findMissing(host).match(/"hash"/g)?.length;

    await host.context.bringBackValuesAsync(MissingValuesRepairTests.findMissing(host), source, MissingValuesRepairTests.signal);

    Assert.areEqual("1,3", [contents, uses].join());
    Assert.areEqual(3, left);
    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await MissingValuesRepairTests.readAsync(host, replies));
  }

  @TestMethod
  public async bringsNothingBackOnceItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await MissingValuesRepairTests.addAsync(host, 1);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(MissingValuesRepairTests.findMissing(host), new FakeContentSource(), AbortSignal.abort());

    Assert.isFalse(host.log.lines.some(t => t.startsWith("The daily backup found")));
  }

  @TestMethod
  public async givesAValueTwoMessagesShareBackToBoth(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies = [1, 2].map(t => MissingValuesRepairTests.replyOf(chat.id, t, "ran", { output: MissingValuesRepairTests.SHARED }));
    for (const reply of replies)
      await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.keepAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);

    const missing = MissingValuesRepairTests.findMissing(host);
    await host.context.bringBackValuesAsync(missing, MissingValuesRepairTests.sourceOf(kept), MissingValuesRepairTests.signal);
    await MissingValuesRepairTests.runAsync(host, "DELETE FROM messages WHERE id = 'reply-1'");

    Assert.areEqual(1, kept.size);
    Assert.areEqual(JSON.stringify([replies[1]?.toJson()]), await MissingValuesRepairTests.readAsync(host, replies.slice(1)));
  }

  @TestMethod
  public async findsTheFoldersOfEveryReplyAgainOnceTheValueTheyShareIsBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const payload = { changes: [{ path: "api/a.ts", kind: "update", diff: MissingValuesRepairTests.SHARED }] };
    for (const sequence of [1, 2])
      await host.messages.insertAsync(MissingValuesRepairTests.replyOf(chat.id, sequence, "wrote", payload, DetailKind.FileChange));
    await host.context.messageShortening.whenEndedAsync();
    const whole = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.keepAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    const without = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    const missing = MissingValuesRepairTests.findMissing(host);

    await host.context.bringBackValuesAsync(missing, new FakeContentSource(), MissingValuesRepairTests.signal);
    const lost = await StoredFacts.readFoldersAsync(host.context.database.connection);
    await host.context.bringBackValuesAsync(missing, MissingValuesRepairTests.sourceOf(kept), MissingValuesRepairTests.signal);
    const found = (await Promise.all(["reply-1", "reply-2"].map(t => host.messages.listWrittenFoldersAsync(chat.id, t)))).map(t => t.folders.join());

    Assert.areEqual(join(project.rootPath, "api"), whole.join());
    Assert.areEqual("", without.join());
    Assert.areEqual("reply-1 []|reply-2 []", lost.replaceAll("\n", "|"));
    Assert.areEqual([1, 2].map(() => join(project.rootPath, "api")).join(), found.join());
  }

  @TestMethod
  public async writesNoValueForAMessageThatNoLongerUsesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [reply] = await MissingValuesRepairTests.addAsync(host, 1);
    Assert.isDefined(reply);
    const kept = await MissingValuesRepairTests.readContentsAsync(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = MissingValuesRepairTests.findMissing(host);
    await MissingValuesRepairTests.runAsync(host, `UPDATE messages SET json = json_remove(json, '$.details[0]') WHERE id = '${reply.id}'`);

    await host.context.bringBackValuesAsync(missing, MissingValuesRepairTests.sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual(0, await MissingValuesRepairTests.countAsync(host, "messageContents"));
  }

  @TestMethod
  public async findsNothingInAWholeDatabaseAndPassesByAMessageItCannotRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await MissingValuesRepairTests.addAsync(host, 2);
    Assert.isDefined(first);
    const whole = MissingValuesRepairTests.findMissing(host);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    await MissingValuesRepairTests.runAsync(host, `UPDATE messages SET json = substr(json, 1, length(json) - 9) WHERE id = '${first.id}'`);

    const missing = MissingValuesRepairTests.findMissing(host);

    Assert.areEqual("", whole);
    Assert.isFalse(missing.includes(`"${first.id}"`));
    Assert.isTrue(missing.includes("\"hash\""));
  }

  @TestMethod
  public async writesNoLogLineWithoutALog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await MissingValuesRepairTests.addAsync(host, 1);
    await MissingValuesRepairTests.runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = MissingValuesRepairTests.findMissing(host);
    await using context = await DatabaseContext.openAsync(host.context.dataDirectory);

    await context.bringBackValuesAsync(missing, new FakeContentSource(), MissingValuesRepairTests.signal);

    Assert.areEqual(1, await MissingValuesRepairTests.countAsync(host, "messages"));
  }

  private static async addAsync(host: CoreHost, count: number): Promise<readonly Message[]> {
    const chat = await host.createChatAsync();
    const replies = Array.from({ length: count }, (_, i) => MissingValuesRepairTests.replyOf(chat.id, i + 1, `reply ${i} `.repeat(400),
      { output: MissingValuesRepairTests.SHARED, rows: [1] }));
    for (const reply of replies) {
      await host.messages.insertAsync(reply);
      await host.context.messageShortening.whenEndedAsync();
      Assert.isTrue(StoredValues.isStored(await MissingValuesRepairTests.readJsonAsync(host, reply.id)));
    }
    await MissingValuesRepairTests.keepAsync(host);
    return replies;
  }

  private static async keepAsync(host: CoreHost): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [MissingValuesRepairTests.olderOf(host)]));
  }

  private static sourceOf(kept: ReadonlyMap<string, string>): FakeContentSource {
    return new FakeContentSource(t => StoredValues.restored(t, kept.get(t) ?? ""));
  }

  private static olderOf(host: CoreHost): string {
    return join(host.context.dataDirectory, "older.sqlite");
  }

  private static fileOf(host: CoreHost): string {
    return join(host.context.dataDirectory, TestDatabase.FILE_NAME);
  }

  private static findMissing(host: CoreHost): string {
    const files = [MissingValuesRepairTests.fileOf(host), MissingValuesRepairTests.olderOf(host)];
    const found = spawnSync(process.execPath, ["-e", MissingValues.script, ...files], { encoding: "utf8" });
    Assert.areEqual("0 ", `${String(found.status)} ${found.stderr}`);
    return found.stdout;
  }

  private static readDamaged(kept: ReadonlyMap<string, string>, hash: string, state: string): PreparedContent | null {
    const [lost, other] = [...kept.keys()];
    if (hash !== lost)
      return StoredValues.restored(hash, kept.get(hash) ?? "");
    if (state === "damaged")
      throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
    return StoredValues.restored(hash, state === "other" ? kept.get(other ?? "") ?? "" : state);
  }

  private static replyOf(chatId: string, sequence: number, text: string, payload: JsonValue, kind: DetailKind = DetailKind.Command): Message {
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, kind, text, payload, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
  }

  private static async runAsync(host: CoreHost, statement: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(statement));
  }

  private static async countAsync(host: CoreHost, table: string): Promise<number> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery(`SELECT count(*) AS count FROM ${table}`));
    return record?.readInteger(Resources.countColumn) ?? -1;
  }

  private static async readAsync(host: CoreHost, replies: readonly Message[]): Promise<string> {
    const read: (Message | null)[] = [];
    for (const reply of replies)
      read.push(await host.messages.findAsync(reply.id));
    return JSON.stringify(read.map(t => t?.toJson()));
  }

  private static async readJsonAsync(host: CoreHost, id: string): Promise<string> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM messages WHERE id = ?", [id]));
    return record?.readString(Resources.jsonColumn) ?? "";
  }

  private static async readContentsAsync(host: CoreHost): Promise<ReadonlyMap<string, string>> {
    const records = await host.context.database.connection.queryAsync(new SqlQuery("SELECT hash, hex(data) AS data FROM messageContents ORDER BY id"));
    return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readString(Resources.dataColumn)]));
  }

  private static async readLengthsAsync(host: CoreHost): Promise<readonly number[]> {
    const records = await host.context.database.connection.queryAsync(new SqlQuery("SELECT length AS count FROM messageContents ORDER BY length"));
    return records.map(t => t.readInteger(Resources.countColumn));
  }
}
