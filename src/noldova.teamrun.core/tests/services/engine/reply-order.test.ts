/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, Resources, UsageLimit } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatIdParams, MessageAuthor, MessageDelivery, MessageIdParams,
  MessageSendParams, MessageStatus, OrganizationChat, OrganizationParent, ProviderEnabledParams, RequestedSettings, SenderEnvironment, TeammateFallback,
  TeammatePlaceParams, TeammateUpdateParams, WaitingMessageAddParams, WaitingMessageIdParams } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ReplyOrderTests {
  private static readonly accept: ApprovalOption = new ApprovalOption("accept", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once);

  @TestMethod
  public async answersThePersonsMessagesRightAfterTheRunningReplyInTheirOrderThenTheEarlierOnesFromOtherChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    for (const label of ["one", "two", "three"])
      await chat.sendFromOtherAsync(label);
    for (const label of ["mine1", "mine2", "mine3"])
      await chat.writeAsync(label);
    const waiting = await chat.waitingAsync();
    release();
    const order = await chat.endsAsync(7);

    Assert.areEqual("mine1:Queue,mine2:Queue,mine3:Queue", waiting);
    Assert.areEqual("first,mine1,mine2,mine3,one,two,three", order);
    Assert.areEqual("", await chat.waitingAsync());
    Assert.isTrue((await chat.messagesAsync()).every(t => t.status === MessageStatus.Completed));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async givesASteerTheRunningReplyCantTakeThePersonsPlaceBeforeMessagesFromOtherChats(refused: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const steers: string[] = [];
    if (refused)
      chat.steer = steer => {
        steers.push(steer.text);
        return Promise.resolve(false);
      };
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("steer", MessageDelivery.Steer);
    await host.until("the steer's outcome", async () => await chat.waitingAsync() === (refused ? "steer:Queue" : "steer:Steer"));
    await chat.writeAsync("later");
    release();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,steer,later,one", order);
    Assert.areEqual(refused ? 1 : 0, steers.length);
  }

  @TestMethod
  public async waitsForASteerTheEndedReplyStillHasBeforeItStartsAMessageFromAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const answer = Promise.withResolvers<boolean>();
    const asked = Promise.withResolvers<void>();
    chat.steer = () => {
      asked.resolve();
      return answer.promise;
    };
    const release = chat.hold("first");
    const sent = await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("steer", MessageDelivery.Steer);
    await asked.promise;
    chat.steer = null;
    release();
    await host.until("the end of the first reply", async () => (await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.status === MessageStatus.Completed);
    await chat.goOnAsync();
    const before = chat.order().join();
    answer.resolve(false);
    const order = await chat.endsAsync(3);

    Assert.areEqual("first", before);
    Assert.areEqual("first,steer,one", order);
  }

  @TestMethod
  public async answersAMessageWithoutANameRightAfterTheRunningReplyAndStoresASteerItCouldntKeepOnlyOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const connection = host.context.database.connection;
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER failsDelete BEFORE DELETE ON waitingMessages BEGIN SELECT RAISE(ABORT, 'disk full'); END"));
    await chat.writeAsync("steer", MessageDelivery.Steer);
    await host.until("the failed store", () => host.log.lines.some(t => t.startsWith(`A message steered into a reply in the chat ${chat.home.id} wasn't kept`)));
    chat.steer = null;
    chat.duringTurn = async label => {
      if (label !== "one")
        return;
      await connection.executeAsync(new SqlQuery("DROP TRIGGER failsDelete"));
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.home.id, "#plain", null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id), MessageDelivery.Queue));
      await chat.sendFromOtherAsync("two");
    };
    release();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,one,plain,two", order);
    Assert.areEqual(1, (await chat.messagesAsync()).filter(t => t.details.some(d => d.text.endsWith("#steer"))).length);
    Assert.areEqual("", await chat.waitingAsync());
  }

  @TestMethod
  public async answersThePersonNextWhileAnotherChatSendsAMessageDuringEveryReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("other0");
    let sent = 0;
    chat.duringTurn = async () => {
      if (sent < 5)
        await chat.sendFromOtherAsync(`other${++sent}`);
    };
    await chat.writeAsync("mine");
    release();
    const order = await chat.endsAsync(8);

    Assert.areEqual("first,mine,other0,other1,other2,other3,other4,other5", order);
  }

  @TestMethod
  public async finishesAReplyToAnotherChatOnItsFallbackAfterAUsageLimitBeforeThePersonsMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(chat.ada.id, { sustain: true, fallbacks: [new TeammateFallback(chat.bob.providerId, "fake-small", "low")] }));
    host.adapter.limits.set(chat.ada.providerId, new UsageLimit(null));
    await chat.startOutsiderAsync();
    const release = chat.hold("one");
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two", chat.bob);
    await chat.startedAsync("one");
    await chat.writeAsync("mine", MessageDelivery.Queue, [chat.bob]);
    release();
    const order = await chat.endsAsync(4);

    Assert.areEqual("one,one,mine,two", order);
  }

  @TestMethod
  public async startsAReadyWakeInItsPlaceAmongMessagesFromOtherChatsAndOneFromAnEarlierVersionFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    const source = Listed.at((await chat.startAsync("first")).replies, 0);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two");
    await chat.addWakeAsync("a1", source, 6);
    await chat.addWakeAsync("b2", source, 4);
    await chat.addWakeAsync("c3", source);
    await chat.addWakeAsync("d4", source);
    await chat.writeAsync("mine");
    release();
    const order = await chat.endsAsync(8);

    Assert.areEqual("first,mine,c3,d4,one,b2,two,a1", order);
  }

  @TestMethod
  public async givesAWakeItsPlaceWhenItBecomesReadySoALaterMessageFromAnotherChatDoesntPassIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const third = await host.createChatAsync(undefined, "Third");
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await host.engine.sendAsync(new MessageSendParams(third.id, "@Bob #fix", null, null, [], [chat.bob.id], null,
      SenderEnvironment.read(chat.requestOf("first").environment), true));
    await host.until("the ready wake", async () => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes")))
      .some(t => t.readString("state") === "Ready"));
    await chat.sendFromOtherAsync("two");
    release();
    await chat.endsAsync(5);

    Assert.areEqual(`first,one,${BusyChat.wake},two`, chat.order().filter(t => t !== "fix").join());
  }

  @TestMethod
  public async startsWakesThatBecameReadyAtTheSamePlaceInTheOrderTheyBecameReadyAlsoAtTheSameTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    const releases = [chat.hold("fix0"), chat.hold("fix1")];
    await chat.startAsync("first");
    for (const [index, title] of ["Third", "Fourth"].entries()) {
      const target = await host.createChatAsync(undefined, title);
      await host.engine.sendAsync(new MessageSendParams(target.id, `@Bob #fix${index}`, null, null, [], [chat.bob.id], null,
        SenderEnvironment.read(chat.requestOf("first").environment), true));
      await chat.startedAsync(`fix${index}`);
    }
    for (const [index, states] of [[1, "Waiting,Ready"], [0, "Ready,Ready"]] as const) {
      releases[index]?.();
      await host.until(`the states ${states}`, async () => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id")))
        .map(t => t.readString("state")).join() === states);
    }
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chatWakes SET updatedAt = 't'"));
    release();
    await chat.endsAsync(5);
    const wakes = host.adapter.requests.flatMap(t => [...t.prompt.matchAll(/The work you sent to chat "(\w+)"/g)].slice(-1).map(m => m[1]));

    Assert.areEqual("Fourth,Third", wakes.join());
  }

  @TestMethod
  public async goesOnWithTheNextReplyWhenAWakeStartsNoTurnOrCantBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    const sent = await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.addWakeAsync("a1", sent.sent);
    await chat.addWakeAsync("b2", Listed.at(sent.replies, 0), null, null);
    release();
    const order = await chat.endsAsync(2);
    const states = (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state"));

    Assert.areEqual("first,one", order);
    Assert.areEqual("Delivered,Undeliverable,Ready", states.join());
    Assert.isTrue(host.log.lines.some(t => t.startsWith(`The wakes waiting on chat ${chat.home.id} weren't settled: `)), host.log.lines.join("\n"));
  }

  @TestMethod
  public async startsThePersonsMessagesThenTheWakesInOrderAfterARestartThatInterruptsAnUnstartedReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const source = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.engine.waitForIdle();
    const release = chat.hold("second");
    await chat.startAsync("second");
    await chat.startOutsiderAsync();
    const unstarted = Listed.at((await chat.sendFromOtherAsync("one")).replies, 0);
    const pending = await host.messages.findAsync(unstarted.id);
    release();
    await chat.endsAsync(3);
    Assert.isNotNull(pending);
    await host.context.database.connection.runInTransactionAsync(transaction => host.messages.updateAsync(pending, transaction));
    await chat.addWakeAsync("a1", source, 9);
    await chat.addWakeAsync("b2", source, 4, "#b2", 2);
    await chat.addWakeAsync("c3", source, 4, "#c3", 1);
    for (const label of ["mine1", "mine2"]) {
      const waiting = new MessageSendParams(chat.home.id, `@Ada #${label}`, null, null, [], [chat.ada.id]);
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
        [label, chat.home.id, JSON.stringify({ id: label, delivery: "Queue", message: waiting.toJson(), createdAt: "t" })]));
    }

    await host.engine.reconcileAsync();
    const order = await chat.endsAsync(8);

    Assert.areEqual("first,second,one,mine1,mine2,c3,b2,a1", order);
    Assert.areEqual(MessageStatus.Interrupted, (await host.messages.findAsync(unstarted.id))?.status);
  }

  @TestMethod
  public async letsThePersonsMessageToAnotherTeammateGoAheadWhileAReplyWaitsForTheirAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    await chat.writeAsync("ada");
    await chat.writeAsync("bob", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("bob");
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("bob")).status === MessageStatus.Completed);
    await chat.addWakeAsync("a1", reply);
    await chat.addWakeAsync("b2", await chat.replyToAsync("bob"));
    await chat.writeAsync("both", MessageDelivery.Queue, [chat.ada, chat.bob]);
    await chat.writeAsync("behind", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b2");
    await host.until("the end of Bob's wake", async () => (await chat.replyToAsync("b2")).status === MessageStatus.Completed);
    const during = chat.order().join();
    const waiting = await chat.waitingAsync();
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    const order = await chat.endsAsync(8);

    Assert.areEqual("first,bob,b2", during);
    Assert.areEqual("ada:Queue,both:Queue,behind:Queue", waiting);
    Assert.areEqual("first,bob,b2,ada,both,both,behind,a1", order);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsAMessageTheFullDiskKeptOutOnceItWorksWhileAnotherTeammateStillWaitsForAnAnswer(isUnreadable: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    const findAsync = host.chats.findAsync.bind(host.chats);
    let isFull = true;
    let tries = 0;
    host.messages.insertAsync = async (message, transaction) => {
      if (isFull) {
        tries += 1;
        ChangeSignal.notify();
        throw Object.assign(new Error("The disk is full"), { errcode: 13 });
      }
      await insertAsync(message, transaction);
    };

    await chat.writeAsync("bob", MessageDelivery.Queue, [chat.bob]);
    await host.until("the first try", () => tries === 1);
    await chat.goOnAsync();
    const first = [tries, host.timer.pendingWithin(Resources.sendUndoPause)].join();
    if (isUnreadable)
      host.chats.findAsync = () => {
        host.chats.findAsync = findAsync;
        tries += 1;
        ChangeSignal.notify();
        return Promise.reject(Object.assign(new Error("The disk can't be read"), { errcode: 10 }));
      };
    host.timer.advance(Resources.sendUndoPause);
    await host.until("the second try", () => tries === 2);
    await chat.goOnAsync();
    const second = [tries, host.timer.pendingWithin(Resources.sendUndoPause)].join();
    const waiting = await chat.waitingAsync();
    isFull = false;
    host.timer.advance(Resources.sendUndoPause);
    await chat.startedAsync("bob");
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("bob")).status === MessageStatus.Completed);
    host.timer.advance(Resources.sendUndoPause);
    await chat.goOnAsync();
    const during = chat.order().join();
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    const order = await chat.endsAsync(2);

    Assert.areEqual("1,1", first);
    Assert.areEqual("2,1", second);
    Assert.areEqual("bob:Queue", waiting);
    Assert.areEqual("first,bob", during);
    Assert.areEqual("first,bob", order);
    Assert.areEqual(0, host.timer.pendingWithin(Resources.sendUndoPause));
  }

  @TestMethod
  public async sendsAMessageTheFullDiskKeptOutOnceWhenTheOtherTeammateIsAnsweredBeforeTheNextTry(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    let tries = 0;
    host.messages.insertAsync = () => {
      host.messages.insertAsync = insertAsync;
      tries += 1;
      ChangeSignal.notify();
      return Promise.reject(Object.assign(new Error("The disk is full"), { errcode: 13 }));
    };
    await chat.writeAsync("bob", MessageDelivery.Queue, [chat.bob]);
    await host.until("the first try", () => tries === 1);
    await chat.goOnAsync();

    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
    const before = [chat.order().join(), await chat.waitingAsync()].join("|");
    host.timer.advance(Resources.sendUndoPause);
    const order = await chat.endsAsync(2);

    Assert.areEqual("first|bob:Queue", before);
    Assert.areEqual("first,bob", order);
    Assert.areEqual("", await chat.waitingAsync());
    Assert.areEqual(0, host.timer.pendingWithin(Resources.sendUndoPause));
  }

  @TestMethod
  public async keepsAnAnswerToATeammatesFlagBehindAnEarlierMessageToThatTeammateWhileAnotherOneAnswersTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    const flag = await host.personFlags.addAsync(reply, "Release today?");
    await chat.writeAsync("earlier");
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(
      new MessageSendParams(chat.home.id, "#yes", null, null, [], [], chat.bob.id, null, false, [flag.id]), MessageDelivery.Queue));
    await chat.goOnAsync();
    const during = chat.order().join();
    const waiting = await chat.waitingAsync();
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    const order = await chat.endsAsync(3);

    Assert.areEqual("first", during);
    Assert.areEqual("earlier:Queue,yes:Queue", waiting);
    Assert.areEqual("first,earlier,yes", order);
    Assert.areEqual(chat.ada.id, (await chat.replyToAsync("yes")).teammateId);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAMessageToAnOrganizationChatWaitingWhileItsTeammatesReplyWaitsForTheirAnswer(fromAnEarlierVersion: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, chat.ada.id, OrganizationParent.person, 0));
    const home = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, chat.ada.id));
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const requested = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    const reply = Listed.at((await host.engine.sendAsync(await host.askAsync(new MessageSendParams(home.id, "#first", null, null),
      requested, providerId))).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    const added = await host.engine.addWaitingAsync(
      new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(home.id, "#next", null, null), requested, providerId), MessageDelivery.Queue));
    if (fromAnEarlierVersion)
      await host.context.database.connection.executeAsync(
        new SqlQuery("UPDATE waitingMessages SET json = json_set(json, '$.message.responderTeammateId', NULL, '$.message.mentionedTeammateIds', json('[\"earlier\"]')) WHERE id = ?", [added.id]));
    const stored = Listed.at((await host.engine.listWaitingAsync(new ChatIdParams(home.id))).messages, 0).message.responderTeammateId;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(home.id, "#last", null, null),
      requested, providerId), MessageDelivery.Queue));
    await chat.goOnAsync();
    const during = chat.order().join();
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(home.id))).messages.map(t => t.message.text).join();
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    const order = await chat.endsAsync(3);

    Assert.areEqual(fromAnEarlierVersion ? null : chat.ada.id, stored);
    Assert.areEqual("first", during);
    Assert.areEqual("#next,#last", waiting);
    Assert.areEqual("first,next,last", order);
    Assert.areEqual(chat.ada.id, reply.teammateId);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsOnlyTheRunningReplyForStopAndSendAndAnswersTheWaitingMessagesOfOtherChatsAfterThePersons(isQueuedFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.hold("first");
    const first = Listed.at((await chat.startAsync("first")).replies, 0);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two", chat.bob, true);
    await chat.sendFromOtherAsync("three");
    await chat.writeAsync("mine");
    const now = await chat.writeAsync("now", isQueuedFirst ? MessageDelivery.Queue : MessageDelivery.StopAndSend);
    if (isQueuedFirst)
      await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(now.id));
    const order = await chat.endsAsync(6);
    const replies = (await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("first,now,mine,one,two,three", order);
    Assert.areEqual(first.id, replies.filter(t => t.status !== MessageStatus.Completed).map(t => t.id).join());
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(first.id))?.status);
    Assert.areEqual("", (await chat.toldAsync()).filter(t => t.includes("before it read")).join());
  }

  @TestMethod
  public async answersAMessageThatComesWhileStopAndSendStopsTheRunningReplyAfterThePersons(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const stopping = Promise.withResolvers<void>();
    chat.duringTurn = label => label === "first" ? stopping.promise : Promise.resolve();
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("now", MessageDelivery.StopAndSend);
    await chat.sendFromOtherAsync("two", chat.bob);
    const during = chat.order().join();
    stopping.resolve();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first", during);
    Assert.areEqual("first,now,one,two", order);
    Assert.areEqual(MessageStatus.Completed, (await chat.replyToAsync("one")).status);
    Assert.areEqual(MessageStatus.Completed, (await chat.replyToAsync("two")).status);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsAStopAndSendMessageBeforeOneFromAnotherChatWhoseReplyIsAboutToStart(isQueuedFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startOutsiderAsync();
    const preparing = Promise.withResolvers<void>();
    const checkFolderAsync = host.projects.checkFolderAsync.bind(host.projects);
    let checks = 0;
    host.projects.checkFolderAsync = async (path, projectId) => {
      checks += 1;
      ChangeSignal.notify();
      await preparing.promise;
      return checkFolderAsync(path, projectId);
    };
    await chat.sendFromOtherAsync("one");
    await host.until("the check before the first reply", () => checks === 1);
    await chat.sendFromOtherAsync("two", chat.bob);
    const now = await chat.writeAsync("now", isQueuedFirst ? MessageDelivery.Queue : MessageDelivery.StopAndSend);
    if (isQueuedFirst)
      await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(now.id));
    preparing.resolve();
    const order = await chat.endsAsync(3);

    Assert.areEqual("now,one,two", order);
    Assert.areEqual("now,now>,one,one>,two,two>", await chat.rowsAsync());
    Assert.isTrue((await chat.messagesAsync()).every(t => t.status === MessageStatus.Completed));
  }

  @TestMethod
  public async keepsAWaitingMessageBehindThePersonsWhileAReplyThatAskedThePersonIsStillStopping(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const stopping = Promise.withResolvers<void>();
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyOrderTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    const updateAsync = host.messages.updateAsync.bind(host.messages);
    host.messages.updateAsync = async (message, transaction) => {
      if (message.id === reply.id && message.status === MessageStatus.Cancelled)
        await stopping.promise;
      await updateAsync(message, transaction);
    };
    await chat.startOutsiderAsync();
    chat.hold("one");
    await chat.sendFromOtherAsync("one", chat.bob);
    await chat.startedAsync("one");
    await chat.sendFromOtherAsync("two", chat.bob);
    await chat.writeAsync("now", MessageDelivery.StopAndSend);
    await chat.goOnAsync();
    const during = chat.order().join();
    stopping.resolve();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,one", during);
    Assert.areEqual("first,one,now,two", order);
    Assert.areEqual(MessageStatus.Completed, (await chat.replyToAsync("two")).status);
  }

  @TestMethod
  public async sendsAStopAndSendMessageBeforeOneFromAnotherChatThatWaitsForResumeAndKeepsThatOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await host.engine.stopAgentsAsync();
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.goOnAsync();
    const held = chat.order().join();
    await chat.writeAsync("now", MessageDelivery.StopAndSend);
    await chat.startedAsync("now");
    await chat.goOnAsync();
    const stopped = [chat.order().join(), (await chat.replyToAsync("one")).status].join("|");
    await host.engine.resumeAgentsAsync();
    const order = await chat.endsAsync(2);

    Assert.areEqual("", held);
    Assert.areEqual(`now|${MessageStatus.Pending}`, stopped);
    Assert.areEqual("now,one", order);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsTheRestOfThePersonsOwnMessageForStopAndSend(isQueuedFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.hold("first");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.home.id, "@Ada @Bob #first", null, null, [], [chat.ada.id, chat.bob.id]));
    await chat.startedAsync("first");
    const now = await chat.writeAsync("now", isQueuedFirst ? MessageDelivery.Queue : MessageDelivery.StopAndSend);
    if (isQueuedFirst)
      await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(now.id));
    const order = await chat.endsAsync(2);
    const statuses = await Promise.all(sent.replies.map(async t => (await host.messages.findAsync(t.id))?.status));

    Assert.areEqual("first,now", order);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(), statuses.join());
  }

  @TestMethod
  public async endsAStopOfTheChatWithoutWaitingForThePersonsNextReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    const release = chat.hold("mine");
    await chat.writeAsync("mine");

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.home.id));
    await chat.startedAsync("mine");
    release();
    const order = await chat.endsAsync(2);

    Assert.areEqual(2, stopped.length);
    Assert.areEqual("first,mine", order);
  }

  @TestMethod
  public async keepsAMessageThatCantBeSentWithItsReasonAndAnswersThePersonsNextOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("unsent", MessageDelivery.Queue, [chat.bob]);
    await chat.writeAsync("mine");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(chat.bob.providerId, false));
    release();
    const order = await chat.endsAsync(3);
    const kept = (await host.engine.listWaitingAsync(new ChatIdParams(chat.home.id))).messages;

    Assert.areEqual("first,mine,one", order);
    Assert.areEqual("unsent:Queue", await chat.waitingAsync());
    Assert.isNotNull(Listed.at(kept, 0).failure);
  }

  @TestMethod
  public async triesAMessageThatCanNeitherBeSentNorKeepItsReasonOnceBeforeEachReplyAndAnswersItOnceItCan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two");
    await chat.writeAsync("mine");
    const connection = host.context.database.connection;
    for (const action of ["DELETE", "UPDATE"])
      await connection.executeAsync(new SqlQuery(`CREATE TRIGGER fails${action} BEFORE ${action} ON waitingMessages BEGIN SELECT RAISE(ABORT, 'disk full'); END`));
    chat.duringTurn = async label => {
      if (label === "one")
        for (const action of ["DELETE", "UPDATE"])
          await connection.executeAsync(new SqlQuery(`DROP TRIGGER fails${action}`));
    };
    release();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,one,mine,two", order);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`A waiting message in the chat ${chat.home.id} wasn't sent: `)).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async goesOnWithTheNextReplyWhenTheWaitingMessagesCantBeReadAndAnswersThemOnceTheyCan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two");
    await chat.writeAsync("mine");
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE waitingMessages RENAME TO heldMessages"));
    chat.duringTurn = async label => {
      if (label === "one")
        await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE heldMessages RENAME TO waitingMessages"));
    };
    release();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,one,mine,two", order);
    Assert.isTrue(host.log.lines.some(t => t.startsWith(`A waiting message in the chat ${chat.home.id} wasn't sent: `)), host.log.lines.join("\n"));
  }

  @TestMethod
  public async givesATeammateEachSkippedMessageInFullInItsOwnTurnAndNotBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("forBob", chat.bob);
    await chat.writeAsync("mine");
    release();
    await chat.endsAsync(4);
    const [first, mine, one] = ["first", "mine", "one"].map(t => chat.requestOf(t));

    Assert.isNull(first?.resumeNativeSessionId ?? null);
    Assert.areEqual("session-1,session-1", [mine, one].map(t => t?.resumeNativeSessionId).join());
    for (const prompt of [mine?.prompt, mine?.freshPrompt]) {
      Assert.isFalse(prompt?.includes("#one") ?? true, prompt ?? "no prompt");
      Assert.isFalse(prompt?.includes("#forBob") ?? true, prompt ?? "no prompt");
    }
    for (const prompt of [one?.prompt, one?.freshPrompt])
      Assert.isTrue(prompt?.includes('in chat "Other"') === true && prompt.endsWith("@Ada #one"), prompt ?? "no prompt");
  }

  @TestMethod
  public async givesATeammateASkippedMessageWhoseOwnTurnWasStoppedWithItsNextTurnOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    const one = Listed.at((await chat.sendFromOtherAsync("one")).replies, 0);
    const releaseMine = chat.hold("mine");
    await chat.writeAsync("mine");
    release();
    await chat.startedAsync("mine");
    await host.until("the running reply", async () => (await chat.replyToAsync("mine")).status === MessageStatus.Running);
    const startedAt = (await chat.replyToAsync("mine")).startedAt ?? "";
    while (new Date().toISOString() <= startedAt)
      await setImmediate();
    await host.engine.cancelAsync(new MessageIdParams(one.id));
    await chat.writeAsync("next");
    await chat.writeAsync("last");
    releaseMine();
    const order = await chat.endsAsync(4);

    Assert.areEqual("first,mine,next,last", order);
    Assert.areEqual("false,true,false", ["mine", "next", "last"].map(t => chat.requestOf(t).prompt.includes("#one")).join());
    Assert.isTrue(chat.requestOf("last").freshPrompt?.includes("#one") ?? false, chat.requestOf("last").freshPrompt ?? "no prompt");
  }
}
