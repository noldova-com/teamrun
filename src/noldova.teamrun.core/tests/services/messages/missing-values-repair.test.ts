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
import { DatabaseContext, type IStoredContentSource, MissingValues, type PreparedContent, Resources, StoredValues } from "@noldova/teamrun.core";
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
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MissingValuesRepairTests {
  public static readonly SHARED: string = "shared ".repeat(600);
  private static readonly loseAll: string = "DELETE FROM messageContents";
  private static readonly signal: AbortSignal = new AbortController().signal;

  @TestMethod
  public async bringsBackEveryValueLostFromTheDatabaseAndFindsNothingAfterwards(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await addAsync(host, 2);
    const kept = await readContentsAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = findMissing(host);
    const changes = await countAsync(host, "__changes");

    await host.context.bringBackValuesAsync(missing, sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await readAsync(host, replies));
    Assert.areEqual(JSON.stringify([...kept]), JSON.stringify([...await readContentsAsync(host)]));
    Assert.areEqual("", findMissing(host));
    Assert.areEqual(changes + 2, await countAsync(host, "__changes"));
    Assert.isTrue(host.log.lines.includes("The daily backup found 3 saved values missing: 3 brought back from an older backup, 0 not repairable."));
    const lengths = [...replies.map(t => t.details[0]?.text ?? ""), MissingValuesRepairTests.SHARED].map(t => JSON.stringify(t).length);
    Assert.areEqual(JSON.stringify(lengths), JSON.stringify(await readLengthsAsync(host)));
  }

  @TestMethod
  public async leavesAMessageThePersonDeletedDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await addAsync(host, 2);
    Assert.isDefined(first);
    Assert.isDefined(second);
    const kept = await readContentsAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = findMissing(host);
    await runAsync(host, `DELETE FROM messages WHERE id = '${first.id}'`);

    await host.context.bringBackValuesAsync(missing, sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual("null", String(await host.messages.findAsync(first.id)));
    Assert.areEqual(JSON.stringify([second.toJson()]), await readAsync(host, [second]));
    Assert.areEqual(2, await countAsync(host, "messageContents"));
    await runAsync(host, `DELETE FROM messages WHERE id = '${second.id}'`);
    Assert.areEqual(0, await countAsync(host, "messageContents"));
    Assert.areEqual(0, await countAsync(host, "messageContentUses"));
  }

  @TestMethod
  public async keepsAValueWrittenWhileTheRepairWasOnItsWay(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await addAsync(host, 1);
    const kept = await readContentsAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = findMissing(host);
    const insert = "INSERT INTO messageContents (hash, length, data) VALUES (?, -1, unhex(?))";
    using trap = new StatementTrap(host.context.database.connection);

    await host.context.bringBackValuesAsync(missing, {
      read: (_, t) => {
        const data = kept.get(t) ?? "";
        const database = new DatabaseSync(fileOf(host));
        database.prepare(insert).run(t, data);
        database.close();
        return StoredValues.restored(t, data);
      }
    }, MissingValuesRepairTests.signal);

    Assert.areEqual(0, trap.count(Resources.insertMessageContent));
    Assert.areEqual("[-1,-1]", JSON.stringify(await readLengthsAsync(host)));
    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await readAsync(host, replies));
    Assert.isFalse(host.log.lines.some(t => t.startsWith("The daily backup found")));
  }

  @TestMethod
  @TestData("28B52FFD00")
  @TestData("other")
  @TestData("damaged")
  public async writesNothingForAValueTheBackupHoldsDamaged(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [reply] = await addAsync(host, 1);
    Assert.isDefined(reply);
    const kept = await readContentsAsync(host);
    const [, other] = [...kept.keys()];
    await runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(findMissing(host), { read: (_, t) => readDamaged(kept, t, state) }, MissingValuesRepairTests.signal);

    Assert.areEqual(other, [...(await readContentsAsync(host)).keys()].join());
    Assert.areEqual(1, (await host.messages.findAsync(reply.id))?.details.filter(t => t.text === Resources.storedStepIncomplete).length);
    Assert.isTrue(host.log.lines.includes("The daily backup found 2 saved values missing: 1 brought back from an older backup, 1 not repairable."
      + ` Command text damaged in the older backup: 1, first in message ${reply.id}.`));
  }

  @TestMethod
  public async saysEachKindItCouldNotBringBackAndCountsASharedValueOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await addAsync(host, 2);
    await runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(findMissing(host), { read: () => null }, MissingValuesRepairTests.signal);

    Assert.isTrue(host.log.lines.includes("The daily backup found 3 saved values missing: 0 brought back from an older backup, 3 not repairable."
      + " Command text damaged in the older backup: 2, first in message reply-1. Command payload damaged in the older backup: 1, first in message reply-1."));
  }

  @TestMethod
  public async leavesEachValueWholeOrMissingWhenItIsCutShortAndGoesOnWithTheRestTheNextTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replies = await addAsync(host, 2);
    const kept = await readContentsAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const source = sourceOf(kept);
    let writes = 0;
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text === Resources.insertMessageContentUses && ++writes === 2)
          throw new Error("the process ended here");
        return t;
      });
      await Assert.throwsAsync(() => host.context.bringBackValuesAsync(findMissing(host), source, MissingValuesRepairTests.signal), Error);
    }
    const cut = [await countAsync(host, "messageContents"), await countAsync(host, "messageContentUses")].join();
    const left = findMissing(host).match(/"hash"/g)?.length;

    await host.context.bringBackValuesAsync(findMissing(host), source, MissingValuesRepairTests.signal);

    Assert.areEqual("1,3", cut);
    Assert.areEqual(3, left);
    Assert.areEqual(JSON.stringify(replies.map(t => t.toJson())), await readAsync(host, replies));
  }

  @TestMethod
  public async bringsNothingBackOnceItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await addAsync(host, 1);
    await runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(findMissing(host), { read: () => null }, AbortSignal.abort());

    Assert.isFalse(host.log.lines.some(t => t.startsWith("The daily backup found")));
  }

  @TestMethod
  public async givesAValueTwoMessagesShareBackToBoth(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies = [1, 2].map(t => replyOf(chat.id, t, "ran", { output: MissingValuesRepairTests.SHARED }));
    for (const reply of replies)
      await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const kept = await readContentsAsync(host);
    await keepAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);

    await host.context.bringBackValuesAsync(findMissing(host), sourceOf(kept), MissingValuesRepairTests.signal);
    await runAsync(host, "DELETE FROM messages WHERE id = 'reply-1'");

    Assert.areEqual(1, kept.size);
    Assert.areEqual(JSON.stringify([replies[1]?.toJson()]), await readAsync(host, replies.slice(1)));
  }

  @TestMethod
  public async writesNoValueForAMessageThatNoLongerUsesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [reply] = await addAsync(host, 1);
    Assert.isDefined(reply);
    const kept = await readContentsAsync(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = findMissing(host);
    await runAsync(host, `UPDATE messages SET json = json_remove(json, '$.details[0]') WHERE id = '${reply.id}'`);

    await host.context.bringBackValuesAsync(missing, sourceOf(kept), MissingValuesRepairTests.signal);

    Assert.areEqual(0, await countAsync(host, "messageContents"));
  }

  @TestMethod
  public async findsNothingInAWholeDatabaseAndPassesByAMessageItCannotRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await addAsync(host, 2);
    Assert.isDefined(first);
    const whole = findMissing(host);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    await runAsync(host, `UPDATE messages SET json = substr(json, 1, length(json) - 9) WHERE id = '${first.id}'`);

    const missing = findMissing(host);

    Assert.areEqual("", whole);
    Assert.isFalse(missing.includes(`"${first.id}"`));
    Assert.isTrue(missing.includes("\"hash\""));
  }

  @TestMethod
  public async writesNoLogLineWithoutALog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await addAsync(host, 1);
    await runAsync(host, MissingValuesRepairTests.loseAll);
    const missing = findMissing(host);
    await using context = await DatabaseContext.openAsync(host.context.dataDirectory);

    await context.bringBackValuesAsync(missing, { read: () => null }, MissingValuesRepairTests.signal);

    Assert.areEqual(1, await countAsync(host, "messages"));
  }
}

async function addAsync(host: CoreHost, count: number): Promise<readonly Message[]> {
  const chat = await host.createChatAsync();
  const replies = Array.from({ length: count }, (_, i) => replyOf(chat.id, i + 1, `reply ${i} `.repeat(400),
    { output: MissingValuesRepairTests.SHARED, rows: [1] }));
  for (const reply of replies) {
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    Assert.isTrue(StoredValues.isStored(await readJsonAsync(host, reply.id)));
  }
  await keepAsync(host);
  return replies;
}

async function keepAsync(host: CoreHost): Promise<void> {
  await host.context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [olderOf(host)]));
}

function sourceOf(kept: ReadonlyMap<string, string>): IStoredContentSource {
  return { read: (_, hash) => StoredValues.restored(hash, kept.get(hash) ?? "") };
}

function olderOf(host: CoreHost): string {
  return join(host.context.dataDirectory, "older.sqlite");
}

function fileOf(host: CoreHost): string {
  return join(host.context.dataDirectory, TestDatabase.FILE_NAME);
}

function findMissing(host: CoreHost): string {
  const found = spawnSync(process.execPath, ["-e", MissingValues.script, fileOf(host), olderOf(host)], { encoding: "utf8" });
  Assert.areEqual("0 ", `${String(found.status)} ${found.stderr}`);
  return found.stdout;
}

function readDamaged(kept: ReadonlyMap<string, string>, hash: string, state: string): PreparedContent | null {
  const [lost, other] = [...kept.keys()];
  if (hash !== lost)
    return StoredValues.restored(hash, kept.get(hash) ?? "");
  if (state === "damaged")
    throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
  return StoredValues.restored(hash, state === "other" ? kept.get(other ?? "") ?? "" : state);
}

function replyOf(chatId: string, sequence: number, text: string, payload: JsonValue): Message {
  return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Command, text, payload, "t")],
    new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
}

async function runAsync(host: CoreHost, statement: string): Promise<void> {
  await host.context.database.connection.executeAsync(new SqlQuery(statement));
}

async function countAsync(host: CoreHost, table: string): Promise<number> {
  const [record] = await host.context.database.connection.queryAsync(new SqlQuery(`SELECT count(*) AS count FROM ${table}`));
  return record?.readInteger(Resources.countColumn) ?? -1;
}

async function readAsync(host: CoreHost, replies: readonly Message[]): Promise<string> {
  const read: (Message | null)[] = [];
  for (const reply of replies)
    read.push(await host.messages.findAsync(reply.id));
  return JSON.stringify(read.map(t => t?.toJson()));
}

async function readJsonAsync(host: CoreHost, id: string): Promise<string> {
  const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM messages WHERE id = ?", [id]));
  return record?.readString(Resources.jsonColumn) ?? "";
}

async function readContentsAsync(host: CoreHost): Promise<ReadonlyMap<string, string>> {
  const records = await host.context.database.connection.queryAsync(new SqlQuery("SELECT hash, hex(data) AS data FROM messageContents ORDER BY id"));
  return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readString(Resources.dataColumn)]));
}

async function readLengthsAsync(host: CoreHost): Promise<readonly number[]> {
  const records = await host.context.database.connection.queryAsync(new SqlQuery("SELECT length AS count FROM messageContents ORDER BY length"));
  return records.map(t => t.readInteger(Resources.countColumn));
}
