/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DiskRoom, LightCopies, MessageShortening, Resources, StepPace, StoredValues } from "@noldova/teamrun.core";
import {
  ContentRange, DetailKind, MessageContentReadParams, MessageDetailsPageParams, MessagePageParams, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeContentSource } from "../../fixtures/fake-content-source.fixture.js";
import { LightReply } from "../../fixtures/light-reply.fixture.js";
import { LookedUpChats } from "../../fixtures/looked-up-chats.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class LightCopyGuardsTests {
  private static readonly kept: string = "status, json, createdAt, updatedAt, storedLength";
  private static readonly copies: string =
    "SELECT messageId || ' ' || json_array(chatId, sequence, createdAt, format, length, height, isFolded, closesLine, isWhole, json) AS copy "
    + "FROM messageLights WHERE json IS NOT NULL";

  @TestMethod
  @TestData("UPDATE messages SET status = 'Interrupted' WHERE id = 'A-1'")
  @TestData("UPDATE messages SET json = json_set(json, '$.awaited', json('true')) WHERE id = 'A-1'")
  @TestData("UPDATE messages SET createdAt = 'later' WHERE id = 'A-1'")
  @TestData("UPDATE messages SET sequence = 9 WHERE id = 'A-1'")
  @TestData("UPDATE messages SET chatId = 'B', sequence = 9 WHERE id = 'A-1'")
  @TestData("UPDATE messages SET id = 'other' WHERE id = 'A-1'")
  @TestData("DELETE FROM messages WHERE id = 'A-1'")
  @TestData("DELETE FROM messages WHERE chatId = 'A'")
  @TestData("INSERT OR REPLACE INTO messages (id, chatId, sequence, $kept) SELECT id, chatId, 9, $kept FROM messages WHERE id = 'A-1'")
  @TestData("INSERT OR REPLACE INTO messages (id, chatId, sequence, $kept) SELECT id, 'B', 9, $kept FROM messages WHERE id = 'A-1'")
  @TestData("INSERT OR REPLACE INTO messages (id, chatId, sequence, $kept) SELECT id, 'B', 0, $kept FROM messages WHERE id = 'A-1'")
  @TestData("INSERT OR REPLACE INTO messages (id, chatId, sequence, $kept) SELECT 'other', chatId, sequence, $kept FROM messages WHERE id = 'A-1'")
  @TestData("INSERT INTO openReplySteps (messageId, position, json, updatedAt) VALUES ('A-1', 99, '{}', 't')")
  public async dropsTheCopyOfAMessageAnotherProgramChangesAndLeavesOnlyCopiesThatAreTrue(statement: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await LightCopyGuardsTests.fillAsync(host);
    const before = await LightCopyGuardsTests.listAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);

    outside.exec(statement.replaceAll("$kept", LightCopyGuardsTests.kept).replaceAll("'A", `'${first}`).replaceAll("'B'", `'${second}'`));
    const left = await LightCopyGuardsTests.listAsync(host);
    await LightCopyGuardsTests.refillAsync(host, [first, second]);
    const fresh = await LightCopyGuardsTests.listAsync(host);

    Assert.areEqual(5, before.length);
    Assert.areEqual(0, left.filter(t => t.startsWith(`${first}-1 `)).length);
    Assert.areEqual(String.empty, left.filter(t => !fresh.includes(t)).join("\n"));
  }

  @TestMethod
  @TestData("UPDATE openReplySteps SET json = '[]'")
  @TestData("UPDATE openReplySteps SET messageId = 'A-2'")
  @TestData("DELETE FROM openReplySteps")
  public async dropsACopyWhoseMessagesStepsChangeOrGo(statement: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec(`INSERT INTO openReplySteps (messageId, position, json, updatedAt) VALUES ('${first}-1', 99, '{}', 't')`);
    outside.exec("INSERT INTO messageLights (chatId, sequence, messageId, createdAt, format, length, height, isFolded, closesLine, isWhole, token, json) "
      + `VALUES ('${first}', 1, '${first}-1', 't', 1, 0, 0, 0, 0, 0, 'old', '{}')`);

    outside.exec(statement.replaceAll("'A", `'${first}`));

    Assert.areEqual(0, (await LightCopyGuardsTests.listAsync(host)).filter(t => t.startsWith(`${first}-1 `)).length);
  }

  @TestMethod
  public async keepsNoCopyOfAMessageThatChangesWhileItsCopyIsBuilt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    LightCopyGuardsTests.onceRead(host, () => {
      outside.exec(`UPDATE messages SET json = json_set(json, '$.awaited', json('true')) WHERE id = '${first}-1'`);
      return Promise.resolve();
    });

    await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-1`);

    Assert.areEqual(String.empty, (await LightCopyGuardsTests.listAsync(host)).join());
  }

  @TestMethod
  public async keepsNoCopyOfAMessageDeletedJustBeforeItsCopyIsBuilt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (t.text === Resources.selectMessageById)
        outside.exec(`DELETE FROM messages WHERE id = '${first}-1'`);
      return t;
    });

    const isKept = await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-1`);

    Assert.isFalse(isKept);
    Assert.areEqual("[]", JSON.stringify(outside.prepare("SELECT messageId FROM messageLights").all()));
  }

  @TestMethod
  public async looksForMissingCopiesInTheIndexesAndReadsAPageFromTheTable(): Promise<void> {
    await using host = await CoreHost.createAsync();
    using outside = LightCopyGuardsTests.openOutside(host);
    const planOf = (statement: string): string => outside.prepare(`EXPLAIN QUERY PLAN ${statement}`).all().map(t => String(t["detail"])).join("; ");

    const lacking = planOf(Resources.selectLackingCopies);
    const some = planOf(Resources.selectSomeCopy);
    const works = planOf(Resources.selectShownWorks);
    const pages = [Resources.selectNewestLight, Resources.selectLightBeforeSequence, Resources.selectLightAfterSequence].map(t => planOf(t));

    Assert.isTrue(lacking.includes("SEARCH messages USING COVERING INDEX UX_messages_chatId_sequence"), lacking);
    Assert.isTrue(lacking.includes("SEARCH l USING COVERING INDEX IX_messageLights_chatId_sequence_format"), lacking);
    Assert.isTrue(lacking.includes("SEARCH o USING INDEX IX_messages_chatId_sequence_open"), lacking);
    Assert.isTrue(some.includes("SEARCH messageLights USING COVERING INDEX IX_messageLights_chatId_sequence_format"), some);
    Assert.isTrue(works.includes("SEARCH l USING COVERING INDEX UX_messageLights_messageId"), works);
    Assert.isTrue(pages.every(t => t.includes("SEARCH l USING PRIMARY KEY (chatId=? AND sequence=?)")), pages.join("\n"));
  }

  @TestMethod
  public async letsAnOlderBuilderChangeNothingOnceAnotherClaimedTheMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    const tokenOf = (): string => JSON.stringify(outside.prepare("SELECT token, json IS NULL AS isOpen FROM messageLights").all());
    let newer = String.empty;
    LightCopyGuardsTests.onceRead(host, async () => {
      await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-1`);
      newer = tokenOf();
    });

    await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-1`);

    Assert.isTrue(newer.includes("\"isOpen\":0"), newer);
    Assert.areEqual(newer, tokenOf());
  }

  @TestMethod
  public async finishesTheCopyACrashLeftUnfinishedAndNoneOfAReplyWithANoteAddedBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("UPDATE messageLights SET json = NULL, token = 'crashed'");
    outside.exec(`INSERT INTO openReplySteps (messageId, position, json, updatedAt) VALUES ('${first}-2', 99, '{}', 't')`);

    const kept = await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-1`);
    const refused = await LightCopyGuardsTests.copiesOf(host).keepAsync(`${first}-2`);

    Assert.areEqual("true,false", [kept, refused].join());
    Assert.areEqual(`${first}-1`, (await LightCopyGuardsTests.listAsync(host)).map(t => t.split(" ")[0]).join());
  }

  @TestMethod
  @TestData(0, "1")
  @TestData(20, "1")
  @TestData(0, "json('{}')")
  @TestData(20, "json('{}')")
  public async keepsNoCopyOfAMessageWithAStepThatCannotBeRead(stepCount: number, step: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await LightCopyGuardsTests.replyAsync(host, id, stepCount, "Done.");
    using outside = LightCopyGuardsTests.openOutside(host);
    const before = await LightCopyGuardsTests.listAsync(host);
    outside.exec(`UPDATE messages SET json = json_insert(json, '$.details[#]', ${step}) WHERE id = '${id}-0'`);

    const isKept = await LightCopyGuardsTests.copiesOf(host).keepAsync(`${id}-0`);

    Assert.areEqual(1, before.length);
    Assert.isFalse(isKept);
    Assert.areEqual(String.empty, (await LightCopyGuardsTests.listAsync(host)).join());
  }

  @TestMethod
  @TestData("SELECT 1", false)
  @TestData("UPDATE messages SET createdAt = createdAt", true)
  @TestData("UPDATE messageLights SET format = format - 1", true)
  public async triesATooLongCopyAgainAfterARestartOnlyOnceTheMessageOrTheFormatChanged(statement: string, isTried: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await LightCopyGuardsTests.replyAsync(host, id, 20, "A long answer. ".repeat(20_000));
    using outside = LightCopyGuardsTests.openOutside(host);
    const marksOf = (): string => JSON.stringify(outside.prepare("SELECT format, json FROM messageLights").all());
    const tokenOf = (): string => JSON.stringify(outside.prepare("SELECT token FROM messageLights").all());
    const marks = marksOf();
    const token = tokenOf();
    outside.exec(statement);

    await using restarted = new MessageShortening(host.context.database.connection, host.context.messageTable.stored,
      LightCopyGuardsTests.copiesOf(host), new DiskRoom(host.context.dataDirectory));
    restarted.fillCopies();
    await restarted.whenEndedAsync();

    Assert.areEqual(`[{"format":${Resources.tooLongCopyFormat},"json":null}]`, marks);
    Assert.areEqual(marks, marksOf());
    Assert.areEqual(isTried, token !== tokenOf());
  }

  @TestMethod
  @TestData(0, 200_000, 1)
  @TestData(20, 200_000, 1)
  @TestData(0, 300_000, 0)
  @TestData(20, 300_000, 0)
  public async keepsNoTextThePageOnlyPreviewsAndStillOpensItWhole(stepCount: number, length: number, copyCount: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { connection } = host.context.database;
    const { id } = await host.createChatAsync();
    const text = "A long answer. ".repeat(length / 15);
    await LightCopyGuardsTests.replyAsync(host, id, stepCount, text);
    const params = new MessagePageParams(id, null, null, 950, false, true);
    const kept = await LightCopyGuardsTests.listAsync(host);
    const shown = await host.messages.pageAsync(params);
    const [stored] = await connection.queryAsync(new SqlQuery("SELECT coalesce(sum(length(json)), 0) AS length FROM messageLights"));
    await connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));

    const whole = await host.messages.pageAsync(params);
    const opened = await LightCopyGuardsTests.textAsync(host, `${id}-0`, stepCount);

    Assert.areEqual(copyCount, kept.length);
    Assert.isTrue((stored?.readInteger("length") ?? 0) <= ProtocolResources.contentClipLength);
    Assert.areEqual(JSON.stringify(whole.toJson()), JSON.stringify(shown.toJson()));
    Assert.isTrue(opened === text);
  }

  @TestMethod
  @TestData(0, "'{'")
  @TestData(20, "'{'")
  @TestData(0, "'{}'")
  @TestData(20, "'{}'")
  @TestData(0, "json_set(json, '$.details[0]', json('{}'))")
  @TestData(20, "json_set(json, '$.details[0]', json('{}'))")
  @TestData(0, "json_remove(json, '$.details')")
  @TestData(20, "json_remove(json, '$.details')")
  @TestData(0, "json_set(json, '$.details', NULL)")
  @TestData(20, "json_set(json, '$.details', NULL)")
  @TestData(0, "json_set(json, '$.details', json('{}'))")
  @TestData(20, "json_set(json, '$.details', json('{}'))")
  @TestData(0, "json_remove(json, '$.author')")
  @TestData(20, "json_remove(json, '$.author')")
  public async readsTheMessageItselfWhenItsCopyIsDamagedAndBuildsTheCopyAgain(stepCount: number, damage: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await LightCopyGuardsTests.replyAsync(host, id, stepCount, "Done.");
    const params = new MessagePageParams(id, null, null, 950, false, true);
    const before = JSON.stringify((await host.messages.pageAsync(params)).toJson());
    const copies = await LightCopyGuardsTests.listAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec(`UPDATE messageLights SET json = ${damage}`);
    const lines = host.log.lines.length;

    const page = await host.messages.pageAsync(params);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(1, copies.length);
    Assert.areEqual(before, JSON.stringify(page.toJson()));
    Assert.areEqual(copies.join(), (await LightCopyGuardsTests.listAsync(host)).join());
    Assert.areEqual(lines, host.log.lines.length);
  }

  @TestMethod
  public async readsACopyWithoutDetailsAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await host.messages.insertAsync(new LightReply([]).messageOf(id, 0));
    await host.context.messageShortening.whenEndedAsync();
    const copies = await LightCopyGuardsTests.listAsync(host);
    using trap = new StatementTrap(host.context.database.connection);

    const page = await host.messages.pageAsync(new MessagePageParams(id, null, null, 950, false, true));
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(1, copies.length);
    Assert.areEqual("0", page.messages.map(t => t.details.length).join());
    Assert.areEqual(0, trap.count(Resources.claimMessageLight));
  }

  @TestMethod
  @TestData("UPDATE messages SET json = json_remove(json, '$.details[1].createdAt')", 1)
  @TestData("DELETE FROM messageContents", 0)
  public async leavesADamagedStepThatNoPageShowsToTheReadOfTheEarlierSteps(damage: string, damaged: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const steps = Array.from({ length: 20 }, (_, index) => LightReply.step(index, DetailKind.Command, { output: "x".repeat(index === 0 ? 3_000 : 40) }));
    const answer = LightReply.step(steps.length, DetailKind.Text, LightReply.answer, null, "Done.");
    await host.messages.insertAsync(new LightReply([...steps, answer], { chatStarted: true }).messageOf(id, 0));
    await host.context.messageShortening.whenEndedAsync();
    const params = new MessagePageParams(id, null, null, 950, false, true);
    const before = JSON.stringify((await host.messages.pageAsync(params)).toJson());
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec(damage);
    await LightCopyGuardsTests.refillAsync(host, [id]);

    const copies = await LightCopyGuardsTests.listAsync(host);
    const copied = JSON.stringify((await host.messages.pageAsync(params)).toJson());
    outside.exec("DELETE FROM messageLights");
    const whole = JSON.stringify((await host.messages.pageAsync(params)).toJson());
    const opened = await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(`${id}-0`, null));

    Assert.areEqual(1, copies.length);
    Assert.areEqual([before, before].join("\n"), [copied, whole].join("\n"));
    Assert.areEqual(String(damaged), opened?.details.filter(t => t.isUnreadable).map(t => t.sequence).join());
  }

  @TestMethod
  public async keepsTheCopiesOfAChatsNewestMessagesAndDropsTheOldestForANewOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { lightCopiesPerChat } = Resources;
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const { id } of [first, second])
      await LightCopyGuardsTests.replyAsync(host, id, 20, "Done.");
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("WITH RECURSIVE places(place) AS (SELECT 1 UNION ALL SELECT place + 1 FROM places "
      + `WHERE place < ${lightCopiesPerChat}) INSERT INTO messages (id, chatId, sequence, ${LightCopyGuardsTests.kept}) `
      + "SELECT chatId || '-' || place, chatId, place, status, json_set(json, '$.id', chatId || '-' || place, '$.sequence', place), createdAt, updatedAt, "
      + `storedLength FROM messages JOIN places WHERE id = '${first.id}-0' AND place <> 300`);
    await LightCopyGuardsTests.refillAsync(host, [first.id, second.id]);
    const full = await LightCopyGuardsTests.placesAsync(host, first.id);

    await LightCopyGuardsTests.replyAsync(host, first.id, 20, "Done.", lightCopiesPerChat + 1);
    const left = await LightCopyGuardsTests.placesAsync(host, first.id);
    const oldest = await host.messages.pageAsync(new MessagePageParams(first.id, 1, null, 950, false, true));

    const places = Array.from({ length: lightCopiesPerChat + 2 }, (_, index) => index).filter(t => t !== 300);
    Assert.areEqual(places.slice(0, -1).join(), full);
    Assert.areEqual(places.slice(1).join(), left);
    Assert.areEqual("0", await LightCopyGuardsTests.placesAsync(host, second.id));
    Assert.areEqual(`${first.id}-0 Done.`, oldest.messages.map(t => `${t.id} ${t.details.at(-1)?.text ?? String.empty}`).join());
  }

  @TestMethod
  public async fillsTheChatsNobodyOpenedTheLastUsedFirstAndLeavesArchivedOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await LightCopyGuardsTests.fillAsync(host);
    const archived = await host.createChatAsync();
    await host.messages.insertAsync(new LightReply(LightReply.ran("Said.")).messageOf(archived.id, 0));
    await host.context.messageShortening.whenEndedAsync();
    await host.chats.archiveAsync(archived.id);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    outside.exec(`UPDATE chats SET updatedAt = '2030-01-0' || CASE id WHEN '${first}' THEN 1 ELSE 2 END`);
    using trap = new LookedUpChats(host.context.database.connection);

    host.context.reclaimOwedSpace();
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual([second, second, first, first].join(), trap.chatIds.join());
    Assert.areEqual("4,1", await LightCopyGuardsTests.countsAsync(host, [first, second]));
    Assert.areEqual(5, (await LightCopyGuardsTests.listAsync(host)).length);
  }

  @TestMethod
  public async letsAnOpenedChatGoBeforeTheFillingAndFinishesTheFillingAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    outside.exec(`UPDATE chats SET updatedAt = '2030-01-0' || CASE id WHEN '${first}' THEN 2 ELSE 1 END`);
    using trap = new LookedUpChats(host.context.database.connection);
    LightCopyGuardsTests.onceRead(host, () => {
      host.context.messageShortening.keepCopies(second);
      return Promise.resolve();
    });

    host.context.messageShortening.fillCopies();
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual([first, second, second, first, first].join(), trap.chatIds.join());
    Assert.areEqual("4,1", await LightCopyGuardsTests.countsAsync(host, [first, second]));
  }

  @TestMethod
  public async restsAfterEachChatThatLacksNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatIds = await LightCopyGuardsTests.fillAsync(host);
    const { connection } = host.context.database;
    const rests = new RecordedRests();
    await using shortening = new MessageShortening(connection, host.context.messageTable.stored, LightCopyGuardsTests.copiesOf(host),
      new DiskRoom(host.context.dataDirectory), null, new StepPace(rests));
    using trap = new LookedUpChats(connection);

    shortening.fillCopies();
    await shortening.whenEndedAsync();

    Assert.areEqual(chatIds.toSorted().join(), trap.chatIds.toSorted().join());
    Assert.areEqual(chatIds.map(() => RecordedRests.REST).join(), rests.events.join());
  }

  @TestMethod
  public async goesOnWithTheFillingAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = await LightCopyGuardsTests.fillAsync(host);
    using outside = LightCopyGuardsTests.openOutside(host);
    outside.exec("DELETE FROM messageLights");
    const { connection } = host.context.database;
    const createShortening = (): MessageShortening =>
      new MessageShortening(connection, host.context.messageTable.stored, LightCopyGuardsTests.copiesOf(host), new DiskRoom(host.context.dataDirectory));
    const stopped = createShortening();
    let disposal = Promise.resolve();
    LightCopyGuardsTests.onceRead(host, () => {
      disposal = stopped[Symbol.asyncDispose]();
      return Promise.resolve();
    });
    stopped.fillCopies();
    await stopped.whenEndedAsync();
    await disposal;
    const kept = (await LightCopyGuardsTests.listAsync(host)).length;

    await using next = createShortening();
    next.fillCopies();
    await next.whenEndedAsync();

    Assert.areEqual(1, kept);
    Assert.areEqual("4,1", await LightCopyGuardsTests.countsAsync(host, [first, second]));
  }

  @TestMethod
  @TestData(false, 1, 600, 2, true)
  @TestData(false, 20, 600, 2, true)
  @TestData(false, 1, 12_000, 2, false)
  @TestData(false, 20, 12_000, 2, false)
  @TestData(true, 1, 600, 0, false)
  @TestData(true, 20, 600, 0, false)
  public async showsAValueThatCameBackInEveryMessageThatHasIt(isCopiedWhileLost: boolean, stepCount: number, words: number, copyCount: number,
    isHeld: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { context } = host;
    const { connection } = context.database;
    const chat = await host.createChatAsync();
    const steps = [...Array.from({ length: stepCount }, (_, index) => LightReply.step(index, DetailKind.Command)),
      LightReply.step(stepCount, DetailKind.Command, { output: "shared ".repeat(words) })];
    const reply = new LightReply(steps, { chatStarted: true });
    for (const sequence of [0, 1])
      await host.messages.insertAsync(reply.messageOf(chat.id, sequence));
    await context.messageShortening.whenEndedAsync();
    const readAsync = async (): Promise<string> =>
      JSON.stringify((await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 950, false, true))).toJson());
    const before = await readAsync();
    const [value, ...others] = (await connection.queryAsync(new SqlQuery("SELECT hash, hex(data) AS data FROM messageContents")))
      .map(t => StoredValues.restored(t.readString("hash"), t.readString("data"))).filter(t => !Object.isNull(t));
    Assert.isDefined(value);
    await connection.executeAsync(new SqlQuery("DELETE FROM messageContents"));
    if (isCopiedWhileLost)
      await LightCopyGuardsTests.refillAsync(host, [chat.id]);
    const kept = await LightCopyGuardsTests.countsAsync(host, [chat.id]);
    const lost = await readAsync();
    const missing = JSON.stringify({ messageId: `${chat.id}-0`, hash: value.hash, kind: DetailKind.Command });

    await context.bringBackValuesAsync(missing, new FakeContentSource(() => value), new AbortController().signal);
    const back = await readAsync();
    await context.messageShortening.whenEndedAsync();

    Assert.areEqual(0, others.length);
    Assert.areEqual(isHeld, before === lost);
    Assert.areEqual(before, back);
    Assert.areEqual(before, await readAsync());
    Assert.areEqual(String(copyCount), kept);
  }

  @TestMethod
  @TestData(1, 600, 0)
  @TestData(20, 600, 0)
  @TestData(1, 14_000, 1)
  @TestData(20, 14_000, 1)
  public async readsALongValueFromTheCopyUnlessTheCopyWouldGrowTooLong(stepCount: number, words: number, readCount: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { connection } = host.context.database;
    const chat = await host.createChatAsync();
    const steps = [...Array.from({ length: stepCount }, (_, index) => LightReply.step(index, DetailKind.Command)),
      LightReply.step(stepCount, DetailKind.Command, { output: "long ".repeat(words) })];
    await host.messages.insertAsync(new LightReply(steps, { chatStarted: true }).messageOf(chat.id, 0));
    await host.context.messageShortening.whenEndedAsync();
    const params = new MessagePageParams(chat.id, null, null, 950, false, true);
    const kept = await LightCopyGuardsTests.countsAsync(host, [chat.id]);
    using trap = new StatementTrap(connection);
    const copied = await host.messages.pageAsync(params);
    const reads = trap.count(Resources.selectMessageContentData);
    await connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));

    const whole = await host.messages.pageAsync(params);

    Assert.areEqual("1", kept);
    Assert.areEqual(readCount, reads);
    Assert.areEqual(JSON.stringify(whole.toJson()), JSON.stringify(copied.toJson()));
  }

  private static async countsAsync(host: CoreHost, chatIds: readonly string[]): Promise<string> {
    const copies = await LightCopyGuardsTests.listAsync(host);
    return chatIds.map(t => copies.filter(u => u.startsWith(`${t}-`)).length).join();
  }

  private static copiesOf(host: CoreHost): LightCopies {
    return new LightCopies(host.context.database.connection, host.context.messageTable);
  }

  private static openOutside(host: CoreHost): DatabaseSync {
    const database = new DatabaseSync(join(host.context.dataDirectory, Resources.databaseFileName));
    Assert.areEqual("{\"recursive_triggers\":0}", JSON.stringify(database.prepare("PRAGMA recursive_triggers").get()));
    return database;
  }

  private static onceRead(host: CoreHost, change: () => Promise<void>): void {
    const { connection } = host.context.database;
    const { queryAsync } = connection;
    connection.queryAsync = async statement => {
      const records = await queryAsync.call(connection, statement);
      if (statement.text === Resources.selectMessageById) {
        connection.queryAsync = queryAsync;
        await change();
      }
      return records;
    };
  }

  private static async fillAsync(host: CoreHost): Promise<readonly [string, string]> {
    const first = await host.createChatAsync();
    const second = await host.createChatAsync();
    const steps = Array.from({ length: 20 }, (_, index) => LightReply.step(index, DetailKind.Command, { output: "x".repeat(40) }));
    const reply = new LightReply([...steps, LightReply.step(steps.length, DetailKind.Text, LightReply.answer, null, "Done.")], { chatStarted: true });
    for (const [chatId, sequence] of [[first.id, 0], [first.id, 1], [first.id, 2], [first.id, 3], [second.id, 0]] satisfies readonly [string, number][])
      await host.messages.insertAsync(reply.messageOf(chatId, sequence));
    await host.context.messageShortening.whenEndedAsync();
    return [first.id, second.id];
  }

  private static async replyAsync(host: CoreHost, chatId: string, stepCount: number, text: string, sequence: number = 0): Promise<void> {
    const steps = Array.from({ length: stepCount }, (_, index) => LightReply.step(index, DetailKind.Command, { output: "x".repeat(40) }));
    const answer = LightReply.step(stepCount, DetailKind.Text, LightReply.answer, null, text);
    await host.messages.insertAsync(new LightReply([...steps, answer], { chatStarted: true }).messageOf(chatId, sequence));
    await host.context.messageShortening.whenEndedAsync();
  }

  private static async textAsync(host: CoreHost, messageId: string, sequence: number): Promise<string> {
    let text = String.empty;
    for (let range = new ContentRange(text, 0, false); !range.isEnd; text += range.text)
      range = await host.messages.readContentAsync(new MessageContentReadParams(messageId, sequence, "$.\"text\"", range.next));
    return text;
  }

  private static async placesAsync(host: CoreHost, chatId: string): Promise<string> {
    const query = new SqlQuery("SELECT sequence FROM messageLights WHERE chatId = ? AND json IS NOT NULL ORDER BY sequence", [chatId]);
    return (await host.context.database.connection.queryAsync(query)).map(t => t.readInteger("sequence")).join();
  }

  private static async refillAsync(host: CoreHost, chatIds: readonly string[]): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));
    for (const chatId of chatIds)
      host.context.messageShortening.keepCopies(chatId);
    await host.context.messageShortening.whenEndedAsync();
  }

  private static async listAsync(host: CoreHost): Promise<readonly string[]> {
    return (await host.context.database.connection.queryAsync(new SqlQuery(LightCopyGuardsTests.copies))).map(t => t.readString("copy"));
  }
}
