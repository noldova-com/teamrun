/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, TurnDetail, TurnOutcome, TurnResult, TurnWake, type WakeTurn } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatSessionResetParams, DetailKind, EventName, Message,
  MessageAuthor, MessageDelivery, MessageIdsParams, MessagesMovedPayload, MessageStatus, ObservedSettings, PersonAnswerParams,
  SenderEnvironment } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HeldRead } from "../../fixtures/held-read.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { ShownRows } from "../../fixtures/shown-rows.fixture.js";

@TestClass
export class ReplyPlacesTests {
  private static readonly steps: readonly string[] = [
    "moved: woken Pending, held Running",
    "updated: held Pending",
    "created: woken Pending",
    "updated: woken Running",
    "moved: one Completed, held Pending",
    "created: one Completed",
    "moved: two Completed, held Pending",
    "created: two Completed",
    "updated: woken Completed",
    "updated: held Running",
    "created: three Completed",
    "updated: held Completed"
  ];
  private static readonly accept: ApprovalOption = new ApprovalOption("accept", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once);

  @TestMethod
  public async standsAWaitingReplyAfterThePersonsAnsweredQuestionAndAMessageSteeredIntoItLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const releases = ["first", "question", "one"].map(t => chat.hold(t));
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("question");
    const waiting = await chat.rowsAsync();
    releases[0]?.();
    await chat.startedAsync("question");
    const answering = await chat.rowsAsync();
    chat.steer = () => Promise.resolve(true);
    releases[1]?.();
    await chat.startedAsync("one");
    await chat.writeAsync("thanks", MessageDelivery.Steer);
    await host.until("the stored steer", async () => (await chat.rowsAsync()).endsWith("thanks"));
    releases[2]?.();
    await chat.endsAsync(3);

    Assert.areEqual("first,first>,one,one>", waiting);
    Assert.areEqual("first,first>,question,question>,one,one>", answering);
    Assert.areEqual("first,first>,question,question>,one,one>,thanks", await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async putsAMessageSteeredIntoTheRunningReplyAndALineOfTheChatBeforeTheWaitingReplies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two");
    await chat.writeAsync("steered", MessageDelivery.Steer);
    await host.until("the stored steer", async () => (await chat.rowsAsync()).includes("steered"));
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.home.id, chat.ada.id));
    const rows = await chat.rowsAsync();
    const moves = host.listener.count(EventName.MessagesMoved);
    release();
    await chat.endsAsync(3);

    Assert.areEqual("first,first>,steered,Context reset for Ada.,one,one>,two,two>", rows);
    Assert.areEqual(2, moves);
    Assert.areEqual(rows, await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async standsThePersonsQuestionBetweenAMessageAnsweredBeforeItAndOneThatStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const releases = ["first", "one"].map(t => chat.hold(t));
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.sendFromOtherAsync("two");
    releases[0]?.();
    await chat.startedAsync("one");
    await chat.writeAsync("question");
    releases[1]?.();
    await chat.endsAsync(4);

    Assert.areEqual("first,first>,one,one>,question,question>,two,two>", await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async standsStopAndSendsMessageAfterTheReplyItStoppedAndBeforeEveryWaitingOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("mine");
    await chat.writeAsync("now", MessageDelivery.StopAndSend);
    await chat.endsAsync(4);

    Assert.areEqual("first,first>,now,now>,mine,mine>,one,one>", await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async standsAReplyThatStartsBeforeAnEarlierWaitingOneWhereItStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyPlacesTests.accept]);
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    host.adapter.approvalAsk = null;
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("ada");
    await chat.sendFromOtherAsync("bob", chat.bob);
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("bob")).status === MessageStatus.Completed);
    const during = await chat.rowsAsync();
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await chat.endsAsync(3);

    Assert.areEqual("first,first>,bob,bob>,ada,ada>", during);
    Assert.areEqual(during, await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async standsAWakeThatRunsAtOnceBeforeTheWaitingRepliesAndNeverMovesItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    await chat.startAsync("first");
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    const wake = await listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    const running = await chat.rowsAsync();
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.home.id, chat.ada.id));
    const reset = await chat.rowsAsync();
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    release();
    await chat.endsAsync(2);

    Assert.areEqual("first,first>,first>,one,one>", running);
    Assert.areEqual("first,first>,first>,Context reset for Ada.,one,one>", reset);
    Assert.areEqual(reset, await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async givesAWakesReplyTheNumberItWasMovedToWhileItsModeIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    const sent = await chat.startAsync("first");
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    ReplyPlacesTests.onReadAfterAMove(host, sent.sent.id, () => host.engine.resetSessionAsync(new ChatSessionResetParams(chat.home.id, chat.ada.id)));
    const wake = await listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    const opened = await chat.rowsAsync();
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    release();
    await chat.endsAsync(2);

    Assert.areEqual("first,first>,Context reset for Ada.,first>,one,one>", opened);
    Assert.areEqual(opened, await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async leavesAWakeThatRunsAtOnceWhereItIsWhenItsTurnComesWhileItsToolsOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("first");
    const reply = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    const opening = Promise.withResolvers<void>();
    const reached = ReplyPlacesTests.onReadAfterAMove(host, reply.id, () => opening.promise);
    const wake = await listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    await reached;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.home.id, chat.ada.id));
    release();
    await host.until("the end of the first reply", async () => (await chat.replyToAsync("first")).status === MessageStatus.Completed);
    await chat.goOnAsync();
    const during = await chat.rowsAsync();
    opening.resolve();
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await chat.endsAsync(2);

    Assert.areEqual("first,first>,first>,Context reset for Ada.,one,one>", during);
    Assert.areEqual(during, await chat.rowsAsync());
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async standsAReplyThatWaitsForAWakeBelowItWithThePersonsMessagesInTheirOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const steered: string[] = [];
    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    wake.onSteerable(t => {
      steered.push(`wake ${t.text.split("#").at(-1)}`);
      return Promise.resolve(true);
    });
    const { id: woken } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 1);
    const waiting = await ReplyPlacesTests.placesAsync(chat, held, woken);

    for (const label of ["one", "two"]) {
      await chat.writeAsync(label, MessageDelivery.Steer);
      await host.until(`the stored ${label}`, async () => (await chat.rowsAsync()).includes(label));
    }
    const during = await ReplyPlacesTests.placesAsync(chat, held, woken);
    await host.engine.answerPersonAsync(new PersonAnswerParams(SenderEnvironment.read(wake.environment) ?? "none", "Both are done."));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The tests pass.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the end of the wake", async () => (await chat.messagesAsync()).some(t => t.id === woken && t.status === MessageStatus.Completed));
    listener.onSteerable?.(t => {
      steered.push(`held ${t.text.split("#").at(-1)}`);
      return Promise.resolve(true);
    });
    await chat.writeAsync("three", MessageDelivery.Steer);
    await host.until("the stored three", async () => (await chat.rowsAsync()).includes("three"));
    release();
    await host.engine.waitForIdle();
    const after = await ReplyPlacesTests.placesAsync(chat, held, woken);
    const messages = await chat.messagesAsync();
    const [first, second] = [messages.find(t => t.id === held), messages.find(t => t.id === woken)];

    Assert.areEqual("zero,,first,woken,held", waiting);
    Assert.areEqual("zero,,first,woken,one,two,held", during);
    Assert.areEqual("zero,,first,woken,one,two,held,three", after);
    Assert.areEqual("wake one,wake two,held three", steered.join());
    Assert.areEqual(ReplyPlacesTests.steps.join("\n"), ReplyPlacesTests.traceOf(host, chat, held, woken).join("\n"));
    Assert.areEqual("Both are done.|The tests pass.", second?.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|"));
    Assert.isTrue(String(first?.startedAt) >= String(second?.endedAt));
    Assert.areEqual(1, ReplyPlacesTests.mostWorkingIn(host, chat));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async keepsAHeldReplyWaitingUntilTheWakeEndsAndNeverMovesOneThatHasWorked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const places: string[] = [];
    const states: string[] = [];
    for (const [index, task] of ["task-1", "task-2"].entries()) {
      const before = new Set((await chat.messagesAsync()).map(t => t.id));
      const wake = await waker.onWakeAsync(new TurnWake(task, "npm test"));
      Assert.isNotNull(wake);
      const { id: woken } = Listed.at((await chat.messagesAsync()).filter(t => !before.has(t.id)), 0);
      if (index === 0)
        await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "I look at it.", null, "a-1"));
      await chat.goOnAsync();
      states.push(String((await host.messages.findAsync(held))?.status));
      places.push((await chat.messagesAsync()).flatMap(t => t.id === held ? ["held"] : t.id === woken ? ["woken"] : []).join());
      wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
      await host.until("the end of the wake", async () => (await chat.messagesAsync()).some(t => t.id === woken && t.status === MessageStatus.Completed));
      await host.until("the held reply's turn", async () => (await host.messages.findAsync(held))?.status === MessageStatus.Running);
    }
    const [started] = (await chat.messagesAsync()).filter(t => t.id === held);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("woken,held|held,woken", places.join("|"));
    Assert.areEqual("Pending|Running", states.join("|"));
    Assert.isTrue(String(started?.startedAt) <= String(started?.details[0]?.createdAt));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async keepsAReplyThatStartsWhileAWakeRunsWaitingUntilTheWakeEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.detailTexts = [];
    const releases = ["first", "question"].map(t => chat.hold(t));
    const { id: first } = Listed.at((await chat.startAsync("first")).replies, 0);
    const waker = host.adapter.lastListener;
    Assert.isNotNull(waker);
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("question");
    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    const { id: woken } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== first), 0);
    releases[0]?.();
    await chat.startedAsync("question");
    await chat.goOnAsync();
    const { id: held } = await chat.replyToAsync("question");
    const during = await host.messages.findAsync(held);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the held reply's turn", async () => (await host.messages.findAsync(held))?.status === MessageStatus.Running);
    releases[1]?.();
    await chat.endsAsync(2);
    const messages = await chat.messagesAsync();

    Assert.areEqual(MessageStatus.Pending, during?.status);
    Assert.isNull(during?.startedAt);
    Assert.areEqual("first,,woken,question,held", await ReplyPlacesTests.placesAsync(chat, held, woken));
    Assert.isTrue(String(messages.find(t => t.id === held)?.startedAt) >= String(messages.find(t => t.id === woken)?.endedAt));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async leavesARowThatEndedOnDiskAsItIsWhenAWakeGoesAheadOfItsReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    Assert.isNotNull(waker);
    host.adapter.detailTexts = [];
    const pageAsync = host.messages.pageAsync.bind(host.messages);
    const preparing = new HeldRead();
    host.messages.pageAsync = async (params, transaction, signal) => {
      await preparing.enterAsync();
      return pageAsync(params, transaction, signal);
    };
    const starting = chat.startAsync("first");
    await preparing.reached;
    const row = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider), 1);
    await host.messages.updateAsync(row.withStatus(MessageStatus.Cancelled, new Date().toISOString()));

    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    const during = await host.messages.findAsync(row.id);
    await host.messages.updateAsync(row);
    preparing.release();
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await starting;
    await host.engine.waitForIdle();

    Assert.isNotNull(wake);
    Assert.areEqual(MessageStatus.Cancelled, during?.status);
    Assert.isNotNull(during?.startedAt ?? null);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(row.id))?.status);
  }

  @TestMethod
  public async letsAHeldReplyGoOnWhenTheWakeAheadOfItCannotOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const { sent } = await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    Assert.isNotNull(waker);
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const steps: Promise<void>[] = [];
    void ReplyPlacesTests.onReadAfterAMove(host, sent.id, () => {
      steps.push(...["one", "two"].map(t => listener.onDetailAsync(new TurnDetail(DetailKind.Text, t, null, t))));
      return Promise.reject(new Error("The message can't be read."));
    });

    const failure = await Assert.throwsAsync(() => waker.onWakeAsync(new TurnWake("task-1", "npm test")), Error);
    await Promise.all(steps);
    const after = await host.messages.findAsync(held);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("The message can't be read.", failure.message);
    Assert.areEqual(MessageStatus.Running, after?.status);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(held))?.status);
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async keepsTheOpenQuestionOfAHeldReplyWhenTheWakeEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);

    const answer = listener.onApprovalRequested(new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [ReplyPlacesTests.accept]));
    await host.until("the held reply's ask", async () => (await host.approvals.listPendingAsync(held)).length === 1);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the held reply below the wake", async () => (await host.messages.findAsync(held))?.startedAt !== null
      && (await chat.messagesAsync()).at(-1)?.id === held && (await chat.messagesAsync()).at(-2)?.status === MessageStatus.Completed);
    await chat.goOnAsync();
    const asking = await host.messages.findAsync(held);
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(await host.approvals.listPendingAsync(held), 0).id, "accept"));
    const chosen = await answer;
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("AwaitingApproval accept", `${asking?.status} ${chosen}`);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(held))?.status);
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async keepsTheAnswerOfAHeldReplyThatEndsWhileTheWakeAheadOfItStillSettles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    const { id: woken } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 1);
    const settling = ReplyPlacesTests.holdRead(host, woken, t => t?.status === MessageStatus.Cancelled);
    const settled = ReplyPlacesTests.stopWakeAsync(host, wake, woken);
    await settling.reached;
    const ending = ReplyPlacesTests.holdRead(host, held, () => !host.engine.runningReplies.some(t => t.messageId === held));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Both are done.", null, "a-1"));
    release();
    await ending.reached;
    const saved = (await chat.messagesAsync()).find(t => t.id === held);
    settling.release();
    await settled;
    const kept = (await chat.messagesAsync()).find(t => t.id === held);
    ending.release();
    await host.engine.waitForIdle();
    const shown = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload)).findLast(t => t.id === held);

    for (const message of [saved, kept, await host.messages.findAsync(held), shown])
      Assert.areEqual("Completed Both are done.", `${message?.status} ${message?.details.map(t => t.text).join()}`);
    Assert.areEqual("zero,,first,woken,held", await ReplyPlacesTests.placesAsync(chat, held, woken));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAHeldReplyWaitingWhenOneWakeEndsWhileTheNextOneOpens(reportsBefore: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const { sent } = await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const first = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(first);
    const { id: ended } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 1);
    const steers: string[] = [];
    const reportAsync = async (): Promise<void> => {
      listener.onSteerable?.(t => Promise.resolve(steers.push(t.text) > 0));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "I look at it.", null, "a-1"));
    };
    if (reportsBefore)
      await reportAsync();
    const opening = Promise.withResolvers<void>();
    const reached = ReplyPlacesTests.onReadAfterAMove(host, sent.id, () => opening.promise);
    const opened = waker.onWakeAsync(new TurnWake("task-2", "npm test"));
    await reached;
    await ReplyPlacesTests.stopWakeAsync(host, first, ended);
    const between = await host.messages.findAsync(held);
    if (!reportsBefore)
      await reportAsync();
    const working = await host.messages.findAsync(held);
    opening.resolve();
    const second = await opened;
    Assert.isNotNull(second);
    const { id: woken } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 2);
    await host.until("the second wake's reply", async () => (await host.messages.findAsync(woken))?.status === MessageStatus.Running);
    const beside = await host.messages.findAsync(held);
    second.onSteerable(() => Promise.resolve(true));
    await chat.writeAsync("one", MessageDelivery.Steer);
    await host.until("the stored one", async () => (await chat.rowsAsync()).includes("one"));
    second.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the held reply's turn", async () => (await host.messages.findAsync(held))?.status === MessageStatus.Running);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("Pending,Pending,Pending", [between, working, beside].map(t => t?.status).join());
    Assert.areEqual(0, steers.length);
    Assert.areEqual("zero,,first,,woken,one,held", await ReplyPlacesTests.placesAsync(chat, held, woken));
    Assert.areEqual(1, ReplyPlacesTests.mostWorkingIn(host, chat));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async givesAnUrgentMessageToTheNextWakeWhileTheOneBeforeItStillCleansUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    Assert.isNotNull(waker);
    await chat.startOutsiderAsync();
    const first = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(first);
    const { id: ended } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 1);
    const cleaning = ReplyPlacesTests.holdRead(host, ended, t => t?.status === MessageStatus.Completed);
    first.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await cleaning.reached;
    const second = await waker.onWakeAsync(new TurnWake("task-2", "npm test"));
    Assert.isNotNull(second);
    const steers: string[] = [];
    second.onSteerable(t => Promise.resolve(steers.push(String(t.text.split("#").at(-1))) > 0));

    await chat.sendUrgentAsync("two");
    await host.until("the urgent message in the second wake's reply", () => steers.length > 0);
    const waiting = await host.messages.findAsync(held);
    cleaning.release();
    second.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the held reply's turn", async () => (await host.messages.findAsync(held))?.status === MessageStatus.Running);
    release();
    await chat.endsAsync(2);

    Assert.areEqual("two|Pending", `${steers.join()}|${waiting?.status}`);
    Assert.areEqual(1, ReplyPlacesTests.mostWorkingIn(host, chat));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  public async letsAHeldReplyThatTakesASteerGoOnOnlyOnceTheNextWakeIsRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const { sent } = await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const first = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(first);
    const { id: ended } = Listed.at((await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider && t.id !== held), 1);
    const opening = Promise.withResolvers<void>();
    const reached = ReplyPlacesTests.onReadAfterAMove(host, sent.id, () => opening.promise);
    const refused = Assert.throwsAsync(() => waker.onWakeAsync(new TurnWake("task-2", "npm test")), Error);
    await reached;
    await ReplyPlacesTests.stopWakeAsync(host, first, ended);
    listener.onSteerable?.(() => Promise.resolve(true));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "I look at it.", null, "a-1"));
    const between = await host.messages.findAsync(held);
    opening.reject(new Error("The message can't be read."));
    const failure = await refused;
    const states = (await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider).map(t => t.status).toSorted().join();
    const after = await host.messages.findAsync(held);
    release();
    await host.engine.waitForIdle();

    Assert.areEqual("The message can't be read.", failure.message);
    Assert.areEqual("Pending,Running", [between, after].map(t => t?.status).join());
    Assert.areEqual("Cancelled,Completed,Interrupted,Running", states);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(held))?.status);
    Assert.areEqual(1, ReplyPlacesTests.mostWorkingIn(host, chat));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async handsMessagesToTheReplyThatRunsAndNeverToTheHeldOneWhileItWaits(wakeTakes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    await chat.startOutsiderAsync();
    const wake = await waker.onWakeAsync(new TurnWake("task-1", "npm test"));
    Assert.isNotNull(wake);
    const steered: string[] = [];
    const takeAsync = async (name: string, text: string): Promise<boolean> => {
      steered.push(`${name} ${text.split("#").at(-1)} ${(await host.messages.findAsync(held))?.status}`);
      return ChangeSignal.after(Promise.resolve(true));
    };
    listener.onSteerable?.(t => takeAsync("held", t.text));
    if (wakeTakes)
      wake.onSteerable(t => takeAsync("wake", t.text));

    await chat.writeAsync("one", MessageDelivery.Steer);
    await chat.sendUrgentAsync("two");
    if (wakeTakes)
      await host.until("both messages in the wake's reply", () => steered.length === 2);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("both messages taken in", () => steered.length === 2);
    await host.until("the held reply's turn", async () => (await host.messages.findAsync(held))?.status === MessageStatus.Running);
    release();
    await chat.endsAsync(2);

    Assert.areEqual(wakeTakes ? "wake one Pending,wake two Pending" : "held one Running,held two Running", steered.toSorted().join());
    Assert.areEqual(1, ReplyPlacesTests.mostWorkingIn(host, chat));
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  @TestMethod
  @TestData("the held reply's wait")
  @TestData("the wake's reply")
  public async letsAHeldReplyGoOnWhenTheDiskRefusesToSave(refused: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    await chat.startAsync("zero");
    await host.engine.waitForIdle();
    const waker = host.adapter.lastListener;
    host.adapter.detailTexts = [];
    const release = chat.hold("first");
    const { id: held } = Listed.at((await chat.startAsync("first")).replies, 0);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(waker);
    Assert.isNotNull(listener);
    const { insertAsync, updateAsync } = host.messages;
    host.messages.insertAsync = async (message, transaction) => {
      host.messages.insertAsync = insertAsync;
      if (refused === "the wake's reply")
        throw new Error("The disk is full.");
      await host.messages.insertAsync(message, transaction);
    };
    host.messages.updateAsync = async (message, transaction) => {
      if (refused === "the held reply's wait" && message.id === held && message.status === MessageStatus.Pending) {
        host.messages.updateAsync = updateAsync;
        throw new Error("The disk is full.");
      }
      await updateAsync.call(host.messages, message, transaction);
    };

    const failure = await Assert.throwsAsync(() => waker.onWakeAsync(new TurnWake("task-1", "npm test")), Error);
    const states = (await chat.messagesAsync()).filter(t => t.author === MessageAuthor.Provider).map(t => t.status).join();
    listener.onSteerable?.(() => Promise.resolve(true));
    await chat.writeAsync("one", MessageDelivery.Steer);
    await host.until("the stored one", async () => (await chat.rowsAsync()).includes("one"));
    release();
    await host.engine.waitForIdle();
    const activity = host.context.projectActivity;
    const [project] = await host.projects.listAsync();
    Assert.isDefined(project);
    activity.leave(activity.enter(project.project.rootPath));

    Assert.areEqual("The disk is full.", failure.message);
    Assert.areEqual(refused === "the wake's reply" ? "Completed,Running" : "Completed,Interrupted,Running", states);
    Assert.areEqual(refused === "the wake's reply" ? "zero,,first,held,one" : "zero,,first,,held,one", await ReplyPlacesTests.placesAsync(chat, held, held));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(held))?.status);
    await ReplyPlacesTests.showsTheStoredRowsAsync(host, chat);
  }

  private static traceOf(host: CoreHost, chat: BusyChat, held: string, woken: string): readonly string[] {
    const placeOf = (message: Message): string => {
      const label = message.id === held ? "held" : message.id === woken ? "woken" : message.details[0]?.text.split("#").at(-1);
      return `${label} ${message.status}`;
    };
    const steps: string[] = [];
    const states = new Map<string, MessageStatus>();
    for (const event of host.listener.events) {
      const moved = event.name === EventName.MessagesMoved ? MessagesMovedPayload.fromJson(event.payload) : null;
      const message = event.name === EventName.MessageCreated || event.name === EventName.MessageUpdated ? Message.fromJson(event.payload) : null;
      const step = moved?.chatId === chat.home.id ? `moved: ${moved.messages.map(placeOf).join(", ")}`
        : message?.chatId === chat.home.id ? `${event.name === EventName.MessageCreated ? "created" : "updated"}: ${placeOf(message)}` : null;
      if (!Object.isNull(step) && (Object.isNull(message) || states.get(message.id) !== message.status))
        steps.push(step);
      if (!Object.isNull(message))
        states.set(message.id, message.status);
    }
    return steps.slice(steps.findIndex(t => t.startsWith("moved")));
  }

  private static holdRead(host: CoreHost, messageId: string, isReached: (stored: Message | null) => boolean): HeldRead {
    const findAsync = host.messages.findAsync.bind(host.messages);
    const held = new HeldRead();
    host.messages.findAsync = async (id, transaction) => {
      const stored = await findAsync(id, transaction);
      if (id === messageId && Object.isUndefined(transaction) && isReached(stored))
        await held.enterAsync();
      return stored;
    };
    return held;
  }

  private static async stopWakeAsync(host: CoreHost, wake: WakeTurn, messageId: string): Promise<void> {
    const stopped = host.engine.stopRunningAsync(new MessageIdsParams([messageId]));
    wake.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("fake", null, null, null), null));
    await stopped;
  }

  private static onReadAfterAMove(host: CoreHost, messageId: string, actAsync: () => Promise<unknown>): Promise<void> {
    const findAsync = host.messages.findAsync.bind(host.messages);
    const moves = host.listener.count(EventName.MessagesMoved);
    const reached = Promise.withResolvers<void>();
    host.messages.findAsync = async (id, transaction) => {
      if (id === messageId && Object.isUndefined(transaction) && host.listener.count(EventName.MessagesMoved) > moves) {
        host.messages.findAsync = findAsync;
        reached.resolve();
        await actAsync();
      }
      return findAsync(id, transaction);
    };
    return reached.promise;
  }

  private static mostWorkingIn(host: CoreHost, chat: BusyChat): number {
    const states = new Map<string, MessageStatus>();
    let most = 0;
    for (const event of host.listener.events.filter(t => t.name === EventName.MessageCreated || t.name === EventName.MessageUpdated)) {
      const message = Message.fromJson(event.payload);
      if (message.chatId === chat.home.id && message.author === MessageAuthor.Provider)
        states.set(message.id, message.status);
      most = Math.max(most, [...states.values()].filter(t => t === MessageStatus.Running).length);
    }
    return most;
  }

  private static async placesAsync(chat: BusyChat, held: string, woken: string): Promise<string> {
    return (await chat.messagesAsync()).map(t => t.id === held ? "held" : t.id === woken ? "woken" : t.author === MessageAuthor.Provider ? String.empty
      : t.details[0]?.text.split("#").at(-1)).join();
  }

  private static async showsTheStoredRowsAsync(host: CoreHost, chat: BusyChat): Promise<void> {
    const stored = (await chat.messagesAsync()).map(t => `${t.sequence}:${t.id}`).join();
    Assert.areEqual(stored, ShownRows.after(chat.home.id, host.listener.events));
  }
}
