/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageListParams, type MessagePage, MessagePageParams, MessageStatus,
  ObservedSettings, Provenance, RequestedSettings, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { Guid, Resources } from "@noldova/teamrun.core";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { DamagedPages } from "../../fixtures/damaged-pages.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class DamagedPagesTests {
  private static readonly note: string = "TeamRun can't read this message.";
  private static readonly missing: string = "Some of this step's saved data is missing.";

  @TestMethod
  @TestData(null, null, 10, false, "0,1,-,3,4,5", false, false)
  @TestData(null, null, 4, false, "-,3,4,5", true, false)
  @TestData(4, null, 2, false, "-,3", true, true)
  @TestData(null, 0, 2, false, "1,-", true, true)
  @TestData(null, 1, 10, true, "-,3,4,5", true, false)
  @TestData(null, null, 10, true, "0,1,-,3,4,5", false, false)
  public async showsEveryMessageItCanReadAndANoteInThePlaceOfTheOther(before: number | null, after: number | null, limit: number, shortens: boolean,
    shown: string, hasEarlier: boolean, hasLater: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 6);
    await DamagedPages.breakAsync(host, "messages", "text 2 ");

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, before, after, limit, shortens));

    Assert.areEqual(shown, DamagedPagesTests.shownIn(page));
    Assert.areEqual(`${hasEarlier} ${hasLater} 6`, `${page.hasEarlier} ${page.hasLater} ${page.count}`);
    const damaged = page.messages.find(t => t.sequence === 2);
    Assert.areEqual(`m2 ${chatId} ${MessageAuthor.TeamRun} ${MessageStatus.Completed} true`,
      `${damaged?.id} ${damaged?.chatId} ${damaged?.author} ${damaged?.status} ${damaged?.details[0]?.isUnreadable}`);
  }

  @TestMethod
  public async showsTheMessagesFromAKeptPlaceOnWhenOneOfThemIsDamaged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 6);
    await DamagedPages.breakAsync(host, "messages", "text 2 ");

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, 2, 1, 20, false, true));

    Assert.areEqual("1,-,3,4,5 true false", `${DamagedPagesTests.shownIn(page)} ${String(page.hasEarlier)} ${String(page.hasLater)}`);
  }

  @TestMethod
  public async listsTheReadableMessagesWithTheTimeTheDamagedOneWasSentAndNamesItInTheLogOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    const sentAt = Date.parse("2026-12-01T08:09:10.123Z");
    const id = Guid.createVersion7(sentAt).toString();
    await host.messages.insertAsync(DamagedPagesTests.message(id, chatId, 0, "text 0 ".padEnd(3_000, "x")));
    await host.messages.insertAsync(DamagedPagesTests.message("m1", chatId, 1, "text 1 ".padEnd(3_000, "x")));
    await DamagedPages.breakAsync(host, "messages", "text 0 ");

    const listed = await host.messages.listFirstAsync(new MessageListParams(chatId, null));
    await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));

    Assert.areEqual(`${id},m1`, listed.map(t => t.id).join());
    Assert.areEqual(DamagedPagesTests.note, listed[0]?.details[0]?.text);
    Assert.areEqual("2026-12-01T08:09:10.123Z", listed[0]?.createdAt);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`The saved message or approval ${id} `)).length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async givesADamagedMessageAnIdOfItsPlaceWhenItsOwnCannotBeFound(isDamaged: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 3);
    if (isDamaged)
      await DamagedPages.breakAsync(host, "messageFacts", chatId);
    else
      await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageFacts"));
    await DamagedPages.breakAsync(host, "messages", "text 1 ");

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));

    Assert.areEqual(`m0,${chatId}/1,m2`, page.messages.map(t => t.id).join());
    Assert.areEqual("0,-,2", DamagedPagesTests.shownIn(page));
  }

  @TestMethod
  public async readsNoMoreOfADamagedChatAtOnceThanOfAWholeOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    for (let sequence = 0; sequence < 7; sequence++)
      await host.messages.insertAsync(DamagedPagesTests.message(`m${String(sequence)}`, chatId, sequence,
        `text ${String(sequence)} `.padEnd(ProtocolResources.messagePageLength, "x")));
    const whole = await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));
    await DamagedPages.breakAsync(host, "messages", "text 5 ");

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));

    Assert.areEqual("3,4,5,6", DamagedPagesTests.shownIn(whole));
    Assert.areEqual("2,3,-,-,6", DamagedPagesTests.shownIn(page));
    Assert.isTrue(page.hasEarlier);
  }

  @TestMethod
  public async saysThatDataIsMissingOnlyInTheStepWhoseStoredValueIsDamaged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    const outputs = ["first", "second", "third"].map(t => DamagedPagesTests.noiseOf(t));
    await host.messages.insertAsync(new Message("reply", chatId, 0, MessageAuthor.Provider, null, MessageStatus.Completed, outputs.map((output, index) =>
      new MessageDetail(index, DetailKind.Command, "cat notes.txt", { command: "cat notes.txt", output }, "t")),
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t"));
    await host.context.messageShortening.whenEndedAsync();
    const contents = await host.context.database.connection.queryAsync(
      new SqlQuery("SELECT hex(substr(data, 1, 64)) AS data FROM messageContents ORDER BY id"));
    await DamagedPages.breakAsync(host, "messageContents", Buffer.from(contents[1]?.readString("data") ?? "", "hex"));

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));

    const details = page.messages[0]?.details ?? [];
    Assert.areEqual(3, contents.length);
    Assert.areEqual(["cat notes.txt", DamagedPagesTests.missing, "cat notes.txt"].join(), details.map(t => t.text).join());
    Assert.areEqual("false,true,false", details.map(t => t.isUnreadable).join());
    Assert.areEqual(JSON.stringify({ command: "cat notes.txt", output: outputs[2] }), JSON.stringify(details[2]?.payload));
  }

  @TestMethod
  public async showsTheSavedMessagesWhenTheStepsOfARunningReplyCannotBeReadEither(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 3);
    const damaged = [Resources.selectNewestMessagesByChat, Resources.selectUnjoinedRepliesByChat];
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (damaged.includes(t.text))
        throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
      return t;
    });

    const page = await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10));

    Assert.areEqual("0,1,2", DamagedPagesTests.shownIn(page));
  }

  @TestMethod
  public async readsAPageInTheCallersTransactionAndLeavesItsDamageToTheCaller(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 3);
    const readAsync = (): Promise<MessagePage> => host.context.database.connection.runInTransactionAsync(t =>
      host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10), t));

    const whole = await readAsync();
    await DamagedPages.breakAsync(host, "messages", "text 1 ");

    Assert.areEqual("0,1,2", DamagedPagesTests.shownIn(whole));
    await Assert.throwsAsync(readAsync, Error);
  }

  @TestMethod
  public async failsOnAnyOtherErrorAsBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedPagesTests.addAsync(host, chatId, 1);
    using trap = new StatementTrap(host.context.database.connection, t => t.text === Resources.selectNewestMessagesByChat ? new SqlQuery("SELECT nothing") : t);

    await Assert.throwsAsync(() => host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10)), Error);

    Assert.areEqual(0, trap.count(Resources.selectMessagePlacesBefore));
  }

  private static async addAsync(host: CoreHost, chatId: string, count: number): Promise<void> {
    for (let sequence = 0; sequence < count; sequence++)
      await host.messages.insertAsync(DamagedPagesTests.message(`m${String(sequence)}`, chatId, sequence, `text ${String(sequence)} `.padEnd(3_000, "x")));
  }

  private static message(id: string, chatId: string, sequence: number, text: string): Message {
    return new Message(id, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t");
  }

  private static shownIn(page: MessagePage): string {
    return page.messages.map(t => t.details[0]?.text === DamagedPagesTests.note ? "-" : t.details[0]?.text.split(" ")[1]).join();
  }

  private static noiseOf(name: string): string {
    return Array.from({ length: 90 }, (_, index) => createHash("sha256").update(`${name} ${String(index)}`).digest("hex")).join("\n");
  }
}
