/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { constants, zstdCompressSync } from "node:zlib";

import { basename } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { MessageQuery, MessageReach, Resources, SearchIndexRebuild, StoredValues } from "@noldova/teamrun.core";
import {
  ChatIdParams,
  DetailKind,
  Message,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessageListParams,
  MessagePageParams,
  MessageStatus,
  ObservedSettings,
  Provenance,
  ReplyPanel,
  RequestedSettings,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { LongPayloads } from "../../fixtures/long-payloads.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { ReplyReads } from "../../fixtures/reply-reads.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";

@TestClass
export class StoredValuesTests {
  private static readonly TIME: string = "2026-12-21T00:00:00.000Z";
  private static readonly MARKER: string = "\"storedValues\":";
  private static readonly OUTPUT: string = Array.from({ length: 400 }, (_, i) => `line ${i} of the build output`).join("\n");
  private static readonly ANSWER: string = "The answer the person reads. ".repeat(200);
  private static readonly FILES: readonly string[] = Array.from({ length: 500 }, (_, i) => `src/folder-${i % 7}/file-${i}.ts`);

  @TestMethod
  public async keepsTheLongValuesOfASettledReplyOnceAndReadsThemBackWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);

    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();

    const json = await StoredValuesTests.readJsonAsync(host, "reply-1");
    Assert.isTrue(json.includes(StoredValuesTests.MARKER));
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
    const running = OpenReply.withSubAgentDone(await OpenReply.createAsync(host));
    const steps = Array.from({ length: 60 }, (_, i) => ({ text: `Step ${i} of a plan long enough to be kept apart`, status: i < 59 ? "Completed" : "InProgress",
      activeText: null }));
    const changes = Array.from({ length: 40 }, (_, i) => ({ path: `/work/part-${i}.txt`, kind: "update", diff: `-old ${i}\n+new ${i}\n`.repeat(20) }));
    const reply = running.withDetails([new MessageDetail(0, DetailKind.Plan, "plan", { steps, explanation: null }, "t"),
      ...running.details.filter(t => t.sequence === 1),
      new MessageDetail(2, DetailKind.Command, "ls", { command: "ls", output: StoredValuesTests.OUTPUT, ratio: 0.5 }, "t"),
      new MessageDetail(3, DetailKind.FileChange, "a.txt", { changes }, "t"),
      ...running.details.filter(t => t.sequence === OpenReply.TEXT)]).withStatus(MessageStatus.Completed, "t");
    await host.messages.updateAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const reads = new ReplyReads(host, reply);
    const stored = await StoredValuesTests.readJsonAsync(host, reply.id);
    const kept: string[] = [];
    for (const name of ReplyReads.NAMES)
      kept.push(await reads.readAsync(name));

    await StoredValuesTests.writeWholeAsync(host, reply);

    Assert.isTrue(StoredValues.isStored(stored) && stored.length < JSON.stringify(reply.toJson()).length / 2);
    for (const [index, name] of ReplyReads.NAMES.entries())
      Assert.areEqual(await reads.readAsync(name), kept[index], name);
  }

  @TestMethod
  public async readsTheWholeStoredValueOfADetailForTheWindowAndItsCopyButton(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();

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
    await host.context.messageShortening.whenEndedAsync();
    const whileRunning = await StoredValuesTests.readJsonAsync(host, "reply-1");
    const storedWhileRunning = await StoredValuesTests.countContentsAsync(host);

    await host.messages.updateFoundAsync(running.withStatus(MessageStatus.Completed, StoredValuesTests.TIME));
    await host.context.messageShortening.whenEndedAsync();

    Assert.isFalse(whileRunning.includes(StoredValuesTests.MARKER));
    Assert.areEqual(0, storedWhileRunning);
    Assert.isTrue((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes(StoredValuesTests.MARKER));
  }

  @TestMethod
  public async keepsAValueTwoMessagesShareUntilTheLastOfThemIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-2", 2, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();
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
    await host.context.messageShortening.whenEndedAsync();

    await host.messages.updateFoundAsync(reply.withDetails(reply.details.slice(0, 1), false));
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
    Assert.isFalse((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes(StoredValuesTests.MARKER));
  }

  @TestMethod
  public async keepsAChangeOfManyShortDiffsApartWithOnlyItsFirstPathStillInTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const changes = Array.from({ length: 40 }, (_, i) => ({ path: `src/part-${i}.ts`, kind: "update", diff: `-old line ${i}\n+new line ${i}\n`.repeat(12),
      lines: [`-old line ${i}`, `+new line ${i}`] }));
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.FileChange, "changed files", { changes, status: "completed" }, StoredValuesTests.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    StoredValuesTests.TIME, StoredValuesTests.TIME, StoredValuesTests.TIME);

    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();

    const json = await StoredValuesTests.readJsonAsync(host, "reply-1");
    const panel = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 5), ReplyPanel.Changes);
    Assert.isTrue(json.length < JSON.stringify(reply.toJson()).length / 2);
    Assert.areEqual("src/part-0.ts", changes.map(t => t.path).filter(t => json.includes(t)).join());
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
    await host.context.messageShortening.whenEndedAsync();

    Assert.isFalse((await StoredValuesTests.readJsonAsync(host, "reply-1")).includes("src/folder-2/file-499.ts"));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await host.messages.findAsync("reply-1"))?.toJson()));
  }

  @TestMethod
  public async readsStoredValuesWholeThroughAQueryThatJoinsNoReplyAndInsideATransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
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
    await host.context.messageShortening.whenEndedAsync();

    await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 2, "$.\"payload\".\"files\"", 0)), ServiceException);
  }

  @TestMethod
  @TestData("half an emoji at its end", String.empty, "a", 3_999, "\ud83d")
  @TestData("the other half at its start", "\ude00", "a", 3_999, String.empty)
  @TestData("a replacement character", String.empty, "a", 3_999, "\ufffd")
  @TestData("an emoji where its head ends", `${"a".repeat(199)}\ud83d\ude00`, "b", 3_000, String.empty)
  @TestData("a blank start", String.empty, " ", 3_000, "text")
  @TestData("only spaces", String.empty, " ", 3_000, String.empty)
  @TestData("controls and line separators", String.empty, "\u0000\u2028\u2029\"\\\n", 500, String.empty)
  public async readsBackTheSameTextWrittenNewAndStoredByTheReclaim(_: string, start: string, fill: string, count: number,
    end: string): Promise<void> {
    const text = `${start}${fill.repeat(count)}${end}`;
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const list = [text, "\ud83d", "\ufffd"];
    const reply = StoredValuesTests.withPayload(chat.id, 1, { output: text, list, items: [{ path: text, status: "x" }, { path: "\ude00", diff: text }] }, text);
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const written = await StoredValuesTests.readWholeAsync(host, reply.id);

    await StoredValuesTests.reclaimAsync(host, reply);

    const json = JSON.stringify(reply.toJson());
    Assert.areEqual(json, written);
    Assert.areEqual(json, await StoredValuesTests.readWholeAsync(host, reply.id));
    Assert.areEqual(json, JSON.stringify((await host.messages.findAsync(reply.id))?.toJson()));
    const read = await host.messages.readContentAsync(new MessageContentReadParams(reply.id, 0, "$.\"payload\".\"output\"", 0));
    Assert.areEqual(JSON.stringify(text), JSON.stringify(read.text));
  }

  @TestMethod
  public async keepsTextsApartThatDifferOnlyInAHalfPairAndAReplacementCharacter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const texts = ["\ud83d", "\ude00", "\ufffd"].map(t => `${"a".repeat(3_999)}${t}`);
    for (const [index, text] of texts.entries())
      await host.messages.insertAsync(StoredValuesTests.withPayload(chat.id, index + 1, { output: text }));
    await host.context.messageShortening.whenEndedAsync();

    const read = (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => JSON.stringify(t.details[0]?.payload));

    Assert.areEqual(3, await StoredValuesTests.countContentsAsync(host));
    Assert.areEqual(texts.map(t => JSON.stringify({ output: t })).join("\n"), read.join("\n"));
  }

  @TestMethod
  public async keepsAMessageWholeWhenTheDatabaseDidNotKeepItsValueOrItsStoredCopyIsDamaged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TEMP TRIGGER lose AFTER INSERT ON messageContents "
      + "BEGIN DELETE FROM messageContents WHERE id = new.id; END"));
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();
    await connection.executeAsync(new SqlQuery("DROP TRIGGER lose"));
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-2", 2, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();
    await connection.executeAsync(new SqlQuery("UPDATE messageContents SET data = x'00'"));

    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-3", 3, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();

    const [lost, stored, damaged] = await Promise.all(["reply-1", "reply-2", "reply-3"].map(t => StoredValuesTests.readJsonAsync(host, t)));
    Assert.areEqual(JSON.stringify(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed).toJson()), lost);
    Assert.isTrue(Object.isString(stored) && StoredValues.isStored(stored));
    Assert.areEqual(JSON.stringify(StoredValuesTests.reply(chat.id, "reply-3", 3, MessageStatus.Completed).toJson()), damaged);
  }

  @TestMethod
  public async usesAValueTheDatabaseHoldsWithOtherBytesForTheSameText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    const reply = StoredValuesTests.withPayload(chat.id, 1, { output: StoredValuesTests.OUTPUT });
    const other = zstdCompressSync(JSON.stringify(StoredValuesTests.OUTPUT), { params: { [constants.ZSTD_c_compressionLevel]: 19 } }).toString("hex");
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    await connection.executeAsync(new SqlQuery("UPDATE messageContents SET data = unhex(?)", [other]));

    await host.messages.insertAsync(StoredValuesTests.withPayload(chat.id, 2, { output: StoredValuesTests.OUTPUT }));
    await host.context.messageShortening.whenEndedAsync();

    const [short] = await connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messages WHERE storedLength IS NOT NULL"));
    Assert.areEqual(2, short?.readInteger(Resources.countColumn));
    Assert.areEqual(1, await StoredValuesTests.countContentsAsync(host));
    Assert.areEqual(JSON.stringify(reply.toJson()), await StoredValuesTests.readWholeAsync(host, reply.id));
  }

  @TestMethod
  public async keepsAMessageWholeWhenItsShortFormIsNoShorter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.withPayload(chat.id, 1, { changes: [{ path: `/${"long/".repeat(600)}`, kind: "add" }] });

    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(JSON.stringify(reply.toJson()), await StoredValuesTests.readJsonAsync(host, reply.id));
    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
  }

  @TestMethod
  public async keepsLittleOfALongListOfFilesWithShortPaths(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const changes = Array.from({ length: 20_000 }, (_, i) => ({ path: `src/part-${i}.ts`, kind: "add", diff: null }));
    const reply = StoredValuesTests.withPayload(chat.id, 1, { changes });

    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();

    Assert.isTrue((await StoredValuesTests.readJsonAsync(host, reply.id)).length < Resources.storedValueLength);
    Assert.areEqual(JSON.stringify(reply.toJson()), await StoredValuesTests.readWholeAsync(host, reply.id));
  }

  @TestMethod
  public async everyTextAStatementLooksForInAMessageIsOneAShortMessageKeeps(): Promise<void> {
    const statements = Object.entries(Resources).filter(([name]) => name !== "selectFactsOfIndexes" && name !== "fillMessageFacts")
      .flatMap(([, value]) => [value].flat()).filter(t => Object.isString(t) && !t.startsWith("CREATE "));
    const searched = new Set(statements.flatMap(t => [...t.matchAll(/instr\((?:lower\()?(?:\w+\.)?json\)?, '([^']+)'\)/g)].map(u => String(u[1]))));
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;

    Assert.areEqual([" -> ", ".markdown\"", ".md\"", ".txt\"", "push"].join("|"), [...searched].sort().join("|"));
    for (const text of searched) {
      const [entry, ...others] = Resources.searchedTexts.filter(t => t.pattern.test(text));
      Assert.isDefined(entry, text);
      Assert.areEqual(0, others.length, text);
      const [found] = await connection.queryAsync(new SqlQuery("SELECT instr(?, ?) > 0 AS count", [JSON.stringify([entry.mark]), text]));
      Assert.areEqual(1, found?.readInteger(Resources.countColumn), text);
    }
  }

  @TestMethod
  @TestData("push", { output: `${"x".repeat(3_000)} git push origin` })
  @TestData(" -> ", { output: `${"x".repeat(3_000)} a -> b` })
  @TestData(".md\"", { changes: LongPayloads.changesOf("NOTES.MD") })
  @TestData(".markdown\"", { changes: LongPayloads.changesOf("notes.Markdown") })
  @TestData(".txt\"", { files: [...Array.from({ length: 300 }, (_, i) => `src/file-${i}.ts`), "notes.txt"] })
  public async findsInAShortMessageEachTextItsWholeJsonHoldsAndNoOther(text: string, payload: JsonValue): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.withPayload(chat.id, 1, payload);
    const columns = Resources.searchedTexts.map(() => `(instr(lower(json), lower(?)) > 0)`).join(" || ");
    const texts = ["push", " -> ", ".md\"", ".markdown\"", ".txt\""];
    const statement = `SELECT ${columns} AS text FROM (SELECT ? AS json)`;
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const short = await StoredValuesTests.readJsonAsync(host, reply.id);

    const read = await Promise.all([short, JSON.stringify(reply.toJson())]
      .map(async t => (await host.context.database.connection.queryAsync(new SqlQuery(statement, [...texts, t])))[0]?.readString(Resources.textColumn)));

    Assert.isTrue(StoredValues.isStored(short));
    Assert.areEqual(read[1], read[0]);
    Assert.areEqual("1", read[0]?.[texts.indexOf(text)]);
  }

  @TestMethod
  public async findsAMessageAReplyTookInWhenItIsStoredShort(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const message = new Message("taken", chat.id, 1, MessageAuthor.User, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Text, StoredValuesTests.ANSWER, { steered: true, [ProtocolResources.steeredIntoField]: "reply-1" }, StoredValuesTests.TIME),
      new MessageDetail(1, DetailKind.Command, "a build", { output: StoredValuesTests.OUTPUT }, StoredValuesTests.TIME)
    ], null, StoredValuesTests.TIME, null, StoredValuesTests.TIME);
    await host.messages.insertAsync(message);
    await host.context.messageShortening.whenEndedAsync();

    const taken = await host.messages.listTakenInAsync(chat.id, ["reply-1"], StoredValuesTests.TIME);
    const others = await host.messages.listTakenInAsync(chat.id, ["reply-2"], StoredValuesTests.TIME);

    Assert.isTrue(StoredValues.isStored(await StoredValuesTests.readJsonAsync(host, message.id)));
    Assert.areEqual(JSON.stringify([message.toJson()]), JSON.stringify(taken.map(t => t.toJson())));
    Assert.areEqual(0, others.length);
  }

  @TestMethod
  public async findsTheSamePushesDocumentsAndFoldersInShortMessagesAsInWholeOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const running = await OpenReply.createAsync(host);
    const folder = `/${"work/".repeat(30)}`;
    const changes = [...Array.from({ length: 60 }, (_, i) => ({ path: `${folder}part-${i}.ts`, kind: "add", diff: null })),
      { path: `${folder}guide.md`, kind: "add", diff: null }];
    const reply = running.withDetails([new MessageDetail(0, DetailKind.FileChange, "changed", { changes }, "t"),
      new MessageDetail(1, DetailKind.Command, "send", { output: `${StoredValuesTests.OUTPUT}\n  main -> main` }, "t")])
      .withStatus(MessageStatus.Completed, "t");
    const readAsync = async (): Promise<string> => JSON.stringify([
      (await host.messages.readTeammateWorkAsync(reply.teammateId ?? String.empty)).toJson(),
      (await host.context.messageTable.queryAsync(new MessageQuery(Resources.selectEarlierReplies, [String.empty, 5], MessageReach.none)))
        .map(t => t.readInteger(Resources.mayPushColumn)),
      (await host.messages.listWrittenFoldersAsync(reply.chatId, null)).folders,
      (await host.messages.listTeammateLastRepliesAsync()).map(t => t.toJson())]);
    await host.messages.updateAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const isStored = StoredValues.isStored(await StoredValuesTests.readJsonAsync(host, reply.id));
    const short = await readAsync();

    await StoredValuesTests.writeWholeAsync(host, reply);

    Assert.isTrue(isStored);
    Assert.isTrue(short.includes("guide.md") && short.includes("[1]"));
    Assert.areEqual(await readAsync(), short);
  }

  @TestMethod
  @TestData("an unfinished step late in a long plan", DetailKind.Plan, { steps: LongPayloads.stepsOf(["Completed", "InProgress"]) })
  @TestData("a finished long plan", DetailKind.Plan, { steps: LongPayloads.stepsOf(["Completed", "Completed"]) })
  @TestData("a step without a status", DetailKind.Plan, { steps: [...LongPayloads.stepsOf(["Completed"]), { text: "last" }] })
  @TestData("a plan of spaces", DetailKind.Plan, { text: " ".repeat(3_000) })
  @TestData("a plan that starts with spaces", DetailKind.Plan, { text: `${" ".repeat(3_000)}plan` })
  @TestData("a file after blank paths", DetailKind.FileChange, { changes: [...LongPayloads.changesOf(" "), { path: "a.ts", kind: "add", diff: null }] })
  @TestData("only blank paths", DetailKind.FileChange, { changes: Array.from({ length: 100 }, () => ({ path: " ", kind: "add", diff: null })) })
  @TestData("a long path", DetailKind.Note, { tool: "Write", input: { file_path: `/${"a/".repeat(2_000)}b`, content: "x".repeat(3_000) } })
  @TestData("a long reason a checkpoint was refused", DetailKind.Note, { [ProtocolResources.checkpointReasonField]: "why ".repeat(1_000),
    output: "x".repeat(3_000) })
  public async listsTheSameRepliesInEachPanelAndTheSameRefusal(name: string, kind: DetailKind, payload: JsonValue): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies = [1, 2].map(t => StoredValuesTests.withPayload(chat.id, t, payload, "step", kind));
    const readAsync = async (): Promise<string> => JSON.stringify([
      ...await Promise.all([ReplyPanel.Activity, ReplyPanel.Changes, ReplyPanel.Plan, ReplyPanel.SubAgents].map(async t =>
        (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 5), t)).toJson())),
      await host.messages.findEarlierCheckpointRefusalAsync(chat.id, 9)]);
    for (const reply of replies)
      await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const short = await readAsync();

    for (const reply of replies)
      await StoredValuesTests.writeWholeAsync(host, reply);

    Assert.areEqual(await readAsync(), short, name);
  }

  @TestMethod
  public async neverReadsAnotherMessagesValueWhenAWriterComesBetweenAMessageAndItsValues(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.withPayload(chat.id, 1, { output: `one\n${StoredValuesTests.OUTPUT}` });
    const next = StoredValuesTests.withPayload(chat.id, 2, { output: `two\n${StoredValuesTests.OUTPUT}` });
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    const connection = host.context.database.connection;
    const writes: Promise<void>[] = [];
    using _ = new StatementTrap(connection, t => {
      if (t.text === Resources.selectMessageById && writes.length === 0)
        writes.push(connection.runInTransactionAsync(async u => {
          await u.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [reply.id]));
          await host.messages.insertAsync(next, u);
        }));
      return t;
    });

    const read = await host.messages.findAsync(reply.id);
    await Promise.all(writes);

    Assert.areEqual(1, writes.length);
    Assert.isTrue(Object.isNull(read) || JSON.stringify(read.toJson()) === JSON.stringify(reply.toJson()));
    Assert.areEqual(JSON.stringify(next.toJson()), JSON.stringify((await host.messages.findAsync(next.id))?.toJson()));
  }

  @TestMethod
  public async copiesAValueWholeWhenTheReclaimStoresItWhileItIsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed);
    await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    await StoredValuesTests.writeWholeAsync(host, reply);
    const connection = host.context.database.connection;
    for (const read of [
      async (): Promise<string> => (await host.messages.readContentAsync(new MessageContentReadParams(reply.id, 1, "$.\"payload\".\"output\"", 0))).text,
      async (): Promise<string> =>
        JSON.stringify((await host.messages.readCutAsync(new MessageContentReadParams(reply.id, 2, "$.\"payload\".\"files\"", 0))).value)
    ]) {
      const whole = await read();
      await StoredValuesTests.writeWholeAsync(host, reply);
      const writes: Promise<void>[] = [];
      {
        using _ = new StatementTrap(connection, t => {
          if (t.text === Resources.selectStoredDetail && writes.length === 0)
            writes.push(connection.runInTransactionAsync(async u => {
              const compact = await new StoredValues().compactAsync(reply.id, JSON.stringify(reply.toJson()), u);
              await u.executeAsync(new SqlQuery(Resources.compactMessage, [compact.json, compact.storedLength, reply.id]));
            }));
          return t;
        });
        Assert.areEqual(whole, await read());
      }
      await Promise.all(writes);
      Assert.areEqual(1, writes.length);
      Assert.isTrue(StoredValues.isStored(await StoredValuesTests.readJsonAsync(host, reply.id)));
      Assert.areEqual(whole, await read());
    }
  }

  @TestMethod
  @TestData("UPDATE messageContents SET data = x'28b52ffd00' WHERE id IN (SELECT contentId FROM messageContentUses WHERE messageId = 'reply-2')", 1, true)
  @TestData("DELETE FROM messageContents WHERE id IN (SELECT contentId FROM messageContentUses WHERE messageId = 'reply-2')", 1, true)
  @TestData("UPDATE messages SET json = replace(json, '\"content\":', '\"content\":\"x\",\"was\":') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = replace(json, '\"path\":[\"payload\"', '\"path\":[\"gone\"') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = replace(json, '\"path\":[\"payload\",\"output\"]', '\"path\":[\"kind\",\"output\"]') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = replace(json, '\"path\":[\"payload\",\"output\"]', "
    + "'\"path\":[\"payload\",\"rows\",\"x\"]') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = replace(json, '\"storedValues\":[{', '\"storedValues\":[7,{') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].storedValues', 7) WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].storedValues', json('[]')) WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].storedValues[0].content', "
    + "(SELECT json_extract(json, '$.details[1].storedValues[0].content') FROM messages WHERE id = 'reply-1')) WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_set(json, '$.details[1].storedValues', "
    + "json((SELECT json_extract(json, '$.details[1].storedValues') FROM messages WHERE id = 'reply-1'))) WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].storedHash') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].storedValues') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].storedValues', '$.details[1].storedSize') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].storedValues', '$.details[1].storedHash') WHERE id = 'reply-2'", 1, false)
  @TestData("UPDATE messageContents SET data = (SELECT c.data FROM messageContents c JOIN messageContentUses u ON u.contentId = c.id "
    + "WHERE u.messageId = 'reply-1') WHERE id IN (SELECT contentId FROM messageContentUses WHERE messageId = 'reply-2')", 1, true)
  @TestData("UPDATE messages SET json = substr(json, 1, length(json) - 20) WHERE id = 'reply-2'", 0, false)
  public async showsOnlyADamagedStepOrMessageAsUnreadableBesideItsNeighbours(damage: string, step: number, isMissing: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies = [1, 2, 3].map(t => {
      const reply = StoredValuesTests.withPayload(chat.id, t, { output: `${t}\n${StoredValuesTests.OUTPUT}`, rows: [1] });
      return reply.withDetails([new MessageDetail(0, DetailKind.Text, "Built.", null, "t"),
        ...reply.details.map(u => new MessageDetail(1, u.kind, u.text, u.payload, u.createdAt))]);
    });
    for (const reply of replies)
      await host.messages.insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    await host.context.database.connection.executeAsync(new SqlQuery(damage));

    const page = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 10));

    Assert.areEqual("1,2,3", page.messages.map(t => t.sequence).join());
    Assert.areEqual(JSON.stringify([replies[0], replies[2]].map(t => t?.toJson())),
      JSON.stringify([page.messages[0], page.messages[2]].map(t => t?.toJson())));
    const broken = page.messages[1]?.details[step];
    Assert.areEqual(isMissing ? Resources.storedStepIncomplete : step === 1 ? Resources.storedStepUnreadable : Resources.storedMessageUnreadable, broken?.text);
    Assert.areEqual(step, broken?.sequence);
    Assert.areEqual(step === 1 ? "Built." : broken?.text, page.messages[1]?.details[0]?.text);
    await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams("reply-2", 1, "$.\"payload\".\"output\"", 0)), ServiceException);
  }

  @TestMethod
  public async neverShowsAnotherChatsValueInPlaceOfALostOneWhenItsRowNumberIsUsedAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const connection = host.context.database.connection;
    const lost = StoredValuesTests.withPayload(chat.id, 1, { output: `lost\n${StoredValuesTests.OUTPUT}` });
    const later = StoredValuesTests.withPayload(other.id, 2, { output: `later\n${StoredValuesTests.OUTPUT}` });
    await host.messages.insertAsync(lost);
    await host.context.messageShortening.whenEndedAsync();
    const before = await StoredValuesTests.readContentIdAsync(host);
    await connection.executeAsync(new SqlQuery("DELETE FROM messageContents"));
    await host.messages.insertAsync(later);
    await host.context.messageShortening.whenEndedAsync();
    const after = await StoredValuesTests.readContentIdAsync(host);

    const [message] = (await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 10))).messages;
    const [neighbour] = (await host.messages.pageAsync(new MessagePageParams(other.id, null, null, 10))).messages;

    Assert.areEqual(before, after);
    Assert.areEqual(Resources.storedStepIncomplete, message?.details[0]?.text);
    await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams(lost.id, 0, "$.\"payload\".\"output\"", 0)), ServiceException);
    Assert.areEqual(JSON.stringify(later.toJson()), JSON.stringify(neighbour?.toJson()));
  }

  @TestMethod
  public async readsRowsThatKeepNoStoredValueAsTheyAre(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const texts = [`[{${StoredValuesTests.MARKER}1}]`, `{${StoredValuesTests.MARKER}1}`, `{${StoredValuesTests.MARKER}1,"details":[7]}`,
      `{${StoredValuesTests.MARKER}`, `{"details":[{"payload":{${StoredValuesTests.MARKER}1.0}}]}`];

    const read = await host.context.database.connection.runInTransactionAsync(async t =>
      new StoredValues().expandAsync((await Promise.all(texts.map(u => t.queryAsync(new SqlQuery("SELECT ? AS json", [u]))))).flat(), t));
    const compact = await host.context.database.connection.runInTransactionAsync(t => new StoredValues().compactAsync("m", "[1]", t));

    Assert.areEqual(texts.join("\n"), read.map(t => t.readString(Resources.jsonColumn)).join("\n"));
    Assert.areEqual("[1] null", `${compact.json} ${String(compact.storedLength)}`);
  }

  @TestMethod
  public keepsApartOnlyTheLongTextInAListOfDifferentKindsOfValues(): void {
    const reply = StoredValuesTests.withPayload("c1", 1, { none: [], mixed: [StoredValuesTests.OUTPUT, 1, null] });
    const json = JSON.stringify(reply.toJson());

    const prepared = new StoredValues().prepare(json);

    Assert.areEqual(String(JSON.stringify(StoredValuesTests.OUTPUT).length), prepared.contents.map(t => t.length).join());
    Assert.areEqual(json.length, prepared.storedLength);
    Assert.isTrue(prepared.json.includes("\"none\":[]"));
  }

  @TestMethod
  public async leavesWhatTheListsAndTheSearchKnowOfAMessageAsItIsWhenTheReclaimStoresIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    const replies = Array.from({ length: 60 }, (_, i) => StoredValuesTests.reply(chat.id, `reply-${i + 1}`, i + 1, MessageStatus.Completed));
    await StoredValuesTests.insertWholeAsync(host, replies);
    const [last] = replies.slice(-1);
    Assert.isDefined(last);
    const known = await StoredFacts.readSavedAsync(connection);
    const size = await StoredValuesTests.readIndexSizeAsync(host);

    await StoredValuesTests.reclaimAsync(host, last);

    const stored = (await connection.queryAsync(new SqlQuery("SELECT json FROM messages"))).filter(t => StoredValues.hasStored(t));
    Assert.areEqual(replies.length, stored.length);
    Assert.areEqual(known, await StoredFacts.readSavedAsync(connection));
    Assert.areEqual(size, await StoredValuesTests.readIndexSizeAsync(host));

    await connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await connection.executeAsync(new SqlQuery(Resources.oweIndex));
    Assert.isTrue(await new SearchIndexRebuild(connection, RecordedRests.pace()).runAsync(new AbortController().signal));

    Assert.areEqual(known, await StoredFacts.readSavedAsync(connection));
  }

  @TestMethod
  public async deletesAChatWithoutReadingItsMessagesValues(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(StoredValuesTests.reply(chat.id, "reply-1", 1, MessageStatus.Completed));
    await host.context.messageShortening.whenEndedAsync();
    using trap = new StatementTrap(host.context.database.connection);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(0, trap.count(Resources.selectMessageContentData));
    Assert.areEqual(1, trap.count(Resources.selectMessageIdsByChat));
    Assert.areEqual(0, await StoredValuesTests.countContentsAsync(host));
  }

  @TestMethod
  public async readsTheValuesOfOnlyTheRepliesATeammatesDocumentsComeFrom(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const running = await OpenReply.createAsync(host);
    await host.messages.updateAsync(running.withStatus(MessageStatus.Completed, "a"));
    await host.context.messageShortening.whenEndedAsync();
    const replies = Array.from({ length: 39 }, (_, i) => i + 2).map(sequence => {
      const reply = StoredValuesTests.withPayload(running.chatId, sequence, { changes: [{ path: `/work/${sequence}.md`, kind: "add",
        diff: `${sequence}${"x".repeat(3_000)}` }] }, "changed", DetailKind.FileChange);
      return new Message(reply.id, reply.chatId, sequence, reply.author, null, reply.status, reply.details, reply.provenance, "t", "t",
        `t${String(sequence).padStart(2, "0")}`, [], running.teammateId, "Ada");
    });
    const [last] = replies.slice(-1);
    Assert.isDefined(last);
    await StoredValuesTests.insertWholeAsync(host, replies);
    await StoredValuesTests.reclaimAsync(host, last);
    using trap = new StatementTrap(host.context.database.connection);

    const work = await host.messages.readTeammateWorkAsync(running.teammateId ?? String.empty);

    Assert.areEqual(20, work.documents.length);
    Assert.areEqual(20, trap.count(Resources.selectMessageContentData));
  }

  @TestMethod
  public async readsATeammatesOtherDocumentsWhenAReplyIsDeletedMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const running = await OpenReply.createAsync(host);
    await host.messages.updateAsync(running.withStatus(MessageStatus.Completed, "a"));
    await host.context.messageShortening.whenEndedAsync();
    for (const sequence of [2, 3]) {
      const reply = StoredValuesTests.withPayload(running.chatId, sequence, { changes: [{ path: `/work/${sequence}.md`, kind: "add", diff: "+x" }] },
        "changed", DetailKind.FileChange);
      await host.messages.insertAsync(new Message(reply.id, reply.chatId, sequence, reply.author, null, reply.status, reply.details, reply.provenance, "t", "t",
        `t${sequence}`, [], running.teammateId, "Ada"));
    }
    await host.context.messageShortening.whenEndedAsync();
    let reads = 0;
    using _ = new StatementTrap(host.context.database.connection, t =>
      t.text === Resources.selectMessageById && ++reads === 1 ? new SqlQuery(t.text, ["deleted"]) : t);

    const work = await host.messages.readTeammateWorkAsync(running.teammateId ?? String.empty);

    const names = work.documents.map(t => basename(t.path));
    Assert.isTrue(reads > 1);
    Assert.isTrue(names.includes("2.md"), names.join());
    Assert.isFalse(names.includes("3.md"), names.join());
  }

  public static withPayload(chatId: string, sequence: number, payload: JsonValue, text: string = "ran", kind: DetailKind = DetailKind.Command): Message {
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, kind, text, payload, StoredValuesTests.TIME)],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      StoredValuesTests.TIME, StoredValuesTests.TIME, StoredValuesTests.TIME);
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

  private static async readIndexSizeAsync(host: CoreHost): Promise<string> {
    const statement = "SELECT count(*) || ' ' || sum(length(block)) AS text FROM messageText_data";
    const [size] = await host.context.database.connection.queryAsync(new SqlQuery(statement));
    Assert.isDefined(size);
    return size.readString(Resources.textColumn);
  }

  private static async insertWholeAsync(host: CoreHost, replies: readonly Message[]): Promise<void> {
    await host.context.messageTable.runInTransactionAsync(async t => {
      for (const reply of replies)
        await host.messages.insertAsync(reply, t);
      await t.executeAsync(new SqlQuery("DELETE FROM messageContentUses WHERE contentId = 0"));
    });
  }

  private static async writeWholeAsync(host: CoreHost, reply: Message): Promise<void> {
    const statement = "UPDATE messages SET json = ?, storedLength = NULL WHERE id = ?";
    await host.context.database.connection.executeAsync(new SqlQuery(statement, [JSON.stringify(reply.toJson()), reply.id]));
  }

  private static async reclaimAsync(host: CoreHost, reply: Message): Promise<void> {
    await StoredValuesTests.writeWholeAsync(host, reply);
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.oweCompaction));
    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();
    Assert.isTrue(StoredValues.isStored(await StoredValuesTests.readJsonAsync(host, reply.id)));
  }

  private static async readWholeAsync(host: CoreHost, id: string): Promise<string | undefined> {
    const [record] = await host.context.messageTable.queryAsync(new MessageQuery("SELECT json FROM messages WHERE id = ?", [id], MessageReach.none));
    return record?.readString(Resources.jsonColumn);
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

  private static async readContentIdAsync(host: CoreHost): Promise<number> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT max(id) AS count FROM messageContents"));
    Assert.isDefined(record);
    return record.readInteger(Resources.countColumn);
  }

  private static async deleteAsync(host: CoreHost, id: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [id]));
  }
}
