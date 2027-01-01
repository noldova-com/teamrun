/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import {
  ChatIdParams, DetailKind, EventName, Harness, MessageAuthor, MessageDetail, MessageSendParams, MessageSender, MessageStatus, MethodName, Request,
  Resources as ProtocolResources, SenderAutomation, type Teammate, TeammateCreateParams, WindowFocusedParams, WorkClearParams, WorkList
} from "@noldova/teamrun.protocol";

import { AskedAcross } from "../../fixtures/asked-across.fixture.js";
import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { Works } from "../../fixtures/works.fixture.js";

@TestClass
export class WorksServiceTests {
  private static readonly day: number = 24 * 60 * 60 * 1000;

  @TestMethod
  public async showsAPersonsMessageAsOnePieceOfWorkUntilItsLastHandOffEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();

    await works.askAsync(id, "check");
    const asked = await works.workingAsync();
    await works.replyAsync(id, "r1", "check", "bob");
    const working = await works.workingAsync();
    await works.endAsync("r1");
    await works.replyAsync(id, "r2", "r1", "tess");
    await works.settleAsync();
    const handedOff = [await works.workingAsync(), await works.finishedAsync()];
    await works.endAsync("r2");
    const before = await works.finishedAsync();
    await works.settleAsync();
    const [work] = (await works.service.listAsync()).finished;

    Assert.areEqual("", asked);
    Assert.areEqual("check>r1(bob)", working);
    Assert.areEqual("check>r2(bob+tess)|", handedOff.join("|"));
    Assert.areEqual("", before);
    Assert.areEqual("check>r2(bob+tess)", await works.finishedAsync());
    Assert.areEqual("", await works.workingAsync());
    Assert.areEqual(JSON.stringify(["check", "tess", MessageStatus.Completed, id]),
      JSON.stringify([work?.id, work?.teammateId, work?.status, work?.chatId]));
  }

  @TestMethod
  public async namesTheAnswerThatEndedLastWhenSeveralTeammatesWorkedAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();

    await works.askAsync(id, "compare");
    await works.replyAsync(id, "r1", "compare", "bob");
    await works.replyAsync(id, "r2", "compare", "tess");
    const both = await works.openAsync();
    await works.endAsync("r2");
    await works.settleAsync();
    const one = await works.openAsync();
    await works.endAsync("r1", MessageStatus.Failed);
    await works.settleAsync();
    const [work] = (await works.service.listAsync()).finished;

    Assert.areEqual("r1,r2", both);
    Assert.areEqual("r1", one);
    Assert.areEqual("compare>r1(bob+tess)", await works.finishedAsync());
    Assert.areEqual(MessageStatus.Failed, work?.status);
  }

  @TestMethod
  public async tellsWhatAReplyWasAskedAndWhatItsTeammateLastSaidInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const other = await host.createChatAsync();

    await works.askAsync(id, "map");
    await works.replyAsync(id, "r1", "map", "bob");
    await works.endAsync("r1", MessageStatus.Completed, [WorksServiceTests.text(0, "I look first."), WorksServiceTests.text(1, "The map is **done**.")]);
    await works.askAsync(id, "check");
    await works.replyAsync(id, "r2", "check", "tess");
    await works.endAsync("r2", MessageStatus.Completed, [WorksServiceTests.text(0, "It's fine.")]);
    await works.askAsync(other.id, "far");
    await works.replyAsync(other.id, "r3", "far", "bob");
    await works.endAsync("r3", MessageStatus.Completed, [WorksServiceTests.text(0, "Elsewhere.")]);
    await works.askAsync(id, "yes");
    await works.replyAsync(id, "r4", "yes", "bob");
    await works.replyAsync(id, "r5", "r2", "ann");
    await works.replyAsync(id, "r6", "gone");

    const { replies } = await works.service.listAsync();
    Assert.areEqual(JSON.stringify([["r4", "Please yes", "The map is **done**.", "Please yes"], ["r5", "It's fine.", "", "Please check"], ["r6", "", "", ""]]),
      JSON.stringify(replies.map(t => [t.id, t.asked, t.said, t.startedWith])));
  }

  @TestMethod
  public async saysWhatStartedTheWorkOfAReplyThatTeamRunWokeAndNeverItsOwnWords(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const wake = { [ProtocolResources.sourceField]: ProtocolResources.chatWakeSource };

    await works.askAsync(id, "release");
    await works.replyAsync(id, "r1", "release", "bob");
    await works.endAsync("r1");
    await works.askAsync(id, "woken", null, { ...wake, [ProtocolResources.wakeSourceMessageField]: "r1" });
    await works.replyAsync(id, "r2", "woken", "bob");
    await works.askAsync(id, "alone", null, wake);
    await works.replyAsync(id, "r3", "alone", "tess");

    Assert.areEqual(JSON.stringify([["r2", "Please release", "Please release"], ["r3", "", ""]]),
      JSON.stringify((await works.service.listAsync()).replies.map(t => [t.id, t.asked, t.startedWith])));
  }

  @TestMethod
  @TestData(MessageStatus.Completed, "The last words.")
  @TestData(MessageStatus.Failed, "The limit is reached.")
  @TestData(MessageStatus.Interrupted, "The last words.")
  public async givesTheLastWordsOfFinishedWorkOrTheErrorItFailedWith(status: MessageStatus, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();

    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1", status, [WorksServiceTests.text(0, "The first words."), WorksServiceTests.text(1, "The last words."),
      WorksServiceTests.text(2, "\u00a0\n"), new MessageDetail(3, DetailKind.Error, "The limit is reached.", null, "t"),
      new MessageDetail(4, DetailKind.Error, "A sub-agent's error.", null, "t", 3)]);
    await works.settleAsync();
    const [work] = (await works.service.listAsync()).finished;

    Assert.areEqual(expected, work?.answer);
  }

  @TestMethod
  @TestData(MessageStatus.Completed, "")
  @TestData(MessageStatus.Failed, "")
  public async givesNoAnswerForFinishedWorkThatSaidNothing(status: MessageStatus, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();

    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1", status);
    await works.settleAsync();

    Assert.areEqual(JSON.stringify([expected]), JSON.stringify((await works.service.listAsync()).finished.map(t => t.answer)));
  }

  @TestMethod
  public async cutsALongQuestionLaterThanALongAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const long = "word ".repeat(1_000);

    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1", MessageStatus.Completed, [WorksServiceTests.text(0, long)]);
    await works.settleAsync();
    await works.replyAsync(id, "r2", "r1", "bob");
    const { replies } = await works.service.listAsync();

    Assert.areEqual(JSON.stringify([[Resources.workAskedLength, Resources.workTextLength]]), JSON.stringify(replies.map(t => [t.asked.length, t.said.length])));
  }

  @TestMethod
  public async keepsAMessageToAnotherChatAndItsAnswerInTheWorkThatSentIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const asking = await host.createChatAsync();
    const answering = await host.createChatAsync();
    const sender = new MessageSender(asking.id, null, "Claude");

    await works.askAsync(asking.id, "release");
    await works.replyAsync(asking.id, "r1", "release", "bob");
    await works.askAsync(answering.id, "test", sender, null, "r1");
    await works.replyAsync(answering.id, "r2", "test", "tess");
    await works.endAsync("r1");
    await works.settleAsync();
    const across = await works.workingAsync();
    await works.endAsync("r2");
    await works.askAsync(asking.id, "woken", sender, { [ProtocolResources.wakeSourceMessageField]: "r1" });
    await works.replyAsync(asking.id, "r3", "woken", "bob");
    await works.settleAsync();
    const woken = await works.workingAsync();
    await works.endAsync("r3");
    await works.settleAsync();

    Assert.areEqual("release>r2(bob+tess)", across);
    Assert.areEqual("release>r3(bob+tess)", woken);
    Assert.areEqual("release>r3(bob+tess)", await works.finishedAsync());
  }

  @TestMethod
  @TestData("Reply", "Waiting", true)
  @TestData("Reply", "Ready", true)
  @TestData("SubAgent", "Waiting", true)
  @TestData("Unreached", "Ready", true)
  @TestData("Reply", "Delivered", false)
  @TestData("Command", "Waiting", false)
  @TestData("Reminder", "Waiting", false)
  public async goesOnWhileItWaitsForAnAnswerOrASubAgentButNotForACommandOrAReminder(kind: string, state: string, waits: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();

    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES ('w', ?, ?, ?, 't')",
      [id, state, JSON.stringify({ id: "w", kind, sourceMessageId: "r1" })]));
    await works.endAsync("r1");
    await works.settleAsync();

    Assert.areEqual(waits ? "ask>r1(bob)|" : "|ask>r1(bob)", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async tellsWhoseWorkItIsByTheMessageThatStartedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const senders: readonly (readonly [string, MessageSender | null])[] = [["own", null], ["automation", new MessageSender(id, "bob", "Bob", false, false,
      new SenderAutomation("a1", "Time", null, null))], ["outside", MessageSender.fromCommandLine(id)]];

    for (const [name, sender] of senders) {
      await works.askAsync(id, name, sender);
      await works.replyAsync(id, `r-${name}`, name, "bob");
      await works.endAsync(`r-${name}`);
    }
    await works.settleAsync();

    Assert.areEqual("~outside>r-outside(bob),~automation>r-automation(bob),own>r-own(bob)", await works.finishedAsync());
  }

  @TestMethod
  public async showsNothingOfWhatWasWrittenBeforeOriginsWereKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await using works = new Works(host);
    await works.askAsync(id, "old");
    await works.replyAsync(id, "r1", "old", "bob");
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM works"));

    await works.replyAsync(id, "r2", "r1", "tess");
    await works.askAsync(id, "sent", new MessageSender(id, null, "Claude"), null, "r1");
    await works.endAsync("r1");
    await works.endAsync("r2");
    await works.settleAsync();
    const old = `${await works.workingAsync()}|${await works.finishedAsync()}`;
    await works.askAsync(id, "new");
    await works.replyAsync(id, "r3", "new", "bob");

    Assert.areEqual("|", old);
    Assert.areEqual("new>r3(bob)", await works.workingAsync());
  }

  @TestMethod
  public async keepsAReplysWorkOutOfItsSessionsCompaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1");
    await works.settleAsync();

    await works.replyAsync(id, "r2", "r1", "bob", { [Resources.idleCompactionField]: true });

    Assert.areEqual("|ask>r1(bob)", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async letsFinishedWorkGoOnAgainAndListsItAnewAfterItWasCleared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1");
    await works.settleAsync();

    const told = host.listener.count(EventName.WorksChanged);
    await works.service.clearAsync(new WorkClearParams(["r1"]));
    await works.service.clearAsync(new WorkClearParams(["r1", "gone"]));
    const cleared = [await works.finishedAsync(), host.listener.count(EventName.WorksChanged) - told, (await host.messages.findAsync("r1"))?.id];
    await works.replyAsync(id, "r2", "r1", "bob");
    const again = await works.workingAsync();
    await works.endAsync("r2");
    await works.settleAsync();
    await works.service.clearAsync(new WorkClearParams(["r1"]));

    Assert.areEqual(JSON.stringify(["", 1, "r1"]), JSON.stringify(cleared));
    Assert.areEqual("ask>r2(bob)", again);
    Assert.areEqual("ask>r2(bob)", await works.finishedAsync());
  }

  @TestMethod
  public async takesOutWhatThePersonSeesInTheWindowWithTheFocusAndWhatTheyStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const chats = [await host.createChatAsync(), await host.createChatAsync()];
    const first = Listed.at(chats, 0).id;
    const second = Listed.at(chats, 1).id;
    host.windows.focus(new WindowFocusedParams("w", first, false, [first]));

    const ends = [[first, "a", MessageStatus.Completed], [second, "b", MessageStatus.Completed], [first, "c", MessageStatus.Cancelled]] as const;
    for (const [chatId, name, status] of ends) {
      await works.askAsync(chatId, name);
      await works.replyAsync(chatId, `r-${name}`, name);
      await works.endAsync(`r-${name}`, status);
    }
    await works.settleAsync();
    const behind = await works.finishedAsync();
    host.windows.focus(new WindowFocusedParams("w", first, true, [first]));
    await works.restAsync();
    const inFront = await works.finishedAsync();
    await works.replyAsync(first, "r-d", "a");
    await works.endAsync("r-d");
    await works.settleAsync();
    const watched = await works.finishedAsync();
    host.windows.focus(new WindowFocusedParams("w", second, true, [second]));
    await works.restAsync();

    Assert.areEqual("b>r-b(),a>r-a()", behind);
    Assert.areEqual("b>r-b()", inFront);
    Assert.areEqual("b>r-b()", watched);
    Assert.areEqual("", await works.finishedAsync());
  }

  @TestMethod
  public async listsWhatEndsWhileAnotherPageCoversItsChatUntilTheChatIsInViewAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    host.windows.focus(new WindowFocusedParams("w", id, true, []));

    await works.askAsync(id, "a");
    await works.replyAsync(id, "r-a", "a");
    await works.endAsync("r-a");
    await works.settleAsync();
    const covered = await works.finishedAsync();
    host.windows.focus(new WindowFocusedParams("w", id, true, [id]));
    await works.restAsync();

    Assert.areEqual("a>r-a()", covered);
    Assert.areEqual("", await works.finishedAsync());
  }

  @TestMethod
  public async leavesWorkGoingWhoseReplyEndsAsACheckReadsTheDatabase(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "first");
    await works.replyAsync(id, "r1", "first", "bob");
    await works.askAsync(id, "second");
    await works.replyAsync(id, "r2", "second", "tess");
    await works.settleAsync();
    await works.endAsync("r1");

    const store = host.context.works;
    const list = store.listAtRestAsync.bind(store);
    store.listAtRestAsync = async (recentIds, transaction) => {
      store.listAtRestAsync = list;
      await works.endAsync("r2");
      return list(recentIds, transaction);
    };
    await works.tickAsync();
    const between = [await works.workingAsync(), await works.finishedAsync()];
    await works.settleAsync();

    Assert.areEqual("second>r2(tess)|first>r1(bob)", between.join("|"));
    Assert.areEqual("second>r2(tess),first>r1(bob)", await works.finishedAsync());
  }

  @TestMethod
  public async takesOutAnAnswerThePersonSawEndThoughTheyLeftItsChatRightAfter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [read, next] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const [chatId, name] of [[read.id, "read"], [next.id, "missed"]] as const) {
      await works.askAsync(chatId, name);
      await works.replyAsync(chatId, `r-${name}`, name);
    }
    await works.settleAsync();
    host.windows.focus(new WindowFocusedParams("w", read.id, true, [read.id]));

    await works.endAsync("r-missed");
    await works.tickAsync();
    await works.endAsync("r-read");
    host.windows.focus(new WindowFocusedParams("w", null, true, []));
    await works.settleAsync();

    Assert.areEqual("|missed>r-missed()", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async takesOutAnAnswerThePersonSawEndWhileItsWorkStillWaited(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [asking, answering] = [await host.createChatAsync(), await host.createChatAsync()];
    await works.askAsync(asking.id, "release");
    await works.replyAsync(asking.id, "r1", "release", "bob");
    await works.askAsync(answering.id, "test", new MessageSender(asking.id, null, "Claude"), null, "r1");
    await works.replyAsync(answering.id, "r2", "test", "tess");
    await WorksServiceTests.insertWakeAsync(host, { id: "w", kind: "Reply", chatId: asking.id, sourceMessageId: "r1", watchedChatId: answering.id,
      watchedIds: ["r2"], state: "Waiting", text: null, hop: 1, createdAt: "t", quiet: true });
    await works.endAsync("r2");
    host.windows.focus(new WindowFocusedParams("w", asking.id, true, [asking.id]));
    await works.endAsync("r1");
    await works.settleAsync();
    const waiting = await works.workingAsync();
    host.windows.focus(new WindowFocusedParams("w", null, true, []));

    await host.engine.forgetAsync([answering.id]);
    await works.settleAsync();

    Assert.isTrue(waiting.startsWith("release>"), waiting);
    Assert.areEqual("|", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async takesOutAnAnswerWhoseChatThePersonOpenedAndLeftBeforeItsWorkEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [read, missed] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const [chatId, name] of [[read.id, "read"], [missed.id, "missed"]] as const) {
      await works.askAsync(chatId, name);
      await works.replyAsync(chatId, `r-${name}`, name);
      await works.endAsync(`r-${name}`);
    }

    host.windows.focus(new WindowFocusedParams("w", read.id, true, [read.id]));
    host.windows.focus(new WindowFocusedParams("w", null, true, []));
    await works.settleAsync();

    Assert.areEqual("|missed>r-missed()", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async dropsTheWorkOfADeletedChatAndOfMessagesTakenBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const other = await host.createChatAsync();
    for (const [chatId, name] of [[id, "a"], [other.id, "b"]] as const) {
      await works.askAsync(chatId, name);
      await works.replyAsync(chatId, `r-${name}`, name);
      await works.endAsync(`r-${name}`);
    }
    await works.settleAsync();
    await works.askAsync(other.id, "c");
    await works.replyAsync(other.id, "r-c", "c");

    await host.chats.deleteAsync(new ChatIdParams(id));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id IN ('c', 'r-c')"));
    const left = `${await works.openAsync()}|${await works.finishedAsync()}`;
    works.service.start();
    await works.restAsync();

    Assert.areEqual("|b>r-b()", left);
    Assert.areEqual("b,c", await WorksServiceTests.idsAsync(host));
  }

  @TestMethod
  public async endsAtTheNextStartWhatEndedWhileNobodyListened(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    {
      await using works = new Works(host);
      await works.askAsync(id, "ask");
      await works.replyAsync(id, "r1", "ask", "bob");
      await works.askAsync(id, "open");
      await works.replyAsync(id, "r2", "open", "bob");
    }
    await using next = new Works(host);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET status = 'Interrupted' WHERE id = 'r1'"));

    const before = await next.finishedAsync();
    next.service.start();
    await next.restAsync();

    Assert.areEqual("", before);
    Assert.areEqual("open>r2(bob)|ask>r1(bob)", `${await next.workingAsync()}|${await next.finishedAsync()}`);
  }

  @TestMethod
  public async endsWhatJustEndedAsItStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1");
    const before = await works.finishedAsync();

    await works.service.stopAsync();

    Assert.areEqual("|ask>r1(bob)", `${before}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async forgetsTheWorkOfTheMessagesARewindRemovesAndKeepsWhatCameBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const other = await host.createChatAsync();
    await works.askAsync(id, "first");
    await works.replyAsync(id, "r1", "first", "bob");
    await works.askAsync(other.id, "elsewhere");
    await works.replyAsync(id, "r2", "elsewhere", "tess");
    await works.askAsync(id, "second");
    await works.replyAsync(id, "r3", "second", "bob");

    await host.context.database.connection.runInTransactionAsync(t => host.context.messageTable.deleteFromSequenceAsync(id, 2, t));

    Assert.areEqual("elsewhere,first", await WorksServiceTests.idsAsync(host));
    const members = await host.context.database.connection.queryAsync(new SqlQuery("SELECT messageId FROM workMessages ORDER BY messageId"));
    Assert.areEqual("elsewhere,first,r1", members.map(t => t.readString("messageId")).join());
  }

  @TestMethod
  public async leavesAReplysWorkAsItIsWhenItReadsAMessageThatBelongsToNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const sender = new MessageSender(id, null, "Claude");
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.askAsync(id, "old", sender, null, "gone");
    await works.replyAsync(id, "r2", "old", "bob");
    const [message, unread] = [await host.messages.findAsync("old"), await host.messages.findAsync("r2")];
    Assert.isNotNull(message);
    Assert.isNotNull(unread);

    await host.context.database.connection.runInTransactionAsync(t => host.context.works.readIntoAsync(message, unread, "r1", t));

    Assert.areEqual("ask>r1(bob)", await works.workingAsync());
  }

  @TestMethod
  public async listsFourteenDaysAndTheNewestHundredOfEachKindAndKeepsNoMoreThanItNeeds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "mine");
    await works.replyAsync(id, "r", "mine");
    const now = works.timer.now();
    const rowsOf = async (prefix: string, isFromPerson: number, count: number, age: number): Promise<void> => {
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO works (id, messageId, isFromPerson, startedAt, endedAt, lastReplyId) "
        + "WITH RECURSIVE rows (value) AS (SELECT 1 UNION ALL SELECT value + 1 FROM rows WHERE value < ?) "
        + "SELECT ? || value, 'mine', ?, 's', strftime('%Y-%m-%dT%H:%M:%fZ', ? / 1000.0 - value, 'unixepoch'), 'r' FROM rows",
      [count, prefix, isFromPerson, now - age]));
    };
    await rowsOf("own", 1, 120, 0);
    await rowsOf("other", 0, 950, 1000);
    await rowsOf("late", 1, 5, 15 * WorksServiceTests.day);
    await rowsOf("old", 1, 5, 31 * WorksServiceTests.day);

    await works.endAsync("r");
    await works.settleAsync();
    const { finished } = await works.service.listAsync();
    const kept = (await WorksServiceTests.idsAsync(host)).split(",");
    works.timer.jump(15 * WorksServiceTests.day);
    const later = (await works.service.listAsync()).finished.length;

    Assert.areEqual("100+100", `${finished.filter(t => t.isFromPerson).length}+${finished.filter(t => !t.isFromPerson).length}`);
    Assert.areEqual(1000, kept.length);
    Assert.isFalse(kept.some(t => t.startsWith("old") || t.startsWith("late")), kept.join());
    Assert.areEqual(0, later);
  }

  @TestMethod
  public async givesAnAnswerToThePersonWhenARunningReplyReadsTheirMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const steered = { [Resources.steeredIntoField]: "r1" };
    await works.askAsync(id, "theirs", new MessageSender(id, "tess", "Tess"));
    await works.replyAsync(id, "r1", "theirs", "bob");

    await works.askAsync(id, "mine", null, steered);
    const joined = await works.workingAsync();
    await works.askAsync(id, "more", null, steered);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM works"));
    await works.askAsync(id, "after", null, steered);
    await works.endAsync("r1");
    await works.settleAsync();

    Assert.areEqual("mine>r1(bob)", joined);
    Assert.areEqual("after>r1(bob)", await works.finishedAsync());
  }

  @TestMethod
  public async saysWhatWentWrongAndGoesOnWhenFinishedWorkCannotBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    const { connection } = host.context.database;

    await connection.executeAsync(new SqlQuery("ALTER TABLE workMessages RENAME TO away"));
    await works.endAsync("r1");
    await works.settleAsync();
    await connection.executeAsync(new SqlQuery("ALTER TABLE away RENAME TO workMessages"));
    works.service.start();
    await works.restAsync();

    Assert.isTrue(host.log.lines.some(t => t.startsWith("Finished work couldn't be saved: ")), host.log.lines.join("; "));
    Assert.areEqual("ask>r1(bob)", await works.finishedAsync());
  }

  @TestMethod
  public async answersTheTwoRequests(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1");
    await works.settleAsync();

    const listed = WorkList.fromJson((await works.dispatcher.dispatch(new Request("1", MethodName.WorkList, null))).payload);
    const cleared = await works.dispatcher.dispatch(new Request("2", MethodName.WorkClear, new WorkClearParams(["r1"]).toJson()));
    const without = await host.dispatcher.dispatch(new Request("3", MethodName.WorkList, null));

    Assert.areEqual("ask", listed.finished.map(t => t.id).join());
    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([cleared.info, cleared.payload]));
    Assert.areEqual("", await works.finishedAsync());
    Assert.isNotNull(without.info);
  }

  @TestMethod
  public async followsAHandOffOfTheEngine(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const alice = await WorksServiceTests.teammateAsync(host, "Alice");
    const bob = await WorksServiceTests.teammateAsync(host, "Bob");
    host.adapter.turnTexts = [["@Bob please review, done."], ["Looks good"]];

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await works.settleAsync();

    const { finished } = await works.service.listAsync();
    Assert.areEqual("", await works.workingAsync());
    Assert.areEqual(1, finished.length);
    Assert.areEqual(JSON.stringify([true, "@Alice start", bob.id, [alice.id, bob.id]]),
      JSON.stringify([finished[0]?.isFromPerson, finished[0]?.text, finished[0]?.teammateId, finished[0]?.teammateIds]));
  }

  @TestMethod
  public async followsTheEnginesMessagesToAnotherChatAndTheAnswerThatWakesTheAsker(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const asked = await AskedAcross.createAsync(host, "All good.", true);

    await asked.runAsync();
    await works.settleAsync();

    const { finished } = await works.service.listAsync();
    const last = (await asked.askersAsync()).findLast(t => t.author === MessageAuthor.Provider);
    Assert.areEqual("", await works.workingAsync());
    Assert.areEqual(1, finished.length);
    Assert.areEqual(JSON.stringify([true, "@Alice ask Bob", asked.asking.id, last?.id, [asked.alice.id, asked.bob.id]]),
      JSON.stringify([finished[0]?.isFromPerson, finished[0]?.text, finished[0]?.chatId, finished[0]?.replyId, finished[0]?.teammateIds]));
  }

  @TestMethod
  public async endsTheSendersWorkWhenARunningReplyReadsItsUrgentMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    await chat.sendUrgentAsync("u", [chat.ada]);
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    release();
    await chat.endsAsync(1);
    await works.settleAsync();

    const unread = await chat.replyToAsync("u");
    const { finished } = await works.service.listAsync();
    Assert.areEqual("", await works.workingAsync());
    Assert.areEqual(2, finished.length);
    Assert.isFalse(finished.some(t => t.replyId === unread.id));
  }

  @TestMethod
  public async endsBothPiecesOfWorkWhoseSubAgentsEndsStartOneReplyTogether(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const alice = await WorksServiceTests.teammateAsync(host, "Alice");
    const replyIds = new Map<string, string>();
    for (const text of ["first", "second"]) {
      const sent = await host.engine.sendAsync(new MessageSendParams(id, `@Alice ${text}`, null, null, [], [alice.id]));
      await host.engine.waitForIdle();
      replyIds.set(text, Listed.at(sent.replies, 0).id);
    }
    for (const [text, sourceMessageId] of replyIds)
      await WorksServiceTests.insertWakeAsync(host, { id: text, kind: "SubAgent", chatId: id, sourceMessageId, watchedChatId: id, watchedIds: [`run-${text}`],
        state: "Ready", text: `${text} ended.`, hop: 1, createdAt: "t", turns: 1, place: 1,
        view: { kind: "subAgent", name: text, ending: "completed", text: "Done" } });
    await works.settleAsync();
    const waiting = (await works.workingAsync()).split(",").length;

    await host.engine.reconcileAsync();
    await host.adapter.requested(3);
    await host.until("the shared reply's end", async () => (await host.messages.listOpenAsync()).length === 0);
    await host.engine.waitForIdle();
    await works.settleAsync();
    const { finished } = await works.service.listAsync();

    Assert.areEqual(2, waiting);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("", await works.workingAsync());
    Assert.areEqual("@Alice first,@Alice second", finished.map(t => t.text).toSorted().join());
  }

  @TestMethod
  public async endsWorkOnceTheAnswerItWaitedForIsNoLongerNeeded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [asking, answering] = [await host.createChatAsync(), await host.createChatAsync()];
    await works.askAsync(asking.id, "release");
    await works.replyAsync(asking.id, "r1", "release", "bob");
    await works.askAsync(answering.id, "test", new MessageSender(asking.id, null, "Claude"), null, "r1");
    await works.replyAsync(answering.id, "r2", "test", "tess");
    await WorksServiceTests.insertWakeAsync(host, { id: "w", kind: "Reply", chatId: asking.id, sourceMessageId: "r1", watchedChatId: answering.id,
      watchedIds: ["r2"], state: "Waiting", text: null, hop: 1, createdAt: "t", quiet: true });
    await works.endAsync("r1");
    await works.endAsync("r2");
    await works.settleAsync();
    const waiting = await works.workingAsync();

    await host.engine.forgetAsync([answering.id]);
    await works.settleAsync();

    Assert.areEqual("release>r2(bob+tess)", waiting);
    Assert.areEqual("|release>r2(bob+tess)", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  @TestData(true, true)
  @TestData(true, false)
  @TestData(false, true)
  @TestData(false, false)
  public async endsWorkWhoseLastReplyGoesWithItsChatOrARewind(isDeleted: boolean, hasEnded: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [asking, answering] = [await host.createChatAsync(), await host.createChatAsync()];
    await works.askAsync(asking.id, "release");
    await works.replyAsync(asking.id, "r1", "release", "bob");
    await works.askAsync(answering.id, "test", new MessageSender(asking.id, null, "Claude"), null, "r1");
    await works.replyAsync(answering.id, "r2", "test", "tess");
    await works.endAsync("r1");
    await works.settleAsync();
    const waiting = await works.workingAsync();
    if (hasEnded)
      await works.endAsync("r2");

    const { connection } = host.context.database;
    const table = host.context.messageTable;
    await connection.runInTransactionAsync(t => isDeleted ? table.deleteByChatAsync(answering.id, t) : table.deleteFromSequenceAsync(answering.id, 0, t));
    await works.settleAsync();

    Assert.areEqual("release>r2(bob+tess)", waiting);
    Assert.areEqual("|release>r1(bob)", `${await works.workingAsync()}|${await works.finishedAsync()}`);
  }

  @TestMethod
  public async tellsThatTheListsChangedOnceAChatWithFinishedWorkIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await works.askAsync(id, "ask");
    await works.replyAsync(id, "r1", "ask", "bob");
    await works.endAsync("r1");
    await works.settleAsync();
    const told = host.listener.count(EventName.WorksChanged);

    await host.chats.deleteAsync(new ChatIdParams(id));
    await works.settleAsync();

    Assert.areEqual("", await works.finishedAsync());
    Assert.areEqual(1, host.listener.count(EventName.WorksChanged) - told);
  }

  private static text(sequence: number, text: string): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Text, text, null, "t");
  }

  private static async insertWakeAsync(host: CoreHost, json: JsonObject): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      [String(json["id"]), String(json["chatId"]), String(json["state"]), JSON.stringify(json)]));
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.createProviderAsync("fake", name)).id, Harness.Provider, null, null));
  }

  private static async idsAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM works ORDER BY id"))).map(t => t.readString("id")).join();
  }
}
