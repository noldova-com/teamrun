/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, QuestionAsk, Resources, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import {
  ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, type Chat, ChatIdParams, CommandStartParams, Harness,
  type Message, MessageDelivery, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus, ObservedSettings, QuestionAnswer, QuestionOption,
  RequestedSettings, SenderEnvironment, SubAgentStartParams, type Teammate, TeammateCreateParams, WaitingMessageAddParams, WaitingMessageIdParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class AgentStopsTests {
  @TestMethod
  public async endsTheRunningReplyTheOneThatWaitsForItsTurnAndTheOneThatAsksInEveryChatAndResumeStartsNoneAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const queued = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    const listener = host.adapter.lastListener;
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "Bash", "npm test", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    const asking = Listed.at((await AgentStopsTests.askAsync(host, second, "Run the tests")).replies, 0);
    await host.until("the approval", async () => (await host.approvals.listPendingAsync(asking.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const stopped = await AgentStopsTests.statusesAsync(host, [...queued.replies, asking]);
    const woken = await listener?.onWakeAsync(new TurnWake("task-1", "npm test"));
    host.adapter.holdUntilAbort = false;
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Cancelled,Cancelled,Cancelled", stopped);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(asking.id)).length);
    Assert.isNull(woken);
    Assert.areEqual("Cancelled,Cancelled,Cancelled", await AgentStopsTests.statusesAsync(host, [...queued.replies, asking]));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("", host.log.lines.filter(t => t.startsWith("Stop agents")).join("\n"));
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
    await host.engine.waitForIdle();
    const sent = [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join();
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("1,First in the queue|Second in the queue", held);
    Assert.areEqual("2,First in the queue", sent);
    Assert.areEqual("3,", [host.adapter.requests.length, await AgentStopsTests.waitingAsync(host, chat)].join());
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Second in the queue"));
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes("First in the queue"));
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
    await host.engine.waitForIdle();
    const left = await AgentStopsTests.waitingAsync(host, chat);
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Waited|Mine too", waiting);
    Assert.areEqual("Waited", left);
    Assert.areEqual("Start,Mine,Mine too,Waited", ["Start", "Mine", "Mine too", "Waited"]
      .filter((text, index) => host.adapter.requests[index]?.prompt.includes(text) ?? false).join());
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
    const held = [host.adapter.requests.length, (await AgentStopsTests.chatAsync(host, chat)).length].join();
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("1,2", held);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Delivered", await AgentStopsTests.wakesAsync(host));
    Assert.areEqual(4, (await AgentStopsTests.chatAsync(host, chat)).length);
  }

  @TestMethod
  public async storesWhatOthersSendAndHoldsItsReplyUntilResumeUnlessThePersonStopsItFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const requested = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    await host.engine.stopAgentsAsync();

    const held = await host.engine.sendAsync(new MessageSendParams(first.id, "From the command line", requested, providerId), undefined, true);
    const dropped = await host.engine.sendAsync(new MessageSendParams(second.id, "From the command line too", requested, providerId), undefined, true);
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
  public async answersAMessageThePersonSendsWhileAgentsAreStoppedWithItsHandOffAndItsOwnLaterTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice] = await AgentStopsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob please check it."], ["Checked."]];
    await host.engine.stopAgentsAsync();

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const compaction = await listener?.onWakeAsync(new TurnWake(null, null, true));
    const wake = await listener?.onWakeAsync(new TurnWake("task-1", "npm test"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isNull(compaction);
    Assert.areEqual("Completed,Completed,Completed,Completed", (await AgentStopsTests.chatAsync(host, chat)).map(t => t.status).join());
  }

  @TestMethod
  public async keepsAnAnswerGivenBeforeTheStopUntilResumeAndSendsOneGivenAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    host.adapter.holdUntilAbort = true;
    const approvals: string[] = [];
    for (const [index, chat] of [first, second].entries()) {
      host.adapter.questionPosts = [new QuestionAsk(`msg-${index}`, "request_user_input_async",
        [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Desktop", ""), new QuestionOption("Web", "")], false, true, false)])];
      await AgentStopsTests.askAsync(host, chat, "Ask me");
      await host.until("the question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
      approvals.push(Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0).id);
    }
    host.adapter.questionPosts = [];
    const answer = [new QuestionAnswer("0", ["Web"], null)];
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(approvals, 0), Resources.answerOptionId, answer));
    host.adapter.holdUntilAbort = false;

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();
    const held = host.adapter.requests.length;
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(approvals, 1), Resources.answerOptionId, answer));
    await host.engine.waitForIdle();
    const answered = [(await AgentStopsTests.chatAsync(host, first)).length, (await AgentStopsTests.chatAsync(host, second)).length].join();
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(2, held);
    Assert.areEqual("2,4", answered);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual(4, (await AgentStopsTests.chatAsync(host, first)).length);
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
    const held = await host.engine.sendAsync(new MessageSendParams(chat.id, "Later", new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id), undefined, true);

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
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [Listed.at(queued.replies, 1).id]));

    await host.engine.stopAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Cancelled,Cancelled", await AgentStopsTests.statusesAsync(host, [Listed.at(queued.replies, 0), ...other.replies]));
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Stop agents couldn't end one of the replies cleanly: ")), host.log.lines.join("\n"));
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string): Promise<MessageSendResult> {
    return host.engine.sendAsync(new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async waitAsync(host: CoreHost, chat: Chat, text: string): Promise<string> {
    const message = new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    return (await host.engine.addWaitingAsync(new WaitingMessageAddParams(message, MessageDelivery.Queue))).id;
  }

  private static async waitingAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).waiting.map(t => t.message.text).join("|");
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

  private static async wakesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join();
  }

  private static chatAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }
}
