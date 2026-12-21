/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataException } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageQuery, MessageReach, Resources, StoredValues } from "@noldova/teamrun.core";
import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessagePageParams,
  MessageStatus,
  ObservedSettings,
  Provenance,
  ReplyPanel,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { ReplyReads } from "../../fixtures/reply-reads.fixture.js";

@TestClass
export class StoredValuesTests {
  private static readonly TIME: string = "2026-12-21T00:00:00.000Z";
  private static readonly OUTPUT: string = Array.from({ length: 400 }, (_, i) => `line ${i} of the build output`).join("\n");
  private static readonly ANSWER: string = "The answer the person reads. ".repeat(200);
  private static readonly FILES: readonly string[] = Array.from({ length: 500 }, (_, i) => `src/folder-${i % 7}/file-${i}.ts`);

  @TestMethod
  public async keepsTheLongValuesOfASettledReplyOnceAndReadsThemBackWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);

    await host.messages.insertAsync(reply);

    const json = await StoredValuesTests.readJsonAsync(host, "reply-1");
    Assert.isTrue(json.includes(Resources.storedMarker));
    Assert.isTrue(json.includes(StoredValuesTests.ANSWER));
    Assert.isFalse(json.includes(StoredValuesTests.OUTPUT));
    Assert.isTrue(json.length < JSON.stringify(reply.toJson()).length / 2);
    Assert.areEqual(2, await StoredValuesTests.countContentsAsync(host));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson()));
    const page = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 10));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify(page.messages.find(t => t.id === "reply-1")?.toJson()));
  }

  @TestMethod
  public async everyReadGivesTheSameResultWithTheLongValuesKeptApartAsWithTheMessageWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const running = await OpenReply.createAsync(host);
    const steps = Array.from({ length: 60 }, (_, i) => ({ text: `Step ${i} of a plan long enough to be kept apart`, status: i < 59 ? "Completed" : "InProgress",
      activeText: null }));
    const changes = Array.from({ length: 40 }, (_, i) => ({ path: `/work/part-${i}.txt`, kind: "update", diff: `-old ${i}\n+new ${i}\n`.repeat(20) }));
    const reply = running.withDetails([new MessageDetail(0, DetailKind.Plan, "plan", { steps, explanation: null }, "t"),
      ...running.details.filter(t => t.sequence === 1),
      new MessageDetail(2, DetailKind.Command, "ls", { command: "ls", output: StoredValuesTests.OUTPUT, ratio: 0.5 }, "t"),
      new MessageDetail(3, DetailKind.FileChange, "a.txt", { changes }, "t"),
      ...running.details.filter(t => t.sequence === OpenReply.TEXT)]).withStatus(MessageStatus.Completed, "t");
    await host.messages.updateAsync(reply);
    const reads = new ReplyReads(host, reply);
    const stored = await StoredValuesTests.readJsonAsync(host, reply.id);
    const kept: string[] = [];
    for (const name of ReplyReads.NAMES)
      kept.push(await reads.readAsync(name));

    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [JSON.stringify(reply.toJson()), reply.id]));

    Assert.isTrue(StoredValues.isStored(stored) && stored.length < JSON.stringify(reply.toJson()).length / 2);
    for (const [index, name] of ReplyReads.NAMES.entries())
      Assert.areEqual(await reads.readAsync(name), kept[index], name);
  }

  @TestMethod
  public async readsTheWholeStoredValueOfADetailForTheWindowAndItsCopyButton(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));

    const parts: string[] = [];
    for (let offset = 0; ;) {
      const range = await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 1, "$.\"payload\".\"output\"", offset));
      parts.push(range.text);
      if (range.isEnd)
        break;
      offset = range.next;
    }
    const files = await host.messages.readCutAsync(new MessageContentReadParams("reply-1", 2, "$.\"payload\".\"files\"", 0));

    Assert.isTrue(parts.join(String.empty) === StoredValuesTests.OUTPUT);
    Assert.areEqual(StoredValuesTests.FILES.slice(0, 3).join(), [files.value].flat().slice(0, 3).join());
    const answer = (await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, "$.\"text\"", 0))).text;
    Assert.isTrue(answer.length > 0 && StoredValuesTests.ANSWER.startsWith(answer));
  }

  @TestMethod
  public async keepsAReplyUnderWayWholeUntilItSettles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const running = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Running);
    await host.messages.insertAsync(running);
    const whileRunning = await StoredValuesTests.readJsonAsync(host, "reply-1");
    const storedWhileRunning = await StoredValuesTests.countContentsAsync(host);

    await host.messages.updateFoundAsync(running.withStatus(MessageStatus.Completed, StoredValuesTests.TIME));

    Assert.isFalse(whileRunning.includes(Resources.storedMarker));
    Assert.areEqual(0, storedWhileRunning);
    Assert.isTrue((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes(Resources.storedMarker));
  }

  @TestMethod
  public async keepsAValueTwoMessagesShareUntilTheLastOfThemIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-2", 2, MessageStatus.Completed));
    const shared = await StoredValuesTests.countContentsAsync(host);

    await StoredValuesTests.deleteAsync(host, "reply-1");
    const kept = await StoredValuesTests.countContentsAsync(host);
    await StoredValuesTests.deleteAsync(host, "reply-2");

    Assert.areEqual(2, shared);
    Assert.areEqual(2, kept);
    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
  }

  @TestMethod
  public async stopsUsingTheValuesAReplyNoLongerHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);
    await host.messages.insertAsync(reply);

    await host.messages.updateFoundAsync(reply.withDetails(reply.details.slice(0, 1), false));

    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
    Assert.isFalse((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes(Resources.storedMarker));
  }

  @TestMethod
  public async keepsAChangeOfManyShortDiffsApartWithEveryPathStillInTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const changes = Array.from({ length: 40 }, (_, i) => ({ path: `src/part-${i}.ts`, kind: "update", diff: `-old line ${i}\n+new line ${i}\n`.repeat(12),
      lines: [`-old line ${i}`, `+new line ${i}`] }));
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.FileChange, "changed files", { changes, status: "completed" }, StoredValuesTests.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    StoredValuesTests.TIME, StoredValuesTests.TIME, StoredValuesTests.TIME);

    await host.messages.insertAsync(reply);

    const json = await StoredValuesTests.readJsonAsync(host, "reply-1");
    const panel = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 5), ReplyPanel.Changes);
    Assert.isTrue(json.length < JSON.stringify(reply.toJson()).length / 2);
    Assert.isTrue(changes.every(t => json.includes(t.path) && !json.includes(t.diff)));
    Assert.areEqual(1, await StoredValuesTests.countContentsAsync(host));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson()));
    Assert.areEqual(changes.map(t => t.path).join(), panel.replies.flatMap(t => t.files.map(file => file.path)).join());
  }

  @TestMethod
  public async readsAStoredValueInsideAListOfListsBackInItsPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "a table", { rows: [[...StoredValuesTests.FILES], ["short"]] }, StoredValuesTests.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    StoredValuesTests.TIME, StoredValuesTests.TIME, StoredValuesTests.TIME);

    await host.messages.insertAsync(reply);

    Assert.isFalse((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes("src/folder-2/file-499.ts"));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson()));
  }

  @TestMethod
  public async readsStoredValuesWholeThroughAQueryThatJoinsNoReplyAndInsideATransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);
    await host.messages.insertAsync(reply);
    const params = new MessageContentReadParams("reply-1", 1, "$.\"payload\".\"output\"", 0);

    const [record] = await host.context.messageTable.queryAsync(new MessageQuery("SELECT json FROM messages WHERE id = 'reply-1'", [], MessageReach.none));
    const first = await host.context.database.connection.runInTransactionAsync(t => host.messages.readContentAsync(params, t));

    Assert.areEqual(JSON.stringify(reply.toJson()), record?.readString(Resources.jsonColumn));
    Assert.isTrue(StoredValuesTests.OUTPUT.startsWith(first.text) && first.text.length > 0);
  }

  @TestMethod
  public async refusesToReadAStoredListAsText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));

    await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 2, "$.\"payload\".\"files\"", 0)), ServiceException);
  }

  @TestMethod
  public async refusesToPointAMessageAtAValueTheDatabaseDidNotKeep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const running = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Running);
    await host.messages.insertAsync(running);
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TEMP TRIGGER lose AFTER INSERT ON messageContents "
      + "BEGIN DELETE FROM messageContents WHERE id = new.id; END"));
    const json = JSON.stringify(running.withStatus(MessageStatus.Completed, StoredValuesTests.TIME).toJson());

    await Assert.throwsAsync(() => connection.runInTransactionAsync(t => new StoredValues().compactAsync("reply-1", json, t)), DataException);
  }

  @TestMethod
  public async readsRowsThatAreNotMessagesAsTheyAre(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const texts = [`[{${Resources.storedMarker}1}]`, `{${Resources.storedMarker}1}`, `{${Resources.storedMarker}1,"details":7}`];
    const connection = host.context.database.connection;
    const records = (await Promise.all(texts.map(t => connection.queryAsync(new SqlQuery("SELECT ? AS json", [t]))))).flat();

    const read = await new StoredValues().expandAsync(records, t => connection.queryAsync(t));

    Assert.areEqual(texts.join("\n"), read.map(t => t.readString(Resources.jsonColumn)).join("\n"));
  }

  @TestMethod
  public async leavesARowWithoutStepsAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Running));
    const json = "{\"id\":\"reply-1\"}";

    const compact = await host.context.database.connection.runInTransactionAsync(t => new StoredValues().compactAsync("reply-1", json, t));

    Assert.areEqual(json, compact);
    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
  }

  @TestMethod
  public readsADamagedStepWithWhatItsStoredEntriesStillName(): void {
    const contents = new Map([[1, "the whole row"]]);
    const detail = { kind: "Command", text: "t", payload: { rows: ["head", "b"], count: 3 }, [Resources.storedSizeField]: 50, [Resources.storedValuesField]: [
      "damaged",
      { [Resources.pathField]: ["payload", "rows", 0], [Resources.contentField]: 1 },
      { [Resources.pathField]: ["payload", true, "missing"], [Resources.contentField]: 1 },
      { [Resources.pathField]: ["payload", "count", "deeper"], [Resources.contentField]: 1 },
      { [Resources.pathField]: ["text"], [Resources.contentField]: "1" }
    ] };
    const ids = new Set<number>();
    StoredValues.collectDetailIds("not a step", ids);
    StoredValues.collectDetailIds(detail, ids);

    Assert.areEqual(JSON.stringify({ kind: "Command", text: "t", payload: { rows: ["the whole row", "b"], count: 3 } }),
      JSON.stringify(StoredValues.expandedDetail(detail, contents)));
    Assert.areEqual("[1]", JSON.stringify([...ids]));
    Assert.areEqual("\"not a step\"", JSON.stringify(StoredValues.expandedDetail("not a step", contents)));
    Assert.areEqual("[1]", JSON.stringify(StoredValues.expanded([1], contents)));
    Assert.areEqual("{\"id\":\"m\"}", JSON.stringify(StoredValues.expanded({ id: "m" }, contents)));
    Assert.areEqual("{\"id\":\"m\"}", JSON.stringify(StoredValues.expanded({ id: "m", [Resources.storedLengthField]: 9 }, contents)));
  }

  public static reply(chatId: string, id: string, sequence: number, status: MessageStatus): Message {
    return new Message(id, chatId, sequence, MessageAuthor.Provider, null, status, [
      new MessageDetail(0, DetailKind.Text, StoredValuesTests.ANSWER, null, StoredValuesTests.TIME),
      new MessageDetail(1, DetailKind.Command, StoredValuesTests.OUTPUT,
        { command: "npm run build", output: StoredValuesTests.OUTPUT }, StoredValuesTests.TIME),
      new MessageDetail(2, DetailKind.FileChange, "changed files", { files: [...StoredValuesTests.FILES], status: "completed" }, StoredValuesTests.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    StoredValuesTests.TIME, StoredValuesTests.TIME, status === MessageStatus.Completed ? StoredValuesTests.TIME : null);
  }

  private static async readJsonAsync(host: CoreHost, id: string): Promise<string> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM messages WHERE id = ?", [id]));
    Assert.isDefined(record);
    return record.readString(Resources.jsonColumn);
  }

  private static async countContentsAsync(host: CoreHost): Promise<number> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageContents"));
    Assert.isDefined(record);
    return record.readInteger(Resources.countColumn);
  }

  private static async deleteAsync(host: CoreHost, id: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [id]));
  }
}
