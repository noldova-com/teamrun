/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatSessionResetParams, EventName, MessageDelivery, MessageStatus,
  ObservedSettings } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { ShownRows } from "../../fixtures/shown-rows.fixture.js";

@TestClass
export class ReplyPlacesTests {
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
  public async standsStopAndSendsMessageAfterTheRepliesItStoppedAndBeforeThePersonsOtherOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.hold("first");
    await chat.startAsync("first");
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("one");
    await chat.writeAsync("mine");
    await chat.writeAsync("now", MessageDelivery.StopAndSend);
    await chat.endsAsync(3);

    Assert.areEqual("first,first>,one,one>,now,now>,mine,mine>", await chat.rowsAsync());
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
    ReplyPlacesTests.onReadAfterAMove(host, sent.message.id, () => host.engine.resetSessionAsync(new ChatSessionResetParams(chat.home.id, chat.ada.id)));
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

  private static async showsTheStoredRowsAsync(host: CoreHost, chat: BusyChat): Promise<void> {
    const stored = (await chat.messagesAsync()).map(t => `${t.sequence}:${t.id}`).join();
    Assert.areEqual(stored, ShownRows.after(chat.home.id, host.listener.events));
  }
}
