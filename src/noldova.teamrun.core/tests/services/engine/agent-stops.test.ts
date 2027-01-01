/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, QuestionAsk, Resources, TaskStart, TurnWake } from "@noldova/teamrun.core";
import {
  ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, type Chat, ChatIdParams, CommandStartParams, EventName,
  Harness, type Message, MessageAuthor, MessageDelivery, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus, QuestionAnswer, QuestionOption,
  RequestedSettings, SenderEnvironment, SubAgentStartParams, type Teammate, TeammateCreateParams, WaitingMessageAddParams, WaitingMessageEditParams,
  WaitingMessageIdParams, WaitingMessagesPayload
} from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { CommitGap } from "../../fixtures/commit-gap.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";
import { HeldTurn } from "../../fixtures/held-turn.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class AgentStopsTests {
  @TestMethod
  public async endsTheRunningReplyTheOneThatWaitsForItsTurnAndTheOneThatAsksInEveryChatAndResumeStartsNoneAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "Bash", "npm test", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    const asking = Listed.at((await AgentStopsTests.askAsync(host, second, "Run the tests")).replies, 0);
    await host.until("the approval", async () => (await host.approvals.listPendingAsync(asking.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;
    const queued = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(2);

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const stopped = await AgentStopsTests.statusesAsync(host, [...queued.replies, asking]);
    host.adapter.holdUntilAbort = false;
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Cancelled,Cancelled,Cancelled", stopped);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(asking.id)).length);
    Assert.areEqual("Cancelled,Cancelled,Cancelled", await AgentStopsTests.statusesAsync(host, [...queued.replies, asking]));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("", host.log.lines.filter(t => t.startsWith("A stopped reply")).join("\n"));
  }

  @TestMethod
  public async endsAReplyThatACommandWokeAsThePersonWouldAndResumeStartsItNoMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = true;
    Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(2);
    const woken = Listed.at(await AgentStopsTests.chatAsync(host, chat), -1);

    await AgentStopsTests.stopAndResumeAsync(host);

    Assert.areEqual(MessageStatus.Cancelled, await AgentStopsTests.statusesAsync(host, [woken]));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(String.empty, await AgentStopsTests.noticesAsync(host, chat));
  }

  @TestMethod
  public async endsAReplyThatAnotherChatWokeAsThePersonWouldAndResumeStartsItNoMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const [alice, bob] = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["Asked."], ["Fixed."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null,
          SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment), true)));
      await Promise.allSettled(crossed);
    };
    host.adapter.holdTurn = async (_request, signal) => {
      if (host.adapter.requests.length === 3 && !signal.aborted)
        await new Promise(resolve => signal.addEventListener("abort", resolve));
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    const woken = Listed.at(await AgentStopsTests.chatAsync(host, first), -1);

    await AgentStopsTests.stopAndResumeAsync(host);

    Assert.areEqual(alice.id, woken.teammateId);
    Assert.areEqual(MessageStatus.Cancelled, await AgentStopsTests.statusesAsync(host, [woken]));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(String.empty, await AgentStopsTests.noticesAsync(host, first));
  }

  @TestMethod
  public async endsAReplyWaitingForAnAnswerAsThePersonWouldWithdrawsTheQuestionAndResumeStartsItNoMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionAsk = new QuestionAsk("msg-1", "request_user_input",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Desktop", ""), new QuestionOption("Web", "")], false, true, false)]);
    const asking = Listed.at((await AgentStopsTests.askAsync(host, chat, "Ask me")).replies, 0);
    await host.until("the question", async () => (await host.approvals.listPendingAsync(asking.id)).length === 1, host.runs());
    host.adapter.questionAsk = null;

    await AgentStopsTests.stopAndResumeAsync(host);

    Assert.areEqual(MessageStatus.Cancelled, await AgentStopsTests.statusesAsync(host, [asking]));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(asking.id)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAQueuedMessageWaitingUntilResumeAndSendsTheOneThePersonSendsNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    await AgentStopsTests.waitAsync(host, chat, "First in the queue");
    const chosen = await AgentStopsTests.waitAsync(host, chat, "Second in the queue");
    host.adapter.holdUntilAbort = false;

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const held = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(chosen));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const sent = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("1,First in the queue|Second in the queue", held);
    Assert.areEqual("2,First in the queue", sent);
    Assert.areEqual("3,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Second in the queue"));
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes("First in the queue"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAMessageWaitingUntilResumeWhenItsSendNowFailsOrAnotherStopComesAsItIsSaved(isStoppedAgain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    const other = await AgentStopsTests.waitAsync(host, chat, "Other");
    const chosen = new WaitingMessageIdParams(await AgentStopsTests.waitAsync(host, chat, "Chosen"));
    host.adapter.holdUntilAbort = false;
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();

    if (isStoppedAgain) {
      using held = new HeldSave(host.context.database.connection, "UPDATE waitingMessages");
      const sending = host.engine.sendWaitingNowAsync(chosen);
      await BoundedWait.endAsync(held.reached.promise);
      await BoundedWait.endAsync(host.engine.stopAgentsAsync());
      held.release();
      await BoundedWait.endAsync(sending);
    }
    else {
      using failed = new FailedCommit("UPDATE waitingMessages", () => undefined);
      await Assert.throwsAsync(() => host.engine.sendWaitingNowAsync(chosen), Error);
      Assert.isTrue(failed.isHit);
    }
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(other));
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,Chosen", stopped);
    Assert.areEqual("2,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Chosen"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAMessageAClientOutsideTheWindowEditsWaitingUntilResumeWhileItsSendNowIsSaved(isBeforeTheSave: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    const other = await AgentStopsTests.waitAsync(host, chat, "Other");
    const chosen = new WaitingMessageIdParams(await AgentStopsTests.waitAsync(host, chat, "Chosen"));
    host.adapter.holdUntilAbort = false;
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const replaced = new WaitingMessageEditParams(chosen.id,
      await host.askAsync(new MessageSendParams(chat.id, "Replaced", null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));

    if (isBeforeTheSave) {
      const { connection } = host.context.database;
      const { runInTransactionAsync } = connection;
      connection.runInTransactionAsync = async work => {
        connection.runInTransactionAsync = runInTransactionAsync;
        await host.engine.editWaitingAsync(replaced, true);
        return connection.runInTransactionAsync(work);
      };
      await BoundedWait.endAsync(host.engine.sendWaitingNowAsync(chosen));
    }
    else {
      using held = new HeldSave(host.context.database.connection, "UPDATE waitingMessages");
      const sending = host.engine.sendWaitingNowAsync(chosen);
      await BoundedWait.endAsync(held.reached.promise);
      await BoundedWait.endAsync(host.engine.editWaitingAsync(replaced, true));
      held.release();
      await BoundedWait.endAsync(sending);
    }
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(other));
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,Replaced", stopped);
    Assert.areEqual("2,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Replaced"));
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(true, true)
  public async sendsAMessageNowOnceWhenAnotherClientsEditOfItFailsWhileTheSendIsSavedUnlessAnotherStopComes(isSavedFirst: boolean, isStoppedAgain: boolean)
    : Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    await host.engine.stopAgentsAsync();
    const chosen = new WaitingMessageIdParams(await AgentStopsTests.waitAsync(host, chat, "Chosen", true));
    const replaced = new WaitingMessageEditParams(chosen.id,
      await host.askAsync(new MessageSendParams(chat.id, "Replaced", null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const { connection } = host.context.database;
    using held = new HeldSave(connection, "UPDATE waitingMessages");
    const sending = host.engine.sendWaitingNowAsync(chosen);
    await BoundedWait.endAsync(held.reached.promise);
    const { runInTransactionAsync } = connection;
    connection.runInTransactionAsync = async work => {
      connection.runInTransactionAsync = runInTransactionAsync;
      const refused = await Assert.throwsAsync(() => connection.runInTransactionAsync(async transaction => {
        await work(transaction);
        throw new RangeError("The disk is full.");
      }), RangeError);
      if (isSavedFirst) {
        held.release();
        await BoundedWait.endAsync(sending);
      }
      if (isStoppedAgain)
        await BoundedWait.endAsync(host.engine.stopAgentsAsync());
      throw refused;
    };

    await Assert.throwsAsync(() => BoundedWait.endAsync(host.engine.editWaitingAsync(replaced, true)), RangeError);
    held.release();
    await BoundedWait.endAsync(sending);
    await host.adapter.requested(isStoppedAgain ? 0 : 1);
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(1);
    await host.engine.waitForIdle();
    const sent = (await AgentStopsTests.chatAsync(host, chat)).filter(t => t.author === MessageAuthor.User).map(t => t.details.at(0)?.text);

    Assert.areEqual(isStoppedAgain ? "0,Chosen" : "1,", stopped);
    Assert.areEqual("1,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
    Assert.areEqual("Chosen", sent.join());
  }

  @TestMethod
  @TestData(false, false, false)
  @TestData(true, false, false)
  @TestData(false, true, false)
  @TestData(true, true, false)
  @TestData(false, false, true)
  @TestData(true, false, true)
  @TestData(false, true, true)
  @TestData(true, true, true)
  public async sendsAWaitingMessageNowWhileAgentsAreStoppedOnlyWhenTheWindowAsksWhoeverQueuedIt(theirs: boolean, fromOutside: boolean,
    active: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    const waited = await AgentStopsTests.waitAsync(host, chat, "Waited", theirs);
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    host.adapter.holdTurn = async (_request, signal) => {
      if (host.adapter.requests.length === 2 && active && !signal.aborted)
        await new Promise(resolve => signal.addEventListener("abort", resolve));
    };
    const running = active ? Listed.at((await AgentStopsTests.askAsync(host, chat, "Mine")).replies, 0) : null;
    await host.adapter.requested(active ? 2 : 1);
    if (!Object.isNull(running))
      await host.until("my running reply", async () => await AgentStopsTests.statusesAsync(host, [running]) === MessageStatus.Running);
    const asked = host.adapter.requests.length;

    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(waited), fromOutside);
    if (!fromOutside) {
      await host.adapter.requested(asked + 1);
      await host.engine.waitForIdle();
    }
    const left = await AgentStopsTests.waitingAsync(host, chat);
    const requests = host.adapter.requests.length;
    const mine = Object.isNull(running) ? String.empty : await AgentStopsTests.statusesAsync(host, [running]);
    const last = Listed.at(await AgentStopsTests.chatAsync(host, chat), -1).status;
    if (active && fromOutside)
      await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual(fromOutside ? "Waited" : String.empty, left);
    Assert.areEqual(fromOutside ? asked : asked + 1, requests);
    Assert.areEqual(!active ? String.empty : fromOutside ? MessageStatus.Running : MessageStatus.Cancelled, mine);
    if (!fromOutside)
      Assert.areEqual(MessageStatus.Completed, last);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheRunningReplyWhenAClientOutsideTheWindowSendsNowAMessageTheWindowQueuedDuringTheStop(editedOutside: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    await host.engine.stopAgentsAsync();
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (_request, signal) => {
      if (host.adapter.requests.length === 1 && !signal.aborted)
        await Promise.race([finish.promise, new Promise(resolve => signal.addEventListener("abort", resolve))]);
    };
    const running = Listed.at((await AgentStopsTests.askAsync(host, chat, "Mine")).replies, 0);
    await host.adapter.requested(1);
    await host.until("my running reply", async () => await AgentStopsTests.statusesAsync(host, [running]) === MessageStatus.Running);
    const waited = await AgentStopsTests.waitAsync(host, chat, "Later");
    const replaced = await host.askAsync(new MessageSendParams(chat.id, "Replaced", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    if (editedOutside)
      await host.engine.editWaitingAsync(new WaitingMessageEditParams(waited, replaced), true);

    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(waited), true);
    const during = [await AgentStopsTests.statusesAsync(host, [running]), await AgentStopsTests.waitingAsync(host, chat)].join();
    finish.resolve();
    await host.until("my finished reply", async () => await AgentStopsTests.statusesAsync(host, [running]) === MessageStatus.Completed);
    if (!editedOutside)
      await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual([MessageStatus.Running, editedOutside ? "Replaced" : "Later"].join(), during);
    Assert.areEqual(editedOutside ? "1,Replaced" : "2,", stopped);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(editedOutside ? "Replaced" : "Later"));
  }

  @TestMethod
  public async keepsAMessageAClientOutsideTheWindowEditsWaitingWhenTheReplyAheadEndsAsTheEditIsSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    await host.engine.stopAgentsAsync();
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length === 1)
        await finish.promise;
    };
    const running = Listed.at((await AgentStopsTests.askAsync(host, chat, "Mine")).replies, 0);
    await host.adapter.requested(1);
    const waited = await AgentStopsTests.waitAsync(host, chat, "Later");
    const replaced = await host.askAsync(new MessageSendParams(chat.id, "Replaced", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const inGap: string[] = [];

    {
      using gap = new CommitGap(host.context.database.connection, "UPDATE waitingMessages", async () => {
        finish.resolve();
        await host.until("my finished reply", async () => await AgentStopsTests.statusesAsync(host, [running]) === MessageStatus.Completed);
        await host.engine.waitForIdle();
        inGap.push(String(host.adapter.requests.length), await AgentStopsTests.waitingAsync(host, chat));
      });
      try {
        await host.engine.editWaitingAsync(new WaitingMessageEditParams(waited, replaced), true);
      }
      finally {
        finish.resolve();
      }
      Assert.isTrue(gap.isHeld, "The edit saved no waiting message, so its commit was never held.");
    }
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,Replaced", inGap.join());
    Assert.areEqual("1,Replaced", stopped);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Replaced"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheWindowsMessageAndItsSendWhenSavingAnOutsideEditOfItFails(stoppedAgain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    await host.engine.stopAgentsAsync();
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (_request, signal) => {
      if (host.adapter.requests.length === 1 && !signal.aborted)
        await Promise.race([finish.promise, new Promise(resolve => signal.addEventListener("abort", resolve))]);
    };
    const running = Listed.at((await AgentStopsTests.askAsync(host, chat, "Mine")).replies, 0);
    await host.adapter.requested(1);
    const waited = await AgentStopsTests.waitAsync(host, chat, "Later");
    const replaced = await host.askAsync(new MessageSendParams(chat.id, "Replaced", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const changes: Promise<void>[] = [];

    {
      using failed = new FailedCommit("UPDATE waitingMessages", () => {
        if (stoppedAgain)
          changes.push(host.engine.resumeAgentsAsync(), host.engine.stopAgentsAsync());
      });
      try {
        const refused = await Assert.throwsAsync(() => host.engine.editWaitingAsync(new WaitingMessageEditParams(waited, replaced), true), Error);
        Assert.areEqual(FailedCommit.MESSAGE, refused.message);
      }
      finally {
        finish.resolve();
      }
      Assert.isTrue(failed.isHit, "The edit saved no waiting message, so its commit never failed.");
    }
    await Promise.all(changes);
    await AgentStopsTests.waitAsync(host, chat, "Other", true);
    await host.until("my ended reply", async () => await AgentStopsTests.statusesAsync(host, [running]) !== MessageStatus.Running);
    await host.adapter.requested(stoppedAgain ? 1 : 2);
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(stoppedAgain ? "1,Later|Other" : "2,Other", stopped);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Later"));
  }

  @TestMethod
  public async steersNoMessageThatWaitedBeforeTheStopIntoAReplyThePersonStartsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    await AgentStopsTests.waitAsync(host, chat, "Waited");
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    await AgentStopsTests.askAsync(host, chat, "Mine");
    await host.adapter.requested(2);
    host.adapter.holdUntilAbort = false;
    await AgentStopsTests.waitAsync(host, chat, "Mine too");
    const waiting = await AgentStopsTests.waitingAsync(host, chat);

    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const left = await AgentStopsTests.waitingAsync(host, chat);
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    Assert.areEqual("Waited|Mine too", waiting);
    Assert.areEqual("Waited", left);
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes("Mine too"));
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("Waited"));
  }

  @TestMethod
  public async keepsTheWakeOfACommandThatEndsWhileAgentsAreStoppedUntilResume(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Thanks."]];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();

    await host.engine.stopAgentsAsync();
    Listed.at(host.commands.started, 0).end(0);
    await host.until("the ready wake", async () => await AgentStopsTests.wakesAsync(host) === "Ready");
    await host.engine.waitForIdle();
    const held = [host.adapter.requests.length, (await AgentStopsTests.chatAsync(host, chat)).length, await AgentStopsTests.noticesAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,2,Command Run the tests", held);
    Assert.areEqual(String.empty, await AgentStopsTests.noticesAsync(host, chat));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Delivered", await AgentStopsTests.wakesAsync(host));
    Assert.areEqual(4, (await AgentStopsTests.chatAsync(host, chat)).length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsEachKindWhenTwoProviderTasksEndWhileAgentsAreStopped(bothAgents: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await host.engine.stopAgentsAsync();
    const ids = ["first", "second"];
    const wake = new TurnWake(null, null, false, null, false, false, ids, false, bothAgents ? ids : ["second"],
      new Map([["second", "Search docs"], ["first", "Check links"]]));

    Assert.isNull(await listener.onWakeAsync(wake));
    const query = new SqlQuery("SELECT json_extract(json, '$.watchedIds[0]') AS id, json_extract(json, '$.kind') AS kind, "
      + "json_extract(json, '$.view.kind') AS shown, json_extract(json, '$.view.name') AS name FROM chatWakes ORDER BY id");
    const rows = await host.context.database.connection.queryAsync(query);
    const kept = rows.map(t => [t.readString("id"), t.readString("kind"), t.readString("shown")].join());
    Assert.areEqual(bothAgents ? "first,SubAgent,subAgent" : "first,Command,command", kept[0]);
    Assert.areEqual("second,SubAgent,subAgent", kept[1]);
    Assert.areEqual("Check links,Search docs", rows.map(t => t.readString("name")).join());
    await host.engine.resumeAgentsAsync();
    await host.until("both delivered wakes", async () => await AgentStopsTests.wakesAsync(host) === "Delivered,Delivered");
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async keepsTheEndsOfAProvidersOwnTasksUntilResumeExceptThoseOfASubAgentItStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stopped: string[] = [];
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length === 1)
        await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("agent-1", "Explore", () => {
          stopped.push("agent-1");
          return Promise.resolve();
        }, "agent-1", false));
    };
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;

    await host.engine.stopAgentsAsync();
    const woken = [await listener?.onWakeAsync(new TurnWake("agent-1", "Explore")),
      await listener?.onWakeAsync(new TurnWake(null, null, true)),
      await listener?.onWakeAsync(new TurnWake("task-1", "npm test\nnpm run lint")),
      await listener?.onWakeAsync(new TurnWake(null, null, false, null, false, false, ["agent-1", "task-2"])),
      await listener?.onWakeAsync(new TurnWake(null, null, false, null, false, false, ["task-3", "task-4"])),
      await listener?.onWakeAsync(new TurnWake(null, null, false, null, false, false, ["agent-1"]))];
    const notices = await AgentStopsTests.noticesAsync(host, chat);
    const published = host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged).at(-1);
    const held = host.adapter.requests.length;
    const kept = await AgentStopsTests.keptTaskIdsAsync(host);
    await host.engine.resumeAgentsAsync();
    await host.until("the delivered wakes", async () => await AgentStopsTests.wakesAsync(host) === "Delivered,Delivered,Delivered,Delivered");
    await host.engine.waitForIdle();
    const prompts = host.adapter.requests.slice(1).map(t => t.prompt).join("\n");

    Assert.areEqual("agent-1", stopped.join());
    Assert.isTrue(woken.every(t => t === null));
    Assert.areEqual("Command npm test|Command Background work|Command Background work|Command Background work", notices);
    Assert.areEqual(4, WaitingMessagesPayload.fromJson(published?.payload).notices.length);
    Assert.areEqual(1, held);
    Assert.areEqual("task-1,task-2,task-3,task-4", kept);
    Assert.isTrue(prompts.includes('Your background command "npm test" (task-1) ended while agents were stopped.'), prompts);
    for (const id of ["task-2", "task-3", "task-4"])
      Assert.isTrue(prompts.includes(`"Background work" (${id}) ended while agents were stopped.`), prompts);
    Assert.isFalse(prompts.includes("agent-1"), prompts);
    Assert.areEqual(String.empty, await AgentStopsTests.noticesAsync(host, chat));
  }

  @TestMethod
  public async namesWhatEachReadyNoticeIsAboutOnlyWhileAgentsAreStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await AgentStopsTests.addReadyAsync(host, chat, "wake-1", "Reply", other.id, null);
    await AgentStopsTests.addReadyAsync(host, chat, "wake-2", "Reply", "gone", null);
    await AgentStopsTests.addReadyAsync(host, chat, "wake-3", "SubAgent", chat.id, "Explore");
    await AgentStopsTests.addReadyAsync(host, chat, "wake-4", "Command", chat.id, null);
    await AgentStopsTests.addReadyAsync(host, chat, "wake-5", "Unreached", chat.id, "Alice");
    const before = await AgentStopsTests.noticesAsync(host, chat);

    await host.engine.stopAgentsAsync();

    Assert.areEqual(String.empty, before);
    Assert.areEqual(`Chat ${other.title}|Chat -|SubAgent Explore|Command -|Unreached Alice`, await AgentStopsTests.noticesAsync(host, chat));
    Assert.areEqual(String.empty, await AgentStopsTests.noticesAsync(host, other));
  }

  @TestMethod
  public async storesWhatOthersSendAndHoldsItsReplyUntilResumeUnlessThePersonStopsItFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const requested = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    await host.engine.stopAgentsAsync();

    const held = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(first.id, "From the command line", null, null),
      requested, providerId), undefined, true);
    const dropped = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(second.id, "From the command line too", null, null),
      requested, providerId), undefined, true);
    await host.engine.cancelChatAsync(new ChatIdParams(second.id));
    const before = await AgentStopsTests.statusesAsync(host, [...held.replies, ...dropped.replies]);
    const asked = host.adapter.requests.length;
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Pending,Cancelled", before);
    Assert.areEqual(0, asked);
    Assert.areEqual("Completed,Cancelled", await AgentStopsTests.statusesAsync(host, [...held.replies, ...dropped.replies]));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(MessageDelivery.Queue)
  @TestData(MessageDelivery.Steer)
  public async startsThePersonsMessageAtOnceInAChatWhoseReplyFromOutsideWaitsForResume(delivery: MessageDelivery): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    const requested = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    await host.engine.stopAgentsAsync();
    const held = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "From the command line", null, null),
      requested, providerId), undefined, true);

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, "Mine", null, null),
      requested, providerId), delivery));
    await host.adapter.requested(1);
    await host.until("my reply", async () => (await AgentStopsTests.chatAsync(host, chat)).some(t => t.status === MessageStatus.Completed));
    const before = [await AgentStopsTests.statusesAsync(host, held.replies), await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("Pending,", before);
    Assert.isTrue(Listed.at(host.adapter.requests, 0).prompt.includes("Mine"));
    Assert.areEqual(MessageStatus.Completed, await AgentStopsTests.statusesAsync(host, held.replies));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async answersAMessageThePersonSendsWhileAgentsAreStoppedWithItsHandOffAndItsOwnLaterTurn(isSubAgent: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.holdUntilAbort = true;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    await AgentStopsTests.waitAsync(host, chat, "Waited");
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    host.adapter.turnTexts = [["Working"], ["@Bob please check it."], ["Checked."]];

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const reason = isSubAgent ? TurnWake.subAgent("task-1", "Check tests") : new TurnWake("task-1", "npm test");
    const woken = [await listener?.onWakeAsync(new TurnWake(null, null, true)), await listener?.onWakeAsync(reason)];
    await host.engine.waitForIdle();
    const held = [host.adapter.requests.length, await AgentStopsTests.noticesAsync(host, chat)].join();
    const statuses = (await AgentStopsTests.chatAsync(host, chat)).slice(2).map(t => t.status).join();
    host.adapter.turnTexts = [];
    await host.engine.resumeAgentsAsync();
    await host.until("the delivered wake", async () => await AgentStopsTests.wakesAsync(host) === "Delivered");
    await host.engine.waitForIdle();
    const prompts = host.adapter.requests.slice(3).map(t => t.prompt).join("\n");

    Assert.areEqual("[null,null]", JSON.stringify(woken));
    Assert.areEqual("Completed,Completed,Completed", statuses);
    Assert.areEqual(isSubAgent ? "3,SubAgent Check tests" : "3,Command npm test", held);
    Assert.isTrue(prompts.includes(`"${reason.command}" (task-1) ended while agents were stopped.`), prompts);
    Assert.isTrue(prompts.includes("Waited"), prompts);
    Assert.areEqual("Delivered", await AgentStopsTests.wakesAsync(host));
  }

  @TestMethod
  public async keepsTheEndOfACommandWhoseTurnWasBeingStoredWhenThePersonStoppedAgents(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const stops: Promise<void>[] = [];
    const woken: unknown[] = [];

    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text.startsWith("INSERT INTO messages") && stops.length === 0)
          stops.push(host.engine.stopAgentsAsync());
        return t;
      });
      woken.push(await listener?.onWakeAsync(new TurnWake("task-1", "npm test")));
    }
    await Promise.all(stops);
    await host.engine.waitForIdle();
    const held = [host.adapter.requests.length, await AgentStopsTests.noticesAsync(host, chat)].join();
    const statuses = (await AgentStopsTests.chatAsync(host, chat)).map(t => t.status).join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("[null]", JSON.stringify(woken));
    Assert.areEqual(1, stops.length);
    Assert.areEqual("1,Command npm test", held);
    Assert.isFalse(statuses.includes("Pending") || statuses.includes("Running"), statuses);
    const prompt = Listed.at(host.adapter.requests, 1).prompt;
    Assert.isTrue(prompt.includes('"npm test" (task-1) ended while agents were stopped.'), prompt);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheEndsOfTasksWhoseTurnTheStopDeclinedWhenResumeArrivesWhileThatTurnIsSaved(batched: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const changes: Promise<void>[] = [];
    const woken: unknown[] = [];
    const wake = batched ? new TurnWake(null, null, false, null, false, false, ["task-1", "task-2"]) : new TurnWake("task-1", "npm test");
    const ids = batched ? ["task-1", "task-2"] : ["task-1"];

    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text.startsWith("INSERT INTO messages") && changes.length === 0)
          changes.push(host.engine.stopAgentsAsync());
        else if (t.text.startsWith("UPDATE messages") && changes.length === 1)
          changes.push(host.engine.resumeAgentsAsync());
        return t;
      });
      woken.push(await listener?.onWakeAsync(wake));
    }
    await Promise.all(changes);
    await host.until("the delivered wakes", async () => await AgentStopsTests.wakesAsync(host) === ids.map(() => "Delivered").join());
    await host.engine.waitForIdle();
    const prompts = host.adapter.requests.slice(1).map(t => t.prompt).join("\n");

    Assert.areEqual("[null]", JSON.stringify(woken));
    Assert.areEqual(2, changes.length);
    for (const id of ids)
      Assert.areEqual(1, prompts.split(`(${id}) ended while agents were stopped.`).length - 1, prompts);
  }

  @TestMethod
  public async keepsAnAnswerGivenBeforeTheStopUntilResumeAndSendsOneGivenAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const approvals: string[] = [];
    for (const [index, chat] of [second, first].entries()) {
      await host.engine.waitForIdle();
      host.adapter.holdUntilAbort = chat === first;
      host.adapter.questionPosts = [new QuestionAsk(`msg-${index}`, "request_user_input_async",
        [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Desktop", ""), new QuestionOption("Web", "")], false, true, false)])];
      await AgentStopsTests.askAsync(host, chat, "Ask me");
      await host.until("the question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
      approvals.push(Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0).id);
    }
    host.adapter.questionPosts = [];
    const answer = [new QuestionAnswer("0", ["Web"], null)];
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(approvals, 1), Resources.answerOptionId, answer));
    host.adapter.holdUntilAbort = false;

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const held = host.adapter.requests.length;
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(approvals, 0), Resources.answerOptionId, answer));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const answered = [(await AgentStopsTests.chatAsync(host, first)).length, (await AgentStopsTests.chatAsync(host, second)).length].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    Assert.areEqual(2, held);
    Assert.areEqual("2,4", answered);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual(4, (await AgentStopsTests.chatAsync(host, first)).length);
  }

  @TestMethod
  @TestData(false, true, "Pending")
  @TestData(true, false, "Completed")
  @TestData(true, true, "Pending")
  public async startsTheReplyToAMessageThatWaitedInLineDuringAStopOnlyWhenNoStopCameAfterIt(stopsBefore: boolean, stopsAfter: boolean,
    expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.engine.waitForIdle();
    if (stopsBefore)
      await host.engine.stopAgentsAsync();

    using turn = new HeldTurn();
    const sending = AgentStopsTests.askAsync(host, chat, "Go on");
    await BoundedWait.endAsync(turn.reached.promise);
    if (stopsAfter)
      await BoundedWait.endAsync(host.engine.stopAgentsAsync());
    turn.release();
    const sent = await BoundedWait.endAsync(sending);
    await AgentStopsTests.answerInAnotherChatAsync(host);
    const stopped = await AgentStopsTests.statusesAsync(host, sent.replies);
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(expected, stopped);
    Assert.areEqual("Completed", await AgentStopsTests.statusesAsync(host, sent.replies));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async holdsTheReplyToAnAnswerGivenBeforeTheStopThatWaitedInLineUntilResume(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Desktop", ""), new QuestionOption("Web", "")], false, true, false)])];
    await AgentStopsTests.askAsync(host, chat, "Ask me");
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    const question = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);

    using turn = new HeldTurn();
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await BoundedWait.endAsync(turn.reached.promise);
    await BoundedWait.endAsync(host.engine.stopAgentsAsync());
    turn.release();
    await host.until("the stored answer", async () => (await AgentStopsTests.chatAsync(host, chat)).length === 4);
    await AgentStopsTests.answerInAnotherChatAsync(host);
    const stopped = [host.adapter.requests.length, Listed.at(await AgentStopsTests.chatAsync(host, chat), 3).status].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("2,Pending", stopped);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(false, true, "1,Go on")
  @TestData(true, false, "2,")
  @TestData(true, true, "1,Go on")
  public async sendsAMessageQueuedInABusyChatDuringAStopOnlyWhenNoStopCameAfterIt(stopsBefore: boolean, stopsAfter: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ending = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => ending.promise;
    await AgentStopsTests.askAsync(host, chat, "Start");
    await host.adapter.requested(1);
    const params = await host.askAsync(new MessageSendParams(chat.id, "Go on", null, null), new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id);
    const stops = stopsBefore ? [host.engine.stopAgentsAsync()] : [];

    using turn = new HeldTurn();
    const sending = host.engine.sendOrQueueAsync(params);
    await BoundedWait.endAsync(turn.reached.promise);
    if (stopsAfter)
      stops.push(host.engine.stopAgentsAsync());
    turn.release();
    const outcome = await BoundedWait.endAsync(sending);
    host.adapter.holdTurn = null;
    ending.resolve();
    await BoundedWait.endAsync(Promise.all(stops));
    if (!stopsAfter)
      await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const stopped = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.isNotNull(outcome.waiting);
    Assert.areEqual(expected, stopped);
    Assert.areEqual("2,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
  }

  @TestMethod
  @TestData(false, false, "")
  @TestData(true, false, "A stopped reply couldn't be ended cleanly: ServiceException")
  @TestData(false, true, "A stopped reply couldn't be ended cleanly: RangeError")
  public async stopsASubAgentLeftByAReplyThatIsStoppedWhileItsFinishedTurnIsSaved(refuses: boolean, failsRead: boolean, logged: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stopped: string[] = [];
    host.adapter.holdTurn = async () => {
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("agent-1", "Explore", () => {
        stopped.push("agent-1");
        return refuses ? Promise.reject(new RangeError("The agent is busy.")) : Promise.resolve();
      }, "agent-1", false));
    };
    const update = host.messages.updateAsync.bind(host.messages);
    const stops: Promise<void>[] = [];
    host.messages.updateAsync = async (message, transaction) => {
      if (message.status === MessageStatus.Completed && stops.length === 0)
        stops.push(host.engine.stopAgentsAsync());
      await update(message, transaction);
    };
    const listPending = host.approvals.listPendingAsync.bind(host.approvals);
    const failures: string[] = [];
    host.approvals.listPendingAsync = async (messageId, transaction) => {
      if (failsRead && stops.length > 0 && failures.length === 0) {
        failures.push(messageId);
        throw new RangeError("The disk is full.");
      }
      return listPending(messageId, transaction);
    };

    await AgentStopsTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    await Promise.all(stops);

    Assert.areEqual(1, stops.length);
    Assert.areEqual(failsRead ? 1 : 0, failures.length);
    Assert.areEqual("agent-1", stopped.join());
    Assert.areEqual(logged, host.log.lines.filter(t => t.startsWith("A stopped reply")).join("\n"));
  }

  @TestMethod
  public async stopsASubAgentThatOutlivesItsReplyAndWakesNoOneForIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const started: string[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      else if (started.length === 0)
        started.push((await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Slow", "Slow."))).status);
    };
    await AgentStopsTests.askAsync(host, chat, "Check");
    await host.adapter.requested(2);
    await host.until("the waiting wake", async () => await AgentStopsTests.wakesAsync(host) === "Waiting");
    await host.engine.waitForIdle();

    await host.engine.stopAgentsAsync();
    await host.until("the settled wake", async () => await AgentStopsTests.wakesAsync(host) !== "Waiting");
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Undeliverable", await AgentStopsTests.wakesAsync(host));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async stopsAgainAfterAResumeAndEndsWhatItHoldsWhenTeamRunShutsDown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.stopAgentsAsync();
    await host.engine.resumeAgentsAsync();
    const running = await AgentStopsTests.askAsync(host, chat, "Go");
    await host.adapter.requested(1);
    await host.engine.stopAgentsAsync();
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const held = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Later", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id), undefined, true);

    await host.engine.shutdown();

    Assert.areEqual("Cancelled", await AgentStopsTests.statusesAsync(host, running.replies));
    Assert.areNotEqual("Pending", await AgentStopsTests.statusesAsync(host, held.replies));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async logsAReplyItCannotStopAndStopsTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const queued = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    const other = await AgentStopsTests.askAsync(host, second, "Go");
    await host.adapter.requested(2);
    const update = host.messages.updateAsync.bind(host.messages);
    const refused: string[] = [];
    host.messages.updateAsync = async (message, transaction) => {
      if (message.id === Listed.at(queued.replies, 1).id && refused.length === 0) {
        refused.push(message.id);
        throw new RangeError("The disk is full.");
      }
      await update(message, transaction);
    };

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Cancelled,Cancelled,Cancelled", await AgentStopsTests.statusesAsync(host, [...queued.replies, ...other.replies]));
    Assert.isTrue(host.log.lines.some(t => t.startsWith("A stopped reply couldn't be ended cleanly: ")), host.log.lines.join("\n"));
  }

  private static async stopAndResumeAsync(host: CoreHost): Promise<void> {
    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string): Promise<MessageSendResult> {
    return host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async answerInAnotherChatAsync(host: CoreHost): Promise<void> {
    const { replies } = await AgentStopsTests.askAsync(host, await host.createChatAsync(), "Answer now");
    await host.until("the answer in another chat", async () => await AgentStopsTests.statusesAsync(host, replies) === "Completed");
  }

  private static async waitAsync(host: CoreHost, chat: Chat, text: string, fromOutside: boolean = false): Promise<string> {
    const message = await host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    return (await host.engine.addWaitingAsync(new WaitingMessageAddParams(message, MessageDelivery.Queue), fromOutside)).id;
  }

  private static async waitingAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.message.text).join("|");
  }

  private static async noticesAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).notices.map(t => `${t.kind} ${t.name ?? "-"}`).join("|");
  }

  private static async addReadyAsync(host: CoreHost, chat: Chat, id: string, kind: string, watchedChatId: string, name: string | null): Promise<void> {
    const now = new Date().toISOString();
    const wake = { id, kind, chatId: chat.id, sourceMessageId: "source", watchedChatId, watchedIds: ["watched"], state: "Ready", text: "Ended.", hop: 0,
      createdAt: now, ...Object.isNull(name) ? {} : { view: { name } } };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, ?)",
      [id, chat.id, "Ready", JSON.stringify(wake), now]));
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async statusesAsync(host: CoreHost, replies: readonly Message[]): Promise<string> {
    return (await Promise.all(replies.map(t => host.messages.findAsync(t.id)))).map(t => t?.status ?? String.empty).join();
  }

  private static async keptTaskIdsAsync(host: CoreHost): Promise<string> {
    const query = new SqlQuery("SELECT watched.value AS id FROM chatWakes, json_each(chatWakes.json, '$.watchedIds') AS watched ORDER BY id");
    return (await host.context.database.connection.queryAsync(query)).map(t => t.readString("id")).join();
  }

  private static async wakesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join();
  }

  private static chatAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }
}
