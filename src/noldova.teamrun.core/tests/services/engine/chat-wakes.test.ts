/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  AnswerLimit,
  ChatEngine,
  type ITurnListener,
  Resources,
  TurnDetail,
  TurnOutcome,
  type TurnRequest,
  TurnResult,
  TurnStart,
  TurnWake,
  UsageLimit,
  type WakeTurn
} from "@noldova/teamrun.core";
import {
  type Chat,
  ChatIdParams,
  ChatMemberParams,
  ChatPlace,
  ChatPlaceParams,
  ChatRewindParams,
  CommandStartParams,
  DetailKind,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageDelivery,
  MessageDetail,
  MessageIdParams,
  MessageListParams,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  MethodName,
  ObservedSettings,
  OrganizationChat,
  OrganizationCreateParams,
  OrganizationParent,
  OrganizationReportParams,
  Provenance,
  ProviderEnabledParams,
  Request,
  RequestedSettings,
  SenderEnvironment,
  SubAgent,
  SubAgentStartParams,
  SubAgentStatus,
  SubAgentWaitParams,
  type Teammate,
  TeammateCreateParams,
  TeammateFallback,
  TeammateIdParams,
  TeammatePlaceParams,
  TeammateUpdateParams,
  WaitingMessageAddParams,
  WrittenTime
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingDelivery } from "../../fixtures/failing-delivery.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ChatWakesTests {
  @TestMethod
  public async wakesTheSenderWithANewTurnQuotingItsRepliesAndNamingTheHandOffsOnceTheTargetChatsWorkEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = [["Asked."], ["Working.", "The login fix is in.\n@Carol please check it."], ["Checked."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob what changed?", [bob])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);

    const bobReply = Listed.at(result.replies, 0);
    const carolReply = (await ChatWakesTests.chatAsync(host, second.id)).find(t => t.teammateId === carol.id);
    Assert.isDefined(carolReply);
    const chat = await ChatWakesTests.chatAsync(host, first.id);
    const [asked, wake, woken] = [Listed.at(chat, 1), Listed.at(chat, 2), Listed.at(chat, 3)];
    const text = [`The work you sent to chat "Fixes" (${second.id}) has ended.`,
      `@Bob replied (message ${bobReply.id}):\nThe login fix is in.\n@Carol please check it.`,
      `Also ended there, from hand-offs: @Carol (message ${carolReply.id}).`, "Read a message whole with `teamrun_list_messages`."].join("\n\n");
    Assert.isNotNull(result.wakeId);
    const replies = [{ name: "Bob", status: MessageStatus.Completed, text: "The login fix is in.\n@Carol please check it." }];
    Assert.areEqual(JSON.stringify([MessageAuthor.User, second.id, bob.id, "Bob", text,
      { source: "chatWake", wakeId: result.wakeId, wakeSourceMessageId: asked.id, wakeChatId: second.id, wakeReplies: replies, ...AnswerLimit.none.kept,
        wakeReplyId: woken.id }]),
      JSON.stringify([wake.author, wake.sender?.chatId, wake.sender?.teammateId, wake.sender?.name, wake.details[0]?.text, wake.details[0]?.payload]));
    Assert.areEqual(JSON.stringify([alice.id, wake.id, MessageStatus.Completed]), JSON.stringify([woken.teammateId, woken.inReplyTo, woken.status]));
    Assert.areEqual(JSON.stringify([DetailKind.Note, `Received a message from "Fixes".`, { source: "wakeReceived", wakeChatId: second.id, wakeReplies: replies }]),
      JSON.stringify([woken.details[0]?.kind, woken.details[0]?.text, woken.details[0]?.payload]));
    Assert.isTrue(wake.sequence > asked.sequence);
    const prompt = Listed.at(host.adapter.requests, 3).prompt;
    Assert.isTrue(prompt.includes(`From @Bob in chat "Fixes" (${second.id}): ${text}`), prompt);
    const returned = await host.messages.findAsync(bobReply.id);
    const updated = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .findLast(t => t.id === bobReply.id);
    const expected = [null, { replyTo: { chatId: first.id, teammateId: alice.id, name: "Alice" } }];
    for (const saved of [returned, updated])
      Assert.areEqual(JSON.stringify(expected), JSON.stringify(saved?.details.filter(t => t.kind === DetailKind.Text).map(t => t.payload)));
    for (const ordinary of [asked, carolReply, woken])
      Assert.isNull(ordinary.details.find(t => t.kind === DetailKind.Text)?.payload);
    const created = host.listener.events.filter(t => t.name === EventName.MessageCreated).map(t => Message.fromJson(t.payload)).filter(t => t.isAwaited);
    Assert.areEqual(bobReply.id, created.map(t => t.id).join(","));
    Assert.areEqual("false,false,false,true", [asked, carolReply, woken, returned].map(t => String(t?.isAwaited)).join(","));
    Assert.areEqual("false,false,true,true", [asked, carolReply, woken, returned].map(t => String(t?.isChatStarted)).join(","));
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async marksTheRepliesThatAnotherChatsMessageStartedAlsoThroughTheCommandsTheyStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Started."], ["Started again."], ["Passed."]];
    const started: Promise<unknown>[] = [];
    host.adapter.afterDetails = async () => {
      const turn = host.adapter.requests.length;
      const request = Listed.at(host.adapter.requests, turn - 1);
      const token = SenderEnvironment.read(request.environment);
      Assert.isNotNull(token);
      if (turn === 1)
        started.push(host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob run the tests", [bob], false)));
      else if (turn < 4)
        started.push(host.engine.startCommandAsync(new CommandStartParams(token, "npm test", `Run ${turn}`)));
      await Promise.allSettled(started);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    for (const index of [0, 1]) {
      Listed.at(host.commands.started, index).end(0);
      await host.adapter.requested(index + 3);
      await host.engine.waitForIdle();
    }

    await Promise.all(started);
    Assert.areEqual("false", (await ChatWakesTests.repliesAsync(host, first.id)).map(t => String(t.isChatStarted)).join(","));
    Assert.areEqual("true,true,true", (await ChatWakesTests.repliesAsync(host, second.id)).map(t => String(t.isChatStarted)).join(","));
  }

  @TestMethod
  public async wakesASenderWhoseReplyOwesATurnForItsBackgroundAgentOnlyOnceThatTurnEndsAndQuotesThatTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started an agent."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const running = await ChatWakesTests.statesAsync(host);
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    await host.engine.waitForIdle();
    const owed = await ChatWakesTests.statesAsync(host);
    const wake = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-1", "Explore"));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The parser is fixed.", null, null));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const followUp = Listed.at(await ChatWakesTests.chatAsync(host, second.id), 2);
    const text = [`The work you sent to chat "Fixes" (${second.id}) has ended.`, `@Bob replied (message ${followUp.id}):\nThe parser is fixed.`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n");
    Assert.areEqual("Waiting,Waiting", `${running},${owed}`);
    Assert.areEqual(JSON.stringify([bob.id, MessageStatus.Completed]), JSON.stringify([followUp.teammateId, followUp.status]));
    Assert.areEqual(text, Listed.at(await ChatWakesTests.chatAsync(host, first.id), 2).details[0]?.text);
    Assert.isTrue(followUp.isAwaited);
    Assert.isTrue(followUp.isChatStarted);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesASenderWhoseReplysTwoBackgroundTasksBothEndBeforeEitherPromisedTurnStartsOnceAfterTheSecondTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started two agents."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-1"));
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-2"));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    for (const id of ["agent-1", "agent-2"]) {
      listener.onWakeOwed?.(id);
      await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, id));
    }
    await host.engine.waitForIdle();
    const one = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-1", "Explore"));
    await one.onDetailAsync(new TurnDetail(DetailKind.Text, "One agent is done.", null, null));
    one.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const between = `${host.adapter.requests.length},${await ChatWakesTests.statesAsync(host)}`;
    const two = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-2", "Explore"));
    await two.onDetailAsync(new TurnDetail(DetailKind.Text, "Both agents are done.", null, null));
    two.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const last = Listed.at(await ChatWakesTests.chatAsync(host, second.id), 3);
    const woken = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual("2,Waiting", between);
    Assert.areEqual(1, woken.length);
    Assert.isTrue(Listed.at(woken, 0).details[0]?.text.includes(`@Bob replied (message ${last.id}):\nBoth agents are done.`) ?? false, Listed.at(woken, 0).details[0]?.text);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async wakesASenderWithTheTurnItsReplysAgentOwedWhenThatTurnStartsAheadOfANewMessagesReplyInTheSameChatOrAfterIt(isAhead: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started an agent."], ["Status is fine."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    const woken: Promise<void>[] = [];
    let bobs: ITurnListener | null = null;
    const reportAsync = async (): Promise<void> => {
      const wake = await ChatWakesTests.wakeAsync(host.adapter.lastListener, new TurnWake("agent-1", "Explore", false, null, isAhead));
      woken.push(wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The parser is fixed.", null, "w-1"))
        .finally(() => wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null))));
    };
    host.adapter.steps = [() => isAhead && host.adapter.requests.length === 3 ? reportAsync() : Promise.resolve()];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob how is it going?", null, null, [], [bob.id]));
    if (!isAhead) {
      await host.adapter.requested(3);
      await host.engine.waitForIdle();
      await reportAsync();
    }
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    await Promise.all(woken);

    const followUp = Listed.at((await ChatWakesTests.chatAsync(host, second.id)).filter(t => ChatWakesTests.lastTextOf(t) === "The parser is fixed."), 0);
    const wakes = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(Listed.at(wakes, 0).details[0]?.text.includes(`@Bob replied (message ${followUp.id}):\nThe parser is fixed.`) ?? false,
      Listed.at(wakes, 0).details[0]?.text);
    Assert.isFalse(Listed.at(wakes, 0).details[0]?.text.includes("I started an agent.") ?? true, Listed.at(wakes, 0).details[0]?.text);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async followsTheOwedTurnForASendWhoseReplyLeftItsChatMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started an agent."]];
    const crossed: Promise<MessageSendResult>[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2 && !Object.isNull(host.adapter.lastListener)) {
        listeners.push(host.adapter.lastListener);
        await host.adapter.lastListener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const listener = Listed.at(listeners, 0);
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    await host.chats.removeFromAsync(first.id, 0);
    const wake = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-1", "Explore"));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The parser is fixed.", null, "w-1"));
    const followUp = Listed.at((await ChatWakesTests.chatAsync(host, second.id)).slice(-1), 0);
    const waits = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM chatWakes"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([true]), JSON.stringify(waits.map(t => t.readString("json").includes(followUp.id))));
    const ended = Listed.at((await ChatWakesTests.chatAsync(host, second.id)).slice(-1), 0);
    Assert.areEqual(JSON.stringify([followUp.id, MessageStatus.Completed, "The parser is fixed."]),
      JSON.stringify([ended.id, ended.status, ChatWakesTests.lastTextOf(ended)]));
  }

  @TestMethod
  public async wakesEachOfTwoTeammatesOfOneChatWithWhatItsOwnReplyLedTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = [["Asked."], ["I started an agent."], ["Asked too."], ["Status is fine."], ["Good."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.afterDetails = async () => {
      const step = host.adapter.requests.length;
      if (step === 1 || step === 3)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, step - 1), second.id, "@Carol check the parser", [carol])));
      else if (step === 2 && !Object.isNull(host.adapter.lastListener)) {
        listeners.push(host.adapter.lastListener);
        await host.adapter.lastListener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Carol", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const listener = Listed.at(listeners, 0);
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Bob ask Carol", null, null, [], [bob.id]));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();
    const wake = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-1", "Explore"));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The parser is fixed.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const wakes = messages.filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual("Bob:Status is fine.|Alice:The parser is fixed.", wakes.map(t => `${messages.find(u => u.inReplyTo === t.id)?.teammateName}:`
      + ["I started an agent.", "Status is fine.", "The parser is fixed."].filter(u => t.details[0]?.text.includes(u)).join()).join("|"));
    Assert.areEqual(6, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesATeammateThatSentTwiceWithTheReplyToItsSecondMessageAndThenWithWhatTheFirstOneLedTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const owing = await ChatWakesTests.owingAsync(host, false,
      [["Asked."], ["I started an agent."], ["Asked more."], ["Status is fine."], ["Good."], ["Thanks."]]);

    const between = await ChatWakesTests.statesAsync(host);
    await ChatWakesTests.answerAsync(owing.earlier, new TurnWake("agent-1", "Explore"), "The parser is fixed.");
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    Assert.areEqual("Delivered,Waiting", between.split(",").toSorted().join());
    Assert.areEqual("Alice:Status is fine.|Alice:The parser is fixed.", await ChatWakesTests.wokenAsync(host, owing.first.id));
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(6, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesTheSenderOfALaterReplyWithTheTurnOfItsOwnCommandAndLeavesTheEarlierSenderWaitingForItsAgentsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const owing = await ChatWakesTests.owingAsync(host, true,
      [["Asked."], ["I started an agent."], ["Asked too."], ["Status is fine."], ["Good."], ["Noted."], ["Thanks."]]);

    await ChatWakesTests.answerAsync(owing.later, new TurnWake("command-1", "npm test"), "The tests pass.");
    await host.adapter.requested(6);
    await host.engine.waitForIdle();
    const between = await ChatWakesTests.wokenAsync(host, owing.first.id);
    await ChatWakesTests.answerAsync(owing.earlier, new TurnWake("agent-1", "Explore"), "The parser is fixed.");
    await host.adapter.requested(7);
    await host.engine.waitForIdle();

    Assert.areEqual("Bob:Status is fine.|Bob:The tests pass.", between);
    Assert.areEqual("Bob:Status is fine.|Bob:The tests pass.|Alice:The parser is fixed.", await ChatWakesTests.wokenAsync(host, owing.first.id));
    Assert.areEqual(7, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true, "Bob:Status is fine.|Alice:Both are done.|Bob:Both are done.")
  @TestData(false, "Alice:Status is fine.|Alice:Both are done.")
  public async wakesEachSenderOnceWithTheOneTurnThatAnswersAnEarlierRepliesAgentAndALaterRepliesCommand(isAnother: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const owing = await ChatWakesTests.owingAsync(host, isAnother,
      [["Asked."], ["I started an agent."], ["Asked too."], ["Status is fine."], ["Good."], ["Thanks."], ["Thanks too."]]);

    await ChatWakesTests.answerAsync(owing.later, new TurnWake(null, null, false, null, false, false, ["agent-1", "command-1"]), "Both are done.");
    await host.adapter.requested(isAnother ? 7 : 6);
    await host.engine.waitForIdle();

    Assert.areEqual(expected, await ChatWakesTests.wokenAsync(host, owing.first.id));
    Assert.areEqual(isAnother ? 7 : 6, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesASenderOnceWithOneQuoteOfTheTurnThatAnswersTheAgentsOfBothRepliesItWaitsFor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const sent = await ChatWakesTests.askedAsync(host, new Map([["Bob", ["agent-1"]], ["Carol", ["agent-2"]]]),
      [["Asked."], ["I started an agent."], ["I started an agent."], ["Thanks."]]);

    await ChatWakesTests.answerAsync(Listed.at(sent.listeners, 1), new TurnWake(null, null, false, null, false, false, ["agent-1", "agent-2"]),
      "Both are done.");
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const woken = (await ChatWakesTests.chatAsync(host, sent.first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual("2", woken.map(t => t.details[0]?.text.split("Both are done.").length).join());
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesASenderOnceWithTheLastTurnAfterOneThatAnswersAnAgentOfItsReplyAndOneOfTheTurnThatReplyLedTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const sent = await ChatWakesTests.askedAsync(host, new Map([["Bob", ["agent-1", "agent-2"]]]), [["Asked."], ["I started two agents."], ["Thanks."]]);
    const listener = Listed.at(sent.listeners, 0);
    const turn = await ChatWakesTests.answerAsync(listener, new TurnWake("agent-1", "Explore"), "I started a third agent.");
    await host.engine.waitForIdle();
    turn.onWakeOwed("agent-3");

    const joint = await ChatWakesTests.wakeAsync(turn, new TurnWake(null, null, false, null, false, false, ["agent-2", "agent-3"]));
    await joint.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-4"));
    joint.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    joint.onWakeOwed("agent-4");
    await joint.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, "agent-4"));
    await ChatWakesTests.answerAsync(joint, new TurnWake("agent-4", "Explore"), "The parser is fixed.");
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("Alice:The parser is fixed.", await ChatWakesTests.wokenAsync(host, sent.first.id));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async keepsASenderWaitingForAnOwedTurnWhenTheProviderDropsTheTurnOfAnotherTaskThatOwedNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started two agents."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-1"));
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-2"));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    listener.onWakeOwed?.("agent-2");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, "agent-1"));
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, "agent-2"));
    await host.engine.waitForIdle();
    listener.onWakeDropped?.("agent-1");
    await host.engine.waitForIdle();
    const afterOther = `${host.adapter.requests.length},${await ChatWakesTests.statesAsync(host)}`;
    listener.onWakeDropped?.("agent-2");
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual("2,Waiting", afterOther);
    Assert.areEqual(1, (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t)).length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesASenderWithTheReplysOwnTextWhenItsProviderDropsTheTurnTheReplyOwed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started an agent."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    await host.engine.waitForIdle();
    const owed = await ChatWakesTests.statesAsync(host);
    listener.onWakeDropped?.("agent-1");
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const reply = Listed.at(await ChatWakesTests.chatAsync(host, second.id), 1);
    const woken = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual("Waiting", owed);
    Assert.areEqual(1, woken.length);
    Assert.isTrue(Listed.at(woken, 0).details[0]?.text.includes(`@Bob replied (message ${reply.id}):\nI started an agent.`) ?? false, Listed.at(woken, 0).details[0]?.text);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesASenderWhoseReplysTwoBackgroundAgentsEndApartOnceAfterTheTurnOfTheLastOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["I started two agents."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check the parser", [bob])));
      else if (host.adapter.requests.length === 2) {
        bobs = host.adapter.lastListener;
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-1"));
        await bobs?.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, "agent-2"));
      }
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Assert.isNotNull(bobs);
    const listener: ITurnListener = bobs;
    listener.onWakeOwed?.("agent-1");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, "agent-1"));
    await host.engine.waitForIdle();
    const one = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-1", "Explore"));
    await one.onDetailAsync(new TurnDetail(DetailKind.Text, "One agent is done.", null, null));
    one.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const between = `${host.adapter.requests.length},${await ChatWakesTests.statesAsync(host)}`;
    listener.onWakeOwed?.("agent-2");
    await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, "agent-2"));
    await host.engine.waitForIdle();
    const two = await ChatWakesTests.wakeAsync(listener, new TurnWake("agent-2", "Explore"));
    await two.onDetailAsync(new TurnDetail(DetailKind.Text, "Both agents are done.", null, null));
    two.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const last = Listed.at(await ChatWakesTests.chatAsync(host, second.id), 3);
    const woken = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual("2,Waiting", between);
    Assert.areEqual(1, woken.length);
    Assert.isTrue(Listed.at(woken, 0).details[0]?.text.includes(`@Bob replied (message ${last.id}):\nBoth agents are done.`) ?? false, Listed.at(woken, 0).details[0]?.text);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesASenderAtTheReplysEndWhenItsProviderSaysItOwesATurnBeforeThatTurnEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Done."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob check", [bob])));
      else if (host.adapter.requests.length === 2)
        host.adapter.lastListener?.onWakeOwed?.(null);
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async tellsATurnAnsweringAMessageSentWithAWakeThatTheSenderGetsItsReplyByItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const third = await host.createChatAsync(project);
    host.adapter.detailTexts = ["Done."];
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob what changed?", [bob])));
      crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), third.id, "@Carol what changed?", [carol], false)));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask them", null, null, [], [alice.id]));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    await Promise.all(crossed);

    const note = `${Resources.transcriptSeparator}${Resources.awaitedReplyNote}`;
    const fresh = ChatWakesTests.turnOf(host, "@Bob what changed?").freshPrompt;
    Assert.isTrue(Resources.awaitedReplyNote.includes("gets your reply by itself when your turn ends, so only reply here"));
    Assert.isTrue(ChatWakesTests.turnOf(host, "@Bob what changed?").prompt.endsWith(note));
    Assert.isNotNull(fresh);
    Assert.isTrue(fresh.endsWith(note));
    Assert.isFalse(ChatWakesTests.turnOf(host, "@Carol what changed?").prompt.includes(Resources.awaitedReplyNote));
    Assert.isFalse(ChatWakesTests.turnOf(host, "@Alice ask them").prompt.includes(Resources.awaitedReplyNote));
    const watched = Listed.at(await ChatWakesTests.chatAsync(host, second.id), 1);
    const ordinary = Listed.at(await ChatWakesTests.chatAsync(host, third.id), 1);
    Assert.areEqual(JSON.stringify([{ replyTo: { chatId: first.id, teammateId: alice.id, name: "Alice" } }, null]),
      JSON.stringify([watched.details[0]?.payload, ordinary.details[0]?.payload]));
  }

  @TestMethod
  public async wakesNoOneForASendThatStartsNoReplyOrDoesNotAsk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "Nobody is asked", [])));
      crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob what changed?", [bob], false)));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const results = await Promise.all(crossed);
    await host.engine.waitForIdle();

    Assert.areEqual("0 null,1 null", results.map(t => `${t.replies.length} ${t.wakeId}`).join(","));
    Assert.isFalse(Listed.at(await ChatWakesTests.repliesAsync(host, second.id), 0).isAwaited);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(2, (await ChatWakesTests.chatAsync(host, first.id)).length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async holdsAWakeUntilTheSendingChatIsIdleAndThenStartsItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Fixed."], ["Thanks."]];
    const seen: string[] = [];
    host.adapter.holdTurn = async request => {
      if (request !== host.adapter.requests[0])
        return;
      const sent = await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob fix it", [bob]));
      const reply = Listed.at(sent.replies, 0);
      await host.until("the completed reply and ready wake", async () => (await host.messages.findAsync(reply.id))?.status === MessageStatus.Completed
        && (await ChatWakesTests.statesAsync(host)) === "Ready");
      seen.push((await ChatWakesTests.chatAsync(host, first.id)).map(t => t.author).join(","));
      seen.push(JSON.stringify((await host.messages.findAsync(reply.id))?.details[0]?.payload));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [asked, wake, woken] = [Listed.at(messages, 1), Listed.at(messages, 2), Listed.at(messages, 3)];
    Assert.areEqual(`${MessageAuthor.User},${MessageAuthor.Provider},null`, seen.join());
    Assert.isNotNull(Listed.at(await ChatWakesTests.chatAsync(host, second.id), 1).details[0]?.payload);
    Assert.isNotNull(asked.endedAt);
    Assert.isTrue(wake.createdAt >= asked.endedAt);
    Assert.isTrue(wake.sequence > asked.sequence);
    Assert.areEqual(JSON.stringify([alice.id, wake.id]), JSON.stringify([woken.teammateId, woken.inReplyTo]));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async startsACommandsWakeThatMeetsAHeldProjectOnlyOnceTheHoldEndsAndLeavesNoReplyMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    await ChatWakesTests.askDefault(host, other.id);
    await ChatWakesTests.askDefault(host, chat.id);
    const activity = host.context.projectActivity;
    const previewing = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.checkpoints.previewGate = (): Promise<void> => {
      previewing.resolve();
      return release.promise;
    };
    const rewind = host.engine.rewindAsync(new ChatRewindParams(other.id, (await ChatWakesTests.chatAsync(host, other.id))[0]?.id ?? String.empty, true));
    await previewing.promise;
    const waiting = Promise.withResolvers<void>();
    const whenReleased = activity.whenReleasedAsync.bind(activity);
    activity.whenReleasedAsync = (): Promise<void> => {
      waiting.resolve();
      return whenReleased();
    };

    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const waking = listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    await Promise.race([waiting.promise, waking]);
    const held = (await ChatWakesTests.chatAsync(host, chat.id)).length;
    release.resolve();
    await rewind;
    const wake = await waking;
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, chat.id);
    Assert.areEqual(2, held);
    Assert.areEqual(JSON.stringify([3, MessageStatus.Completed]), JSON.stringify([messages.length, messages.at(-1)?.status]));
  }

  @TestMethod
  public async startsNoWakeWhoseSourceLeftTheChatWhileTheProjectWasHeld(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    await ChatWakesTests.askDefault(host, chat.id);
    const activity = host.context.projectActivity;
    const hold = activity.enter(project.rootPath);
    const waiting = Promise.withResolvers<void>();
    const whenReleased = activity.whenReleasedAsync.bind(activity);
    activity.whenReleasedAsync = (): Promise<void> => {
      waiting.resolve();
      return whenReleased();
    };

    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const waking = listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    await Promise.race([waiting.promise, waking]);
    await host.chats.removeFromAsync(chat.id, 0);
    activity.leave(hold);
    const wake = await waking;
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual(0, (await ChatWakesTests.chatAsync(host, chat.id)).length);
    activity.requireIdle(project.rootPath);
  }

  @TestMethod
  public async logsAReadyWakeWithoutTextRatherThanSkippingItSilently(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", null, 1);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`The wakes waiting on chat ${woken.id} weren't settled: ServiceException`]),
      JSON.stringify(host.log.lines.filter(t => t.startsWith("The wakes waiting on chat"))));
    Assert.areEqual("Ready", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async deliversAReadyWakeThatMeetsAHeldProjectOnlyOnceTheHoldEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", "Bob finished.", 1);
    const hold = host.context.projectActivity.enter(project.rootPath);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    const held = [(await ChatWakesTests.chatAsync(host, woken.id)).length, await ChatWakesTests.statesAsync(host), host.adapter.requests.length];
    host.context.projectActivity.leave(hold);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([2, "Ready", 1]), JSON.stringify(held));
    Assert.areEqual(MessageStatus.Completed, (await ChatWakesTests.chatAsync(host, woken.id)).at(-1)?.status);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async interruptsAWakesReplyAndStartsNoTurnWhenShutdownBeginsDuringTheWakesTransaction(command: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", "Bob finished.", 1);
    const requests = host.adapter.requests.length;
    const shutdowns: Promise<void>[] = [];
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (message.author === MessageAuthor.Provider && shutdowns.length === 0)
        shutdowns.push(host.engine.shutdown());
      return insert(message, transaction);
    };

    const wake = command ? await listener.onWakeAsync(new TurnWake("task-1", "npm test")) : null;
    if (!command)
      await host.engine.reconcileAsync();
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await Promise.all(shutdowns);

    const reply = (await ChatWakesTests.chatAsync(host, woken.id)).at(-1);
    Assert.areEqual(JSON.stringify([1, MessageAuthor.Provider, MessageStatus.Interrupted, requests]),
      JSON.stringify([shutdowns.length, reply?.author, reply?.status, host.adapter.requests.length]));
    Assert.isNull(wake);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async leavesTheProjectWhenAWakesReplyCannotBeStored(command: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", "Bob finished.", 1);
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER failInsert BEFORE INSERT ON messages BEGIN SELECT RAISE(ABORT, 'boom'); END"));

    if (command)
      await Assert.throwsAsync(() => listener.onWakeAsync(new TurnWake("task-1", "npm test")), Error);
    else
      await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    host.context.projectActivity.requireIdle(project.rootPath);
    Assert.areEqual(JSON.stringify([2, 1]), JSON.stringify([(await ChatWakesTests.chatAsync(host, woken.id)).length, host.adapter.requests.length]));
  }

  @TestMethod
  public async deliversTheRepliesOfAReadyWakeWhoseChatWasDeletedBeforeTheSendingChatWasIdle(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(await host.openProjectAsync("beta"));
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Fixed."], ["Thanks."]];
    host.adapter.holdTurn = async request => {
      if (request !== host.adapter.requests[0])
        return;
      const sent = await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob fix it", [bob]));
      const reply = Listed.at(sent.replies, 0);
      await host.until("the completed reply and ready wake", async () => (await host.messages.findAsync(reply.id))?.status === MessageStatus.Completed
        && (await ChatWakesTests.statesAsync(host)) === "Ready");
      await host.until("the idle target chat deleted", () => host.chats.deleteAsync(new ChatIdParams(second.id)).then(() => true, () => false));
      await host.engine.forgetAsync([second.id]);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [asked, wake, woken] = [Listed.at(messages, 1), Listed.at(messages, 2), Listed.at(messages, 3)];
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes"));
    const replies = [{ name: "Bob", status: MessageStatus.Completed, text: "Fixed." }];
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: row?.readString("id"), wakeSourceMessageId: asked.id,
      wakeChatId: second.id, wakeReplies: replies, ...AnswerLimit.none.kept, wakeReplyId: woken.id }), JSON.stringify(wake.details[0]?.payload));
    Assert.isTrue(wake.details[0]?.text.includes("Fixed.") ?? false);
    Assert.isTrue(wake.details[0]?.text.endsWith("`teamrun_list_messages`.\n\nThat chat has since been deleted, so its messages can't be read.") ?? false);
    Assert.areEqual(JSON.stringify(["Received a message from a deleted chat.", { source: "wakeReceived", wakeChatId: second.id, wakeReplies: replies }]),
      JSON.stringify([woken.details[0]?.text, woken.details[0]?.payload]));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async stopsAChainOfSendsAndWakesBetweenTwoChatsAtTheTurnLimitSinceAWakesTurnKeepsTheDepthOfTheTurnThatSent(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1, undefined, null, true, undefined, undefined, () => 4);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      const count = host.adapter.requests.length;
      if (count === 1 || count === 3)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, count - 1), second.id, "@Bob again", [bob])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(4);
    await host.until("the delivered and undeliverable wakes", async () => (await ChatWakesTests.statesAsync(host)) === "Delivered,Undeliverable");
    await host.engine.waitForIdle();

    const sends = await Promise.all(crossed);
    const stopped = Listed.at(await ChatWakesTests.chatAsync(host, first.id), -1);
    Assert.areEqual("1,1", sends.map(t => t.replies.length).join(","));
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual(5, (await ChatWakesTests.chatAsync(host, first.id)).length);
    Assert.areEqual(JSON.stringify([DetailKind.Note, Resources.formatChainTurnsStopped(4), { source: "handOff" }]),
      JSON.stringify([stopped.details[1]?.kind, stopped.details[1]?.text, stopped.details[1]?.payload]));
    Assert.areEqual(Listed.at(sends, 1).wakeId, ChatWakesTests.payloadString(stopped, "wakeId"));
  }

  @TestMethod
  public async keepsTheHopOfTheReplyAProvidersOwnWakeGoesOnFromSoItsSendStillStopsAtTheLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob start the server", [bob], false)));
      await Promise.allSettled(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await crossed[0];
    await host.engine.waitForIdle();

    const wake = await ChatWakesTests.wakeAsync(host.adapter.lastListener, new TurnWake("task-1", "npm run dev"));
    Assert.isNotNull(wake);
    const token = SenderEnvironment.read(wake.environment);
    const sent = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice the server is up", null, null, [], [alice.id], null, token));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(0, sent.replies.length);
    Assert.areEqual(Resources.formatChainStopped(1), (await host.messages.findAsync(sent.sent.id))?.details[1]?.text);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async leavesAnArchivedChatInTheArchiveWithNewsWhenACommandOrSubAgentItStartedEnds(isCommand: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const slow = Promise.withResolvers<void>();
    let hasStarted = false;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "Slow." ? slow.promise : undefined;
      if (hasStarted)
        return undefined;
      if (isCommand)
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
      else
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Slow", "Slow."));
      hasStarted = true;
      return undefined;
    };
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Check", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.until("the work", () => hasStarted, host.runs());
    await host.adapter.requested(isCommand ? 1 : 2);
    await host.engine.waitForIdle();
    await ChatWakesTests.archiveAsync(host, chat.id);

    slow.resolve();
    if (isCommand)
      Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(isCommand ? 2 : 3);
    await host.engine.waitForIdle();

    const away = await host.chats.findAsync(chat.id);
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, chat.id)).length);
    Assert.areEqual("true,true", [away?.isArchived, away?.archive?.hasNews].join());
    Assert.isNull(away?.returnedBy ?? null);
  }

  @TestMethod
  public async leavesAnArchivedChatInTheArchiveWithNewsWhenTheAnswerItWaitedForComesFromAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const slow = Promise.withResolvers<void>();
    let hasAsked = false;
    host.adapter.holdTurn = async request => {
      if (request.prompt.includes("what changed"))
        return slow.promise;
      if (hasAsked)
        return undefined;
      hasAsked = true;
      await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob what changed?", [bob]));
      return undefined;
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await ChatWakesTests.archiveAsync(host, first.id);

    slow.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const away = await host.chats.findAsync(first.id);
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, first.id)).length);
    Assert.areEqual("true,true", [away?.isArchived, away?.archive?.hasNews].join());
    Assert.isNull(away?.returnedBy ?? null);
  }

  @TestMethod
  public async wakesTheStarterOfASubAgentThatEndsAfterItsTurnAndNotForOneThatEndsDuringIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Quick done."], ["All 12 pass."], ["Thanks."]];
    const slow = Promise.withResolvers<void>();
    const ids: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "Slow." ? slow.promise : undefined;
      if (ids.length > 0)
        return undefined;
      const quick = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Quick", "Quick."))).toolUseId;
      Assert.isNotNull(quick);
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [quick], 50));
      const slowId = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Slow", "Slow."))).toolUseId;
      Assert.isNotNull(slowId);
      ids.push(slowId);
      return undefined;
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Check", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.until("the slow helper", () => ids.length === 1, host.runs());
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const before = [host.adapter.requests.length, (await ChatWakesTests.chatAsync(host, chat.id)).length, await ChatWakesTests.statesAsync(host)].join();
    slow.resolve();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, chat.id);
    const [reply, wake, woken] = [Listed.at(messages, 1), Listed.at(messages, 2), Listed.at(messages, 3)];
    const text = `Your sub-agent "Slow" (${ids[0]}) ended as completed:\nAll 12 pass.`;
    Assert.areEqual("3,2,Waiting", before);
    Assert.areEqual(Listed.at(sent.replies, 0).id, reply.id);
    Assert.areEqual(JSON.stringify([chat.id, null, "TeamRun", text, "chatWake"]), JSON.stringify([wake.sender?.chatId, wake.sender?.teammateId,
      wake.sender?.name, wake.details[0]?.text, ChatWakesTests.payloadString(wake, "source")]));
    Assert.areEqual(JSON.stringify([wake.id, reply.teammateId, MessageStatus.Completed]), JSON.stringify([woken.inReplyTo, woken.teammateId, woken.status]));
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes"));
    const view = { wakeTask: { kind: "subAgent", name: "Slow", ending: "ended as completed", text: "All 12 pass." } };
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: row?.readString("id"), wakeSourceMessageId: reply.id, ...view, ...AnswerLimit.none.kept,
      wakeReplyId: woken.id }),
      JSON.stringify(wake.details[0]?.payload));
    Assert.areEqual(JSON.stringify([DetailKind.Note, "Woken when a sub-agent or background command of this chat ended.", { source: "wakeReceived", ...view }]),
      JSON.stringify([woken.details[0]?.kind, woken.details[0]?.text, woken.details[0]?.payload]));
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes(`From TeamRun: ${text}`), Listed.at(host.adapter.requests, 3).prompt);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async wakesASenderWhoseSendJoinsTheTargetChatsRunningWorkOnceAllOfItHasEnded(aliceFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = aliceFirst ? [["Asked."], ["Fixing."], ["Checked."], ["Thanks."]] : [["Fixing."], ["Asked."], ["Checked."], ["Thanks."]];
    const busy = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();
    const crossed: MessageSendResult[] = [];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.startsWith("Bob's role") === true) {
        held.resolve();
        await busy.promise;
      }
      else if (request.instructions?.startsWith("Alice's role") === true && crossed.length === 0) {
        await held.promise;
        crossed.push(await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Carol check it", [carol])));
      }
    };
    const sends = [new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id]),
      new MessageSendParams(first.id, "@Alice ask Carol", null, null, [], [alice.id])];
    const sent: MessageSendResult[] = [];

    for (const params of aliceFirst ? sends.toReversed() : sends) {
      sent.push(await host.engine.sendAsync(params));
      await host.adapter.requested(sent.length);
    }
    const [fixing, asking] = [Listed.at(sent, aliceFirst ? 1 : 0), Listed.at(sent, aliceFirst ? 0 : 1)];
    const asked = Listed.at(asking.replies, 0);
    await host.until("the completed ask", async () => (await host.messages.findAsync(asked.id))?.status === MessageStatus.Completed, host.runs());
    const before = await ChatWakesTests.statesAsync(host);
    busy.resolve();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [wake, woken] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    const carolReply = Listed.at(Listed.at(crossed, 0).replies, 0);
    const text = [`The work you sent to chat "Fixes" (${second.id}) has ended.`, `@Carol replied (message ${carolReply.id}):\nChecked.`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n");
    Assert.areEqual("Waiting", before);
    Assert.isNotNull(Listed.at(crossed, 0).wakeId);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(fixing.replies, 0).id))?.status);
    Assert.areEqual(JSON.stringify([second.id, carol.id, text, alice.id, wake.id]),
      JSON.stringify([wake.sender?.chatId, wake.sender?.teammateId, wake.details[0]?.text, woken.teammateId, woken.inReplyTo]));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async quotesEachWatchedReplyThatStillExistsByHowItEndedCuttingALongOneAndNamingItsTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const notes = await host.createChatAsync(project, "Notes");
    host.adapter.turnTexts = [["Asked."], ["Partial."], ["Broke."], ["Stopped."], [], ["x".repeat(2001)], ["Again."], ["Thanks."]];
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(notes.id, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const cancelled = Listed.at(sent.replies, 0);
    await host.adapter.requested(2);
    await host.until("the partial answer before cancellation", async () =>
      (await host.messages.findAsync(cancelled.id))?.details.some(t => t.text === "Partial.") === true);
    await host.engine.cancelAsync(new MessageIdParams(cancelled.id));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    const ended: Message[] = [];
    for (const outcome of [TurnOutcome.Failed, TurnOutcome.Interrupted, TurnOutcome.Completed, TurnOutcome.Completed]) {
      host.adapter.outcome = outcome;
      host.adapter.error = outcome === TurnOutcome.Failed ? "Out of disk" : null;
      ended.push(await ChatWakesTests.askDefault(host, notes.id));
    }
    const [failed, interrupted, empty, long] = [Listed.at(ended, 0), Listed.at(ended, 1), Listed.at(ended, 2), Listed.at(ended, 3)];
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, notes.id, [cancelled.id, failed.id, interrupted.id, empty.id, long.id, "missing"],
      "Waiting", null, null);

    await ChatWakesTests.askDefault(host, notes.id);
    await host.adapter.requested(8);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, woken.id);
    const [wake, reply] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    const text = [`The work you sent to chat "Notes" (${notes.id}) has ended.`, `@Helper 2's reply (message ${cancelled.id}) was cancelled.`,
      `@Helper 2's reply (message ${failed.id}) failed: Out of disk.`, `@Helper 2's reply (message ${interrupted.id}) was interrupted.`,
      `@Helper 2 replied without text (message ${empty.id}).`, `@Helper 2 replied (message ${long.id}):\n${"x".repeat(2000)}…`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n");
    Assert.areEqual(JSON.stringify([notes.id, long.teammateId, "Helper 2", text]),
      JSON.stringify([wake.sender?.chatId, wake.sender?.teammateId, wake.sender?.name, wake.details[0]?.text]));
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([reply.inReplyTo, reply.status]));
    Assert.areEqual(8, host.adapter.requests.length);
    const saved = await ChatWakesTests.chatAsync(host, notes.id);
    for (const partial of [cancelled, failed, interrupted])
      Assert.isNull(saved.find(t => t.id === partial.id)?.details.find(t => t.kind === DetailKind.Text)?.payload);
    const answer = saved.find(t => t.id === long.id)?.details.find(t => t.kind === DetailKind.Text);
    Assert.areEqual("x".repeat(2001), answer?.text);
    Assert.areEqual(JSON.stringify({ replyTo: { chatId: woken.id, teammateId: asked.teammateId, name: "Helper" } }), JSON.stringify(answer?.payload));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async skipsAndLogsOnceAStoredWakeItCannotReadAndSettlesTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project, "Release plan"), await host.createChatAsync(project, "Notes")];
    host.adapter.turnTexts = [["Asked."], ["Done."]];
    const asked = await ChatWakesTests.askDefault(host, first.id);
    const done = await ChatWakesTests.askDefault(host, second.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, "m1", second.id, [], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", first.id, asked.id, second.id, [done.id], "Waiting", null, null);

    await ChatWakesTests.askDefault(host, second.id);
    await ChatWakesTests.askDefault(host, second.id);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [wake, woken] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The chat wake w1 couldn't be read, so it was skipped: ")).length, host.log.lines.join("\n"));
    Assert.isTrue(Listed.at(wake.details, 0).text.includes(`@Helper 2 replied (message ${done.id}):\nDone.`), wake.details[0]?.text ?? "");
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([woken.inReplyTo, woken.status]));
    Assert.areEqual("Waiting,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async logsAWaitingSendThatFailsAsASendsOrAWakesRepliesEndAndStillSettlesTheWakesWatchingThatChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project, "Release plan"), await host.createChatAsync(project, "Notes")];
    host.adapter.turnTexts = [["Asked."], ["Done."], ["Again."], ["Thanks."]];
    const asked = await ChatWakesTests.askDefault(host, first.id);
    const done = await ChatWakesTests.askDefault(host, second.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, asked.id, second.id, [done.id], "Waiting", null, null);
    const failure = new Error("The database is busy.");
    const failed: string[] = [];
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      const failing = chatId === second.id ? 3 : 4;
      if (Object.isUndefined(transaction) && host.engine.activeRunCount === 0 && host.adapter.requests.length === failing && !failed.includes(chatId)) {
        failed.push(chatId);
        throw failure;
      }
      return findOpenReplyAsync(chatId, transaction);
    };

    await ChatWakesTests.askDefault(host, second.id);
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [wake, woken] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    const notSent = [second.id, first.id].map(t => Resources.formatWaitingMessageNotSent(t, Resources.formatFailureKind(failure)));
    Assert.areEqual(JSON.stringify([second.id, first.id]), JSON.stringify(failed));
    Assert.areEqual(JSON.stringify(notSent), JSON.stringify(host.log.lines.filter(t => notSent.includes(t))), host.log.lines.join("\n"));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([woken.inReplyTo, woken.status]));
  }

  @TestMethod
  public async logsTheWakesOfAChatItCannotSettleWhenTheirTableFailsAndStillEndsTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE chatWakes"));

    const reply = await ChatWakesTests.askDefault(host, chat.id);

    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(reply.id))?.status);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`The wakes waiting on chat ${chat.id} weren't settled: `)).length,
      host.log.lines.join("\n"));
  }

  @TestMethod
  public async runsATurnWithoutTheAwaitedReplyNoteAndLogsWhyWhenTheWakesTableFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE chatWakes"));

    const reply = await ChatWakesTests.askDefault(host, chat.id);

    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(reply.id))?.status);
    Assert.isFalse(Listed.at(host.adapter.requests, 0).prompt.includes(Resources.awaitedReplyNote));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`Whether a sender waits for reply ${reply.id} wasn't read: `)).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsTheHopOfAReplyWhoseProviderWakesItWhileItsGroupStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    const results: MessageSendResult[] = [];
    const woken: Promise<MessageSendResult>[] = [];
    let bobs: typeof host.adapter.lastListener = null;
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length === 2)
        bobs = host.adapter.lastListener;
    };
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        results.push(await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob @Carol start", [bob, carol], false)));
      else if (request === host.adapter.requests[2]) {
        const wake = await ChatWakesTests.wakeAsync(bobs, new TurnWake("task-1", "npm run dev"));
        woken.push(host.engine.sendAsync(new MessageSendParams(second.id, "@Alice the server is up", null, null, [], [alice.id], null,
          SenderEnvironment.read(wake.environment))).finally(() => wake.end(new TurnResult(TurnOutcome.Completed, null,
          new ObservedSettings("fake", null, null, null), null))));
        ChangeSignal.notify();
      }
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask them", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.until("Bob's wake", () => woken.length === 1, host.runs());
    results.push(await Listed.at(woken, 0));
    await host.engine.waitForIdle();

    Assert.areEqual(2, Listed.at(results, 0).replies.length);
    Assert.areEqual(0, Listed.at(results, 1).replies.length);
    Assert.areEqual(Resources.formatChainStopped(1), (await host.messages.findAsync(Listed.at(results, 1).sent.id))?.details[1]?.text);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesTheSenderWithTheFailedRepliesOfASendThatFailedAfterItWasStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Thanks."]];
    const refused: unknown[] = [];
    host.adapter.holdTurn = async request => {
      if (request !== host.adapter.requests[0])
        return;
      const broken = FailingDelivery.on(host.events, {
        onEvent: event => {
          if (event.name === EventName.MessageCreated && Message.fromJson(event.payload).chatId === second.id)
            throw new RangeError("The window is gone.");
        }
      });
      await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob fix it", [bob])).catch((error: unknown) => refused.push(error));
      broken[Symbol.dispose]();
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const bobReply = (await ChatWakesTests.chatAsync(host, second.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(bobReply);
    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [wake, woken] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    const text = [`The work you sent to chat "Fixes" (${second.id}) has ended.`, `@Bob's reply (message ${bobReply.id}) failed before it read the message "@Bob fix it": The window is gone.`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n");
    Assert.isTrue(refused[0] instanceof RangeError);
    Assert.areEqual(MessageStatus.Failed, bobReply.status);
    Assert.areEqual(JSON.stringify([text, alice.id, wake.id]), JSON.stringify([wake.details[0]?.text, woken.teammateId, woken.inReplyTo]));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async deliversAReadyWakeAfterARestartAndNotesEachWaitingOneThatTheRestartLost(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const lost = await host.createChatAsync(project, "Notes");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    const noted = await ChatWakesTests.askDefault(host, lost.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", "Bob finished.", 1);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", lost.id, noted.id, fixes.id, ["r2"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w3", "SubAgent", lost.id, noted.id, lost.id, ["agent-1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w4", "Reply", lost.id, noted.id, "gone-chat", ["r4"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w5", "Later", lost.id, noted.id, lost.id, ["run-1"], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, woken.id);
    const [wake, reply] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    Assert.areEqual(JSON.stringify(["Bob finished.", fixes.id, "TeamRun", wake.id, MessageStatus.Completed]),
      JSON.stringify([wake.details[0]?.text, wake.sender?.chatId, wake.sender?.name, reply.inReplyTo, reply.status]));
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes("From TeamRun: Bob finished."), Listed.at(host.adapter.requests, 2).prompt);
    Assert.areEqual(JSON.stringify([
      [
        "2 chats you sent work to sent no result back, so this chat wasn't woken by them:",
        `- chat "Fixes" (${fixes.id}): TeamRun restarted before the work you sent there ended.`,
        "- chat gone-chat: it was deleted before its result came back."
      ].join("\n"),
      "TeamRun restarted before your sub-agent agent-1 ended, so no result came back and this chat wasn't woken."
    ]), JSON.stringify((await ChatWakesTests.chatAsync(host, lost.id)).slice(2).map(t => t.details.map(u => u.text).join("|"))));
    Assert.areEqual(JSON.stringify([
      {
        source: "chatWake", wakeId: "w2", wakeSourceMessageId: noted.id,
        wakeChats: [{ wakeChatId: fixes.id, count: 1, wakeEnd: "lost" }, { wakeChatId: "gone-chat", count: 1, wakeEnd: "chatDeleted" }], wakeEnd: "lost"
      },
      { source: "chatWake", wakeId: "w3", wakeSourceMessageId: noted.id, ...AnswerLimit.none.kept }
    ]), JSON.stringify((await ChatWakesTests.chatAsync(host, lost.id)).slice(2).map(t => t.details[0]?.payload)));
    const folded = Listed.at(await ChatWakesTests.chatAsync(host, lost.id), 2);
    Assert.areEqual(JSON.stringify([lost.id, null, "TeamRun"]), JSON.stringify([folded.sender?.chatId, folded.sender?.teammateId, folded.sender?.name]));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The chat wake w5 couldn't be read, so it was skipped: ")).length, host.log.lines.join("\n"));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered,Undeliverable,Undeliverable,Undeliverable,Waiting", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async foldsTheRepliesARestartCutForOneChatIntoOneLineCountingEachChatOnceAndLeavesALoneOneAsItWas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const lead = await host.createChatAsync(project, "Lead");
    const solo = await host.createChatAsync(project, "Solo");
    const fixes = await host.createChatAsync(project, "Fixes");
    const docs = await host.createChatAsync(project, "Docs");
    const asked = await ChatWakesTests.askDefault(host, lead.id);
    const alone = await ChatWakesTests.askDefault(host, solo.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", lead.id, asked.id, fixes.id, ["r1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", lead.id, asked.id, docs.id, ["r2"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w3", "Reply", lead.id, asked.id, fixes.id, ["r3"], "Waiting", null, 1, 2);
    await ChatWakesTests.insertAsync(host, "w4", "Reply", solo.id, alone.id, docs.id, ["r4"], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(lead.id, "Go on", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const text = [
      "2 chats you sent work to sent no result back, so this chat wasn't woken by them:",
      `- chat "Fixes" (${fixes.id}): TeamRun restarted before the 2 pieces of work you sent there ended.`,
      `- chat "Docs" (${docs.id}): TeamRun restarted before the work you sent there ended.`
    ].join("\n");
    const folded = Listed.at(await ChatWakesTests.chatAsync(host, lead.id), 2);
    Assert.areEqual(JSON.stringify([text, {
      source: "chatWake", wakeId: "w1", wakeSourceMessageId: asked.id,
      wakeChats: [{ wakeChatId: fixes.id, count: 2, wakeEnd: "lost" }, { wakeChatId: docs.id, count: 1, wakeEnd: "lost" }], wakeEnd: "lost"
    }]), JSON.stringify([folded.details[0]?.text, folded.details[0]?.payload]));
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes(`From TeamRun: ${text}`), Listed.at(host.adapter.requests, 2).prompt);
    Assert.areEqual(JSON.stringify([
      `TeamRun restarted before the work you sent to chat "Docs" (${docs.id}) ended, so no result came back and this chat wasn't woken.`,
      { source: "chatWake", wakeId: "w4", wakeSourceMessageId: alone.id, wakeChatId: docs.id, wakeReplies: [], wakeEnd: "lost",
        ...AnswerLimit.none.kept }
    ]), JSON.stringify([Listed.at(await ChatWakesTests.chatAsync(host, solo.id), 2).details[0]?.text,
      Listed.at(await ChatWakesTests.chatAsync(host, solo.id), 2).details[0]?.payload]));
    Assert.areEqual(3, (await ChatWakesTests.chatAsync(host, solo.id)).length);
    Assert.areEqual("Undeliverable,Undeliverable,Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async writesOneLineNamingTheChatWhenAllTheRepliesARestartCutComeFromOneChatCountingThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const lead = await host.createChatAsync(project, "Lead");
    const other = await host.createChatAsync(project, "Other");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, lead.id);
    const noted = await ChatWakesTests.askDefault(host, other.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", lead.id, asked.id, fixes.id, ["r1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", lead.id, asked.id, fixes.id, ["r2"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w3", "Reply", other.id, noted.id, "gone-chat", ["r3"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w4", "Reply", other.id, noted.id, "gone-chat", ["r4"], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const [lost, deleted] = [(await ChatWakesTests.chatAsync(host, lead.id)).slice(2), (await ChatWakesTests.chatAsync(host, other.id)).slice(2)];
    Assert.areEqual(JSON.stringify([
      [`TeamRun restarted before the 2 pieces of work you sent to chat "Fixes" (${fixes.id}) ended, so no results came back and this chat wasn't woken.`, {
        source: "chatWake", wakeId: "w1", wakeSourceMessageId: asked.id, wakeChatId: fixes.id, count: 2, wakeEnd: "lost", wakeReplies: []
      }, fixes.id],
      ["The chat gone-chat that you sent 2 pieces of work to was deleted before their results came back, so this chat wasn't woken.", {
        source: "chatWake", wakeId: "w3", wakeSourceMessageId: noted.id, wakeChatId: "gone-chat", count: 2, wakeEnd: "chatDeleted", wakeReplies: []
      }, "gone-chat"]
    ]), JSON.stringify([...lost, ...deleted].map(t => [t.details[0]?.text, t.details[0]?.payload, t.sender?.chatId])));
    Assert.areEqual("Undeliverable,Undeliverable,Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async notesALoneReplyARestartFindsItsChatDeletedForAsItWas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const lone = await host.createChatAsync(project, "Lone");
    const asked = await ChatWakesTests.askDefault(host, lone.id);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", lone.id, asked.id, "gone-chat", ["r1"], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const noted = Listed.at(await ChatWakesTests.chatAsync(host, lone.id), 2);
    Assert.areEqual(JSON.stringify([
      "The chat gone-chat that you sent work to was deleted before its result came back, so this chat wasn't woken.",
      { source: "chatWake", wakeId: "w1", wakeSourceMessageId: asked.id, wakeChatId: "gone-chat", wakeReplies: [], wakeEnd: "chatDeleted",
        ...AnswerLimit.none.kept }
    ]), JSON.stringify([noted.details[0]?.text, noted.details[0]?.payload]));
  }

  @TestMethod
  public async wakesTheChatThatWaitsOnAFoldedChatOnceTheFoldSettlesItsWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const top = await host.createChatAsync(project, "Top");
    const lead = await host.createChatAsync(project, "Lead");
    const fixes = await host.createChatAsync(project, "Fixes");
    const above = await ChatWakesTests.askDefault(host, top.id);
    const asked = await ChatWakesTests.askDefault(host, lead.id);
    await ChatWakesTests.insertAsync(host, "b1", "Reply", lead.id, asked.id, fixes.id, ["r1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "b2", "Reply", lead.id, asked.id, fixes.id, ["r2"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "c1", "Reply", top.id, above.id, lead.id, [asked.id], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const woken = Listed.at(await ChatWakesTests.chatAsync(host, top.id), 2);
    Assert.areEqual(JSON.stringify([`The work you sent to chat "Lead" (${lead.id}) has ended.`, lead.id]),
      JSON.stringify([woken.details[0]?.text.split("\n")[0], woken.sender?.chatId]));
    Assert.areEqual("Undeliverable,Undeliverable,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async foldsOnlyTheRepliesARestartCutThatStillWaitAndWritesNothingWhenAnEarlierWakeSettledThemAll(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const lead = await host.createChatAsync(project, "Lead");
    const docs = await host.createChatAsync(project, "Docs");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, lead.id);
    const handed = await ChatWakesTests.askDefault(host, docs.id);
    await ChatWakesTests.insertAsync(host, "a1", "Reply", docs.id, handed.id, fixes.id, ["r1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "b1", "Reply", lead.id, asked.id, docs.id, [handed.id], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "b2", "Reply", lead.id, asked.id, docs.id, [handed.id], "Waiting", null, null);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const texts = (await ChatWakesTests.chatAsync(host, lead.id)).map(t => t.details[0]?.text ?? String.empty);
    Assert.isFalse(texts.some(t => t.includes("sent no result back")), texts.join("\n---\n"));
    Assert.areEqual("Undeliverable,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async startsTheTurnOfAReadySubAgentWakeStoredWithoutAViewWithNoViewOrReceivedNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    await ChatWakesTests.insertAsync(host, "w1", "SubAgent", woken.id, asked.id, woken.id, ["agent-1"], "Ready", "Your sub-agent \"Search\" (agent-1) ended as completed.", 1);

    await host.engine.reconcileAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, woken.id);
    const [wake, reply] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: "w1", wakeSourceMessageId: asked.id, ...AnswerLimit.none.kept }),
      JSON.stringify(wake.details[0]?.payload));
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed, false]),
      JSON.stringify([reply.inReplyTo, reply.status, JSON.stringify(reply.details.map(t => t.payload)).includes("wakeReceived")]));
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async startsOneTurnForEachNoticeThatWaitedInTheOrderTheyEndedAndNoneAgainAfterAnotherRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asked = await ChatWakesTests.askDefault(host, chat.id);
    const build = await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 3);
    const search = await ChatWakesTests.insertEndedAsync(host, "w2", "SubAgent", asked, 2);
    const lint = await ChatWakesTests.insertEndedAsync(host, "w3", "Command", asked, 4);

    await host.engine.reconcileAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, chat.id);
    const [wake, reply] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    const text = ["w2 ended.", "w1 ended.", "w3 ended."].join(Resources.transcriptSeparator);
    Assert.areEqual(4, messages.length);
    Assert.areEqual(text, wake.details[0]?.text);
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: "w2", wakeSourceMessageId: asked.id, wakeTasks: [search, build, lint],
      ...AnswerLimit.none.kept, wakeReplyId: reply.id }),
      JSON.stringify(wake.details[0]?.payload));
    Assert.areEqual(JSON.stringify(["Woken when 3 sub-agents or background commands of this chat ended.", { source: "wakeReceived", wakeTasks: [search, build, lint] }]),
      JSON.stringify([reply.details[0]?.text, reply.details[0]?.payload]));
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([reply.inReplyTo, reply.status]));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(`From TeamRun: ${text}`), Listed.at(host.adapter.requests, 1).prompt);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async givesTheNoticesThatEndedDuringAReplyOneTurnAfterThePersonsWaitingMessageAndALaterOneItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const paramsOf = (text: string): Promise<MessageSendParams> => host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), provider.id);
    const statesAre = (states: string): Promise<void> => host.until(states, async () => (await ChatWakesTests.statesAsync(host)).split(",").toSorted().join(",") === states);
    host.adapter.holdTurn = async request => {
      const turn = host.adapter.requests.length;
      if (turn === 1)
        for (const name of ["One", "Two", "Three"])
          await host.engine.startCommandAsync(new CommandStartParams(ChatWakesTests.tokenOf(request), `npm run ${name}`, name));
      if (turn === 2) {
        Listed.at(host.commands.started, 0).end(0);
        await statesAre("Ready,Waiting,Waiting");
        await host.engine.addWaitingAsync(new WaitingMessageAddParams(await paramsOf("Between"), MessageDelivery.Queue));
        Listed.at(host.commands.started, 1).end(1);
        await statesAre("Ready,Ready,Waiting");
      }
      if (turn === 4) {
        Listed.at(host.commands.started, 2).end(0);
        await statesAre("Delivered,Delivered,Ready");
      }
    };

    await host.engine.sendAsync(await paramsOf("Start them"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await paramsOf("Go on"));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    const asked = (await ChatWakesTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text ?? String.empty);
    Assert.areEqual(5, asked.length, asked.join("|"));
    Assert.areEqual(JSON.stringify(["Start them", "Go on", "Between"]), JSON.stringify(asked.slice(0, 3)));
    Assert.areEqual(JSON.stringify([[true, true, false], [false, false, true]]),
      JSON.stringify(asked.slice(3).map(t => ["One", "Two", "Three"].map(u => t.includes(`background command "${u}"`)))));
    Assert.isTrue((asked[3] ?? String.empty).indexOf('"One"') < (asked[3] ?? String.empty).indexOf('"Two"'), asked[3]);
    Assert.isFalse(Listed.at(host.adapter.requests, 2).prompt.includes("background command"), Listed.at(host.adapter.requests, 2).prompt);
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async keepsTheNoticesOfTwoTeammatesAndOfAnOutsideMessagesWorkInTurnsOfTheirOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const asked = await ChatWakesTests.ask(host, chat.id, alice);
    const bobs = await ChatWakesTests.ask(host, chat.id, bob);
    await host.engine.sendOutsideAsync(alice.id, "Look at this, please", "Codex", chat.id);
    await host.engine.waitForIdle();
    const outside = Listed.at(await ChatWakesTests.repliesAsync(host, chat.id), -1);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", bobs, 2);
    await ChatWakesTests.insertEndedAsync(host, "w3", "Command", outside, 3);
    await ChatWakesTests.insertEndedAsync(host, "w4", "Command", asked, 4);

    await host.engine.reconcileAsync();
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["w1 ended.\n\nw4 ended.", "w2 ended.", "w3 ended."]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chat.id)));
    Assert.areEqual("Alice,Bob,Alice", (await ChatWakesTests.repliesAsync(host, chat.id)).slice(-3).map(t => t.teammateName).join(","));
    Assert.areEqual("Delivered,Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async startsTheNoticesOfEndedWorkInTheModeOfTheRepliesThatStartedItAndTheLowestWhereOneTurnTellsOfAll(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const alice = Listed.at(await ChatWakesTests.teamAsync(host, "Alice"), 0);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "bypass" }, alice.providerId));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice hello", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await host.engine.sendOutsideAsync(alice.id, "Look at this, please", "Codex", chat.id);
    await host.engine.waitForIdle();
    const [asked, outside] = await ChatWakesTests.repliesAsync(host, chat.id);
    Assert.isDefined(asked);
    Assert.isDefined(outside);
    const byOutside = { startedByIds: [asked.id, outside.id], ownerIds: [outside.id] };
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", asked, 2, 1, asked.id, byOutside);
    await ChatWakesTests.insertEndedAsync(host, "w3", "Command", asked, 3, 1, asked.id, byOutside);
    await ChatWakesTests.insertEndedAsync(host, "w4", "Command", asked, 4, 1, asked.id, {}, alice.id);
    await ChatWakesTests.insertEndedAsync(host, "w5", "Command", outside, 5, 1, outside.id, {}, alice.id);

    await host.engine.reconcileAsync();
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["w1 ended.", "w2 ended.\n\nw3 ended.", "w4 ended.\n\nw5 ended."]),
      JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chat.id)));
    Assert.areEqual("bypass,ask,bypass,ask,ask", host.adapter.requests.map(t => String(t.requested.mode)).join());
  }

  @TestMethod
  public async keepsTheNoticesOfAnotherTeammatesReplyAndOfAReplyThatIsGoneApart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asked = await ChatWakesTests.askDefault(host, chat.id);
    const other = Listed.at((await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.createProviderAsync("fake", "Other")).id))).replies, 0);
    await host.engine.waitForIdle();
    const again = await ChatWakesTests.askDefault(host, chat.id);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", other, 2);
    await ChatWakesTests.insertEndedAsync(host, "w3", "Command", asked, 3, 1, "gone");
    await ChatWakesTests.insertEndedAsync(host, "w4", "Command", again, 4);

    await host.engine.reconcileAsync();
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["w1 ended.\n\nw4 ended.", "w2 ended.", "w3 ended."]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chat.id)));
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered,Undeliverable,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async leavesANoticePastTheTurnLimitAndAnOldOneWithoutAViewOutOfTheSharedTurn(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, undefined, () => 4);
    const chat = await host.createChatAsync();
    const asked = await ChatWakesTests.askDefault(host, chat.id);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1, 2);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", asked, 2, 5);
    await ChatWakesTests.insertEndedAsync(host, "w3", "SubAgent", asked, 3, 4);
    await ChatWakesTests.insertAsync(host, "w4", "SubAgent", chat.id, asked.id, chat.id, ["agent-4"], "Ready", "w4 ended.", 1);

    await host.engine.reconcileAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const wakes = (await ChatWakesTests.chatAsync(host, chat.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(JSON.stringify(["w4 ended.", "w1 ended.\n\nw3 ended.", "w2 ended."]), JSON.stringify(wakes.map(t => t.details[0]?.text)));
    Assert.areEqual(Resources.formatChainTurnsStopped(4), wakes[2]?.details[1]?.text);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered,Undeliverable,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async keepsEveryNoticeReadyWhenTheirMessageCannotBeStoredAndGivesThemTogetherTheNextTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asked = await ChatWakesTests.askDefault(host, chat.id);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", asked, 2);
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER failReply BEFORE INSERT ON messages WHEN json_extract(NEW.json, '$.author') = 'Provider' BEGIN SELECT RAISE(ABORT, 'boom'); END"));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    const failed = [await ChatWakesTests.statesAsync(host), (await ChatWakesTests.chatAsync(host, chat.id)).length, host.adapter.requests.length];
    await connection.executeAsync(new SqlQuery("DROP TRIGGER failReply"));
    await host.engine.reconcileAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["Ready,Ready", 2, 1]), JSON.stringify(failed));
    Assert.areEqual(JSON.stringify(["w1 ended.\n\nw2 ended."]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chat.id)));
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  @TestData("stopped")
  @TestData("quit")
  @TestData("failed")
  public async givesTheNoticesOfATurnThatNeverReachedTheProviderToTheNextTurnOnce(end: "stopped" | "quit" | "failed"): Promise<void> {
    const quits = end === "quit";
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asked = await ChatWakesTests.askDefault(host, chat.id);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", asked, 2);
    const ends: Promise<unknown>[] = [];
    host.events.subscribe({ onEvent: event => {
      const created = event.name === EventName.MessageCreated ? Message.fromJson(event.payload) : null;
      if (end === "stopped" && created?.author === MessageAuthor.Provider && ends.length === 0)
        ends.push(host.engine.cancelAsync(new MessageIdParams(created.id)));
    } });
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (quits && message.author === MessageAuthor.Provider && ends.length === 0)
        ends.push(host.engine.shutdown());
      return insert(message, transaction);
    };
    host.adapter.failBeforeStart = end === "failed";

    await host.engine.reconcileAsync();
    await Promise.all(ends);
    await host.engine.waitForIdle();
    host.adapter.failBeforeStart = false;
    const tried = host.adapter.requests.length;
    const unreached = [tried, (await ChatWakesTests.repliesAsync(host, chat.id)).at(-1)?.status, await ChatWakesTests.statesAsync(host)];
    const engine = quits ? new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events) : host.engine;
    await engine.reconcileAsync();
    await engine.waitForIdle();
    for (const text of ["Go on", "And then"]) {
      await engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await engine.waitForIdle();
    }

    const statuses = { stopped: MessageStatus.Cancelled, quit: MessageStatus.Interrupted, failed: MessageStatus.Failed };
    Assert.areEqual(JSON.stringify([end === "failed" ? 2 : 1, statuses[end], "Delivered,Delivered"]), JSON.stringify(unreached));
    Assert.areEqual(tried + 2, host.adapter.requests.length);
    Assert.areEqual(JSON.stringify([[1, 1], [0, 0]]), JSON.stringify([tried, tried + 1].map(t => ["w1 ended.", "w2 ended."].map(u => Listed.at(host.adapter.requests, t).prompt.split(u).length - 1))),
      host.adapter.requests.map(t => t.prompt).join("\n---\n"));
    Assert.isTrue(Listed.at(host.adapter.requests, tried).prompt.indexOf("w1 ended.") < Listed.at(host.adapter.requests, tried).prompt.indexOf("w2 ended."));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsEachNoticeOwnTextOnceTheirSharedTurnIsSettled(delivered: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = Listed.at(await ChatWakesTests.teamAsync(host, "Alice"), 0);
    const asked = await ChatWakesTests.ask(host, chat.id, alice);
    await ChatWakesTests.insertEndedAsync(host, "w1", "Command", asked, 1);
    await ChatWakesTests.insertEndedAsync(host, "w2", "Command", asked, 2);
    if (!delivered)
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json_extract(json, '$.text') AS text FROM chatWakes ORDER BY id"));
    Assert.areEqual(JSON.stringify(["w1 ended.", "w2 ended."]), JSON.stringify(rows.map(t => t.readString("text"))));
    Assert.areEqual(delivered ? "Delivered,Delivered" : "Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(JSON.stringify(["w1 ended.\n\nw2 ended."]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chat.id)));
  }

  @TestMethod
  public async wakesTheLeadOnceAfterTheSharedTurnOfNoticesThatTwoRepliesOfItsChainStarted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Server");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Started two."], ["Started a third."], ["Busy."], ["All done."], ["Thanks."]];
    host.adapter.holdTurn = async request => {
      const turn = host.adapter.requests.length;
      if (turn === 1)
        await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob run the checks", [bob]));
      for (const name of turn === 2 ? ["One", "Two"] : turn === 3 ? ["Three"] : [])
        await host.engine.startCommandAsync(new CommandStartParams(ChatWakesTests.tokenOf(request), `npm run ${name}`, name));
      if (turn === 4) {
        Listed.at(host.commands.started, 1).end(0);
        Listed.at(host.commands.started, 2).end(0);
        await host.until("both ended", async () => (await ChatWakesTests.statesAsync(host)).split(",").toSorted().join(",") === "Delivered,Ready,Ready,Waiting");
      }
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob how is it going", null, null, [], [bob.id]));
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    const wakes = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(JSON.stringify(["Started two.", "Started a third.", "Busy.", "All done."]),
      JSON.stringify((await ChatWakesTests.repliesAsync(host, second.id)).map(t => ChatWakesTests.lastTextOf(t))));
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("All done.") ?? false, wakes[0]?.details[0]?.text);
    Assert.areEqual(6, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async keepsWaitingAWakeWhoseOtherWatchedReplyStillRunsAndWakesTheNextOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const notes = await host.createChatAsync(project, "Notes");
    const busy = await host.createChatAsync(project, "Fixes");
    host.adapter.turnTexts = [["Asked."], ["Done."]];
    const asked = await ChatWakesTests.askDefault(host, first.id);
    const done = await ChatWakesTests.askDefault(host, notes.id);
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("Busy") ? held.promise : Promise.resolve();
    const running = Listed.at((await host.engine.sendAsync(await host.askAsync(new MessageSendParams(busy.id, "Busy", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id))).replies, 0);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, asked.id, notes.id, [done.id, running.id], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", first.id, asked.id, notes.id, [done.id], "Waiting", null, null);

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(notes.id, "Again", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.until("the second wake delivered", async () => (await ChatWakesTests.statesAsync(host)) === "Waiting,Delivered", host.runs());
    held.resolve();
    await host.engine.waitForIdle();

    const messages = await ChatWakesTests.chatAsync(host, first.id);
    const [wake, woken] = [Listed.at(messages, 2), Listed.at(messages, 3)];
    Assert.isTrue(Listed.at(wake.details, 0).text.includes(`@Helper 2 replied (message ${done.id}):\nDone.`), wake.details[0]?.text ?? "");
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([woken.inReplyTo, woken.status]));
    Assert.areEqual("Waiting,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(5, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAReadyWakeWhoseChatGetsBusyWhileItIsDeliveredAndDeliversItAfterThatReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const woken = await host.createChatAsync(project, "Release plan");
    const fixes = await host.createChatAsync(project, "Fixes");
    const asked = await ChatWakesTests.askDefault(host, woken.id);
    const providerId = (await host.providerOfAsync()).id;
    await ChatWakesTests.insertAsync(host, "w1", "Reply", woken.id, asked.id, fixes.id, ["r1"], "Ready", "Bob finished.", 1);
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("Busy") ? held.promise : Promise.resolve();
    const findAsync = host.chats.findAsync.bind(host.chats);
    let busied = false;
    host.chats.findAsync = async (id, transaction) => {
      if (!busied && id === woken.id && Object.isUndefined(transaction)) {
        busied = true;
        await host.engine.sendAsync(await host.askAsync(new MessageSendParams(woken.id, "Busy", null, null),
          new RequestedSettings("fake", null, null), providerId));
      }
      return findAsync(id, transaction);
    };

    await host.engine.reconcileAsync();
    const kept = await ChatWakesTests.statesAsync(host);
    held.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const chat = await ChatWakesTests.chatAsync(host, woken.id);
    Assert.isTrue(busied);
    Assert.areEqual("Ready", kept);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(JSON.stringify(["Ask", "Busy", "Bob finished."]),
      JSON.stringify(chat.filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text)));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async notesAWakeItCannotStartATurnForWithTheReasonAndStartsNone(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 2);
    const project = await host.openProjectAsync();
    const created: Chat[] = [];
    for (const title of ["Gone", "Removed", "Deleted", "Disabled", "Limited", "Unavailable"])
      created.push(await host.createChatAsync(project, title));
    const [gone, removed, deleted] = [Listed.at(created, 0), Listed.at(created, 1), Listed.at(created, 2)];
    const [disabled, limited, unavailable] = [Listed.at(created, 3), Listed.at(created, 4), Listed.at(created, 5)];
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Carol");
    const [alice, carol] = [Listed.at(team, 0), Listed.at(team, 1)];
    const dave = await host.teammates.createAsync(new TeammateCreateParams("Dave", "Dave's role", (await host.createProviderAsync("fake", "Spare")).id, Harness.Provider,
      null, null));
    const off = await host.createProviderAsync("fake", "Off");
    const sources = [
      await ChatWakesTests.askDefault(host, gone.id),
      await ChatWakesTests.ask(host, removed.id, alice),
      await ChatWakesTests.ask(host, deleted.id, carol),
      Listed.at((await host.engine.sendAsync(await host.askAsync(new MessageSendParams(disabled.id, "Ask", null, null),
        new RequestedSettings("fake", null, null), off.id))).replies, 0),
      await ChatWakesTests.ask(host, limited.id, alice),
      await ChatWakesTests.ask(host, unavailable.id, dave)
    ];
    await host.engine.waitForIdle();
    await host.chats.removeMemberAsync(new ChatMemberParams(removed.id, alice.id));
    await host.teammates.deleteAsync(new TeammateIdParams(carol.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(dave.providerId, false));
    const chats = [gone, removed, deleted, disabled, limited, unavailable];
    for (const [index, chat] of chats.entries())
      await ChatWakesTests.insertAsync(host, `w${index}`, "Reply", chat.id, index === 0 ? "missing" : Listed.at(sources, index).id, chat.id,
        ["r"], "Ready", "Done.", index === 4 ? 3 : 1);
    const requests = host.adapter.requests.length;

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([
      "Done.|This chat wasn't woken: the reply that asked for it is gone.",
      "Done.|This chat wasn't woken: the teammate that asked for it is no longer in this chat.",
      "Done.|This chat wasn't woken: the teammate that asked for it is no longer in this chat.",
      "Done.|This chat wasn't woken: the provider that asked for it is turned off or signed out.",
      `Done.|${Resources.formatChainStopped(2)}`,
      "Done.|This chat wasn't woken: the provider that asked for it is turned off or signed out."
    ]), JSON.stringify((await Promise.all(chats.map(t => ChatWakesTests.chatAsync(host, t.id))))
      .map(t => Listed.at(t, -1).details.map(u => u.text).join("|"))));
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: "w1", wakeSourceMessageId: Listed.at(sources, 1).id, wakeChatId: removed.id,
      wakeReplies: [], ...AnswerLimit.none.kept }),
      JSON.stringify(Listed.at(await ChatWakesTests.chatAsync(host, removed.id), -1).details[0]?.payload));
    Assert.areEqual(requests, host.adapter.requests.length);
    Assert.areEqual("Undeliverable,Undeliverable,Undeliverable,Undeliverable,Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async leavesTheAnswerInlineWhenTheSenderCannotBeWokenAndMarksOnlyTheDeliveredAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const sender = await host.createChatAsync(project);
    const target = await host.createChatAsync(project);
    host.adapter.turnTexts = [["Asked."], ["First."], ["Second."], ["Thanks."]];
    const asked = await ChatWakesTests.askDefault(host, sender.id);
    const first = await ChatWakesTests.askDefault(host, target.id);
    const second = await ChatWakesTests.askDefault(host, target.id);
    const saved = Listed.at(await ChatWakesTests.chatAsync(host, target.id), -1);
    const answer = Listed.at(saved.details, 0);
    await host.messages.updateAsync(saved.withDetails([new MessageDetail(answer.sequence, answer.kind, answer.text, { phase: "answer" }, answer.createdAt)]));
    await ChatWakesTests.insertAsync(host, "w1", "Reply", sender.id, "missing", target.id, [first.id], "Ready", "First.", 1);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", sender.id, asked.id, target.id, [second.id], "Ready", "Second.", 1);

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual("Undeliverable,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.isNull((await host.messages.findAsync(first.id))?.details[0]?.payload);
    Assert.areEqual(JSON.stringify({ phase: "answer", replyTo: { chatId: sender.id, teammateId: asked.teammateId, name: "Helper" } }),
      JSON.stringify((await host.messages.findAsync(second.id))?.details[0]?.payload));
  }

  @TestMethod
  public async failsAWakesDeliveryWithTheFailureOfAReadForItsTurnRatherThanNotingTheProviderRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project, "Asked");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", (await host.createProviderAsync()).id, Harness.Provider,
      null, null));
    const source = await ChatWakesTests.ask(host, chat.id, alice);
    await ChatWakesTests.insertAsync(host, "w1", "Reply", chat.id, source.id, chat.id, ["r"], "Ready", "Done.", 1);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE preferences"));
    const failure = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM preferences")).then(() => null, (error: unknown) => error);
    const messages = (await ChatWakesTests.chatAsync(host, chat.id)).length;
    const requests = host.adapter.requests.length;

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`The wakes waiting on chat ${chat.id} weren't settled: ${Resources.formatFailureKind(failure)}`]),
      JSON.stringify(host.log.lines.filter(t => t.startsWith(`The wakes waiting on chat ${chat.id} weren't settled: `))), host.log.lines.join("\n"));
    Assert.areEqual(messages, (await ChatWakesTests.chatAsync(host, chat.id)).length);
    Assert.areEqual(requests, host.adapter.requests.length);
    Assert.areEqual("Ready", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async deletesAChatsOwnWakesAndNotesEachWaitingWakeWatchingItInItsChatWithNoTurnButKeepsAReadyOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second, third] = [await host.createChatAsync(project), await host.createChatAsync(project), await host.createChatAsync(project)];
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, "m1", second.id, ["r1"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", second.id, "m2", first.id, ["r2"], "Ready", "Done.", 1);
    await ChatWakesTests.insertAsync(host, "w3", "Reply", second.id, "m3", first.id, ["r3"], "Waiting", null, null);
    await ChatWakesTests.insertAsync(host, "w4", "Reply", second.id, "m4", third.id, ["r4"], "Waiting", null, null);

    await host.chats.deleteAsync(new ChatIdParams(first.id));
    await host.engine.forgetAsync([first.id]);

    const note = `The chat ${first.id} that you sent work to was deleted before its result came back, so this chat wasn't woken.`;
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT id, state FROM chatWakes ORDER BY id"));
    Assert.areEqual("w2 Ready,w3 Undeliverable,w4 Waiting", rows.map(t => `${t.readString("id")} ${t.readString("state")}`).join());
    Assert.areEqual(JSON.stringify([note]), JSON.stringify((await ChatWakesTests.chatAsync(host, second.id)).map(t => t.details.map(u => u.text).join("|"))));
    Assert.areEqual(JSON.stringify([
      { source: "chatWake", wakeId: "w3", wakeSourceMessageId: "m3", wakeChatId: first.id, wakeReplies: [], wakeEnd: "chatDeleted",
        ...AnswerLimit.outside.kept }
    ]), JSON.stringify((await ChatWakesTests.chatAsync(host, second.id)).map(t => t.details[0]?.payload)));
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesTheSenderOnceWithTheLastTextOfTheWorkItsReplyPassedDownOneReportAtATime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex."], ["Rex: tests pass."], ["Sent to Rio."], ["Rio: docs done."],
      ["Both done: tests pass, docs done."], ["Thanks."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex)]],
      [4, [new ChainSend(chain.rioChat, "@Rio please write the docs", chain.rio)]]
    ]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(7);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const [rex] = await ChatWakesTests.repliesAsync(host, chain.rexChat);
    const [rio] = await ChatWakesTests.repliesAsync(host, chain.rioChat);
    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(JSON.stringify([["Passed to Ann.", "Thanks."], ["Sent to Rex.", "Sent to Rio.", "Both done: tests pass, docs done."], ["Rex: tests pass."],
      ["Rio: docs done."]]), JSON.stringify(await Promise.all([chain.topChat, chain.annChat, chain.rexChat, chain.rioChat]
      .map(async t => (await ChatWakesTests.repliesAsync(host, t)).map(u => ChatWakesTests.lastTextOf(u))))));
    Assert.areEqual("false false,true,true,true true true", (await Promise.all([chain.topChat, chain.rexChat, chain.rioChat, chain.annChat]
      .map(async t => (await ChatWakesTests.repliesAsync(host, t)).map(u => String(u.isAwaited)).join(" ")))).join(","));
    Assert.areEqual(7, host.adapter.requests.length);
    Assert.isTrue((rio?.startedAt ?? String.empty) >= (rex?.endedAt ?? "~"), `${rio?.startedAt} ${rex?.endedAt}`);
    Assert.areEqual(1, wakes.length);
    Assert.areEqual(chain.ann.id, wakes[0]?.sender?.teammateId);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("Both done: tests pass, docs done.") ?? false, wakes[0]?.details[0]?.text);
    Assert.isFalse(wakes[0]?.details[0]?.text.includes("Sent to R") ?? true, wakes[0]?.details[0]?.text);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheSenderOnceWhenAReportDownTheChainMessagesBackUpWithAWakeOfItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex."], ["Asked Tom."], ["Use main."], ["Rex: tests pass on main."], ["Done: tests pass."], ["Thanks."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex)]],
      [3, [new ChainSend(chain.topChat, "@Tom which branch?", chain.tom)]]
    ]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(7);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(JSON.stringify([["Passed to Ann.", "Use main.", "Thanks."], ["Sent to Rex.", "Done: tests pass."], ["Asked Tom.", "Rex: tests pass on main."]]),
      JSON.stringify(await Promise.all([chain.topChat, chain.annChat, chain.rexChat]
      .map(async t => (await ChatWakesTests.repliesAsync(host, t)).map(u => ChatWakesTests.lastTextOf(u))))));
    Assert.areEqual(7, host.adapter.requests.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("Done: tests pass.") ?? false, wakes[0]?.details[0]?.text);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async settlesTheSendersWakeQuotingWhatArrivedOnceTheChainBelowStopsAtTheTurnLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, undefined, () => 3);
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex and Rio."], ["Done."], ["Done."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex), new ChainSend(chain.rioChat, "@Rio please write the docs", chain.rio)]]
    ]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const top = await ChatWakesTests.chatAsync(host, chain.topChat);
    const wake = top.at(-1);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.isTrue(ChatWakesTests.isWake(wake));
    Assert.isTrue(wake?.details[0]?.text.includes("Sent to Rex and Rio.") ?? false, wake?.details[0]?.text);
    Assert.areEqual(Resources.formatChainTurnsStopped(3), wake?.details[1]?.text);
    Assert.areEqual(2, (await ChatWakesTests.chatAsync(host, chain.annChat)).filter(t => t.details[1]?.text === Resources.formatChainTurnsStopped(3)).length);
    Assert.areEqual("Undeliverable,Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async refusesASendPastTheDepthLimitAndWakesTheSenderAboveWithTheLeadsReply(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Rex is out of reach."], ["Thanks."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex)]]
    ]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const [, refused] = await Promise.all(sends);

    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(0, refused?.replies.length);
    Assert.areEqual(null, refused?.wakeId);
    Assert.areEqual(Resources.formatChainStopped(1), (await host.messages.findAsync(refused?.sent.id ?? String.empty))?.details[1]?.text);
    Assert.areEqual(0, (await ChatWakesTests.repliesAsync(host, chain.rexChat)).length);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("Rex is out of reach.") ?? false, wakes[0]?.details[0]?.text);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheSenderOnceAfterTheLeadsLastTurnWhenOneTurnOfTheLeadSendsTwiceWithAWake(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex and Rio."], ["Done."], ["Done."], ["Rex is done."], ["Both done."], ["Thanks."]];
    const second = Promise.withResolvers<void>();
    const turns = new Map<string, number>();
    const sends: Promise<MessageSendResult>[] = [];
    host.adapter.holdTurn = async request => {
      const role = request.instructions?.split("'")[0] ?? String.empty;
      const turn = (turns.get(role) ?? 0) + 1;
      turns.set(role, turn);
      if (role === "Tom" && turn === 1)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.annChat, "@Ann please ship the release", [chain.ann])));
      else if (role === "Ann" && turn === 1) {
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.rexChat, "@Rex please run the tests", [chain.rex])));
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.rioChat, "@Rio please write the docs", [chain.rio])));
      }
      else if (role === "Ann" && turn === 2)
        second.resolve();
      else if (role === "Rio")
        await second.promise;
      await Promise.allSettled(sends);
    };

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(7);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    await ChatWakesTests.assertWokenOnceAfterTheLastTurnAsync(host, chain, "Both done.", "Rex is done.");
  }

  @TestMethod
  public async wakesTheSenderOnceAfterTheLeadsLastTurnWhenOneTurnOfTheLeadSendsWithAWakeAndStartsASubAgent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex and started a helper."], ["Done."], ["Done."], ["Rex is done."], ["Both done."], ["Thanks."]];
    const second = Promise.withResolvers<void>();
    const turns = new Map<string, number>();
    const sends: Promise<MessageSendResult>[] = [];
    host.adapter.holdTurn = async request => {
      if (request.prompt === "Slow.")
        return second.promise;
      const role = request.instructions?.split("'")[0] ?? String.empty;
      const turn = (turns.get(role) ?? 0) + 1;
      turns.set(role, turn);
      const token = SenderEnvironment.read(request.environment);
      if (role === "Tom" && turn === 1)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.annChat, "@Ann please ship the release", [chain.ann])));
      else if (role === "Ann" && turn === 1 && !Object.isNull(token)) {
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.rexChat, "@Rex please run the tests", [chain.rex])));
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Slow", "Slow."));
      }
      else if (role === "Ann" && turn === 2)
        second.resolve();
      await Promise.allSettled(sends);
      return undefined;
    };

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(7);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    await ChatWakesTests.assertWokenOnceAfterTheLastTurnAsync(host, chain, "Both done.", "Rex is done.");
  }

  @TestMethod
  public async keepsWatchingTheOtherRepliesOfASendWhileOneOfThemContinuesInATurnItsOwnWaitWoke(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const shared = await host.createChatAsync(await host.openProjectAsync());
    const sends: Promise<MessageSendResult>[] = [];
    const started = new Set<string>();
    host.adapter.holdTurn = async request => {
      const role = request.instructions?.split("'")[0] ?? String.empty;
      const first = !started.has(role);
      started.add(role);
      if (role === "Tom" && first)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, shared.id, "@Ann @Rio please ship", [chain.ann, chain.rio])));
      else if (role === "Ann" && first)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.rexChat, "@Rex please run the tests", [chain.rex])));
      await Promise.allSettled(sends);
    };

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(6);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    const [annFirst, annWoken] = (await ChatWakesTests.repliesAsync(host, shared.id)).filter(t => t.teammateId === chain.ann.id);
    Assert.areEqual(6, host.adapter.requests.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(ChatWakesTests.repliesOf(wakes[0]).startsWith('{"name":"Ann","status":"Completed"'), ChatWakesTests.repliesOf(wakes[0]));
    Assert.isTrue(ChatWakesTests.repliesOf(wakes[0]).includes('{"name":"Rio","status":"Completed"'), ChatWakesTests.repliesOf(wakes[0]));
    Assert.isTrue((wakes[0]?.createdAt ?? String.empty) >= (annWoken?.endedAt ?? "~"), `${wakes[0]?.createdAt} ${annWoken?.endedAt} ${annFirst?.id}`);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async settlesTheSendersWakeWithTheOutcomeOfAFailedReplyDownTheChain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex."], ["Partial."], ["Rex failed."], ["Noted."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex)]]
    ]), new Map([[3, TurnOutcome.Failed], [4, TurnOutcome.Failed], [5, TurnOutcome.Completed]]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const [, annWake] = (await ChatWakesTests.chatAsync(host, chain.annChat)).filter(t => t.author === MessageAuthor.User);
    const [, topWake] = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => t.author === MessageAuthor.User);
    Assert.isTrue(ChatWakesTests.repliesOf(annWake).startsWith('{"name":"Rex","status":"Failed"'), ChatWakesTests.repliesOf(annWake));
    Assert.isTrue(ChatWakesTests.repliesOf(topWake).startsWith('{"name":"Ann","status":"Failed"'), ChatWakesTests.repliesOf(topWake));
    Assert.isTrue(ChatWakesTests.repliesOf(topWake).includes("Rex failed."), ChatWakesTests.repliesOf(topWake));
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadAgainWithTheLastTextOfALaterReplyTheReportsOwnBackgroundTaskStartsAfterTheLeadWasWoken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);

    const wake = await ChatWakesTests.wakeAsync(lead.bobs, new TurnWake("task-1", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server is up.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const later = Listed.at(await ChatWakesTests.repliesAsync(host, lead.second.id), -1);
    const wakes = (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(2, wakes.length);
    Assert.isTrue(later.isAwaited);
    Assert.isTrue(wakes[1]?.details[0]?.text.includes(`@Bob replied (message ${later.id}):\nThe server is up.`) ?? false, wakes[1]?.details[0]?.text);
    Assert.isFalse(wakes[1]?.details[0]?.text.includes("Starting the server.") ?? true, wakes[1]?.details[0]?.text);
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("The server is up."), Listed.at(host.adapter.requests, 3).prompt);
    Assert.areEqual(JSON.stringify(["Asked.", "Thanks.", "Good."]), JSON.stringify((await ChatWakesTests.repliesAsync(host, lead.first.id))
      .map(t => ChatWakesTests.lastTextOf(t))));
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadOnceWhenItsReportsChatCompactsWhileIdleAfterTheLeadWasWoken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);

    await ChatWakesTests.compactAsync(lead.bobs);
    await host.engine.waitForIdle();

    const compaction = Listed.at(await ChatWakesTests.repliesAsync(host, lead.second.id), -1);
    Assert.areEqual(Resources.idleCompactionNote, compaction.details[0]?.text);
    Assert.isFalse(compaction.isAwaited);
    Assert.areEqual(1, (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t)).length);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadWithALaterReplyTheReportsProviderStartsAfterTwoIdleCompactions(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);

    const first = await ChatWakesTests.compactAsync(lead.bobs);
    await host.engine.waitForIdle();
    const compaction = await ChatWakesTests.compactAsync(first);
    await host.engine.waitForIdle();
    const wake = await ChatWakesTests.wakeAsync(compaction, new TurnWake("task-1", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server is up.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const later = Listed.at(await ChatWakesTests.repliesAsync(host, lead.second.id), -1);
    const wakes = (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(2, wakes.length);
    Assert.isTrue(wakes[1]?.details[0]?.text.includes(`@Bob replied (message ${later.id}):\nThe server is up.`) ?? false, wakes[1]?.details[0]?.text);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadWithALaterReplyAfterACompactionThatCameWhileTheFirstAnswerWasBeingDelivered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const find = host.chats.findAsync.bind(host.chats);
    const compactions: WakeTurn[] = [];
    let isHeld = false;
    host.chats.findAsync = async (id, transaction) => {
      const chat = await find(id, transaction);
      if (chat?.title !== "Release plan" || !Object.isNullOrUndefined(transaction) || await ChatWakesTests.statesAsync(host) !== "Ready" || isHeld)
        return chat;
      isHeld = true;
      compactions.push(await ChatWakesTests.compactAsync(host.adapter.lastListener));
      return chat;
    };
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);

    const wake = await ChatWakesTests.wakeAsync(Listed.at(compactions, 0), new TurnWake("task-1", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server is up.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const texts = (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t)).map(t => t.details[0]?.text ?? String.empty);
    Assert.areEqual(JSON.stringify([[true, false], [false, true]]),
      JSON.stringify(texts.map(t => ["Starting the server.", "The server is up."].map(u => t.includes(u)))), texts.join("|"));
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheSenderOnceWithTheLastTextOfAChainWhoseMiddleChatCompactsWhileItsOwnReportWorks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex."], ["Rex: tests pass."], ["Done: tests pass."], ["Thanks."]];
    const asked: Promise<MessageSendResult>[] = [];
    const listeners: (ITurnListener | null)[] = [];
    host.adapter.afterDetails = async () => {
      const index = host.adapter.requests.length;
      const request = Listed.at(host.adapter.requests, index - 1);
      if (index === 1)
        asked.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.annChat, "@Ann please ship the release", [chain.ann])));
      if (index === 2) {
        listeners.push(host.adapter.lastListener);
        asked.push(host.engine.sendAsync(ChatWakesTests.from(request, chain.rexChat, "@Rex please run the tests", [chain.rex])));
      }
      if (index === 3) {
        await host.until("only Rex's turn to run on", () => host.engine.activeRunCount === 1);
        await ChatWakesTests.compactAsync(Listed.at(listeners, 0));
      }
      await Promise.allSettled(asked);
    };

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["Sent to Rex.", String.empty, "Done: tests pass."]), JSON.stringify((await ChatWakesTests.repliesAsync(host, chain.annChat))
      .map(t => ChatWakesTests.lastTextOf(t))));
    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("Done: tests pass.") ?? false, wakes[0]?.details[0]?.text);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadOnlyByTheSendOfALaterReplyThatTheReportsOwnBackgroundTaskStartsAndThatMessagesTheLead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);

    const wake = await ChatWakesTests.wakeAsync(lead.bobs, new TurnWake("task-1", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    const sent = await host.engine.sendAsync(new MessageSendParams(lead.first.id, "@Alice the server is up", null, null, [], [lead.alice.id], null,
      SenderEnvironment.read(wake.environment)));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "Told Alice.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", null, null, null), null));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const wakes = (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(1, sent.replies.length);
    Assert.areEqual(1, wakes.length);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.isTrue((await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM chatWakes ORDER BY id")))[1]?.readString("json")
      .includes(Resources.wakeSentByItself) ?? false);
  }

  @TestMethod
  public async wakesNoLeadForALaterReplyTheReportsBackgroundTaskStartsFromItsReplyToThePerson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);
    await host.engine.sendAsync(new MessageSendParams(lead.second.id, "@Bob restart the server", null, null, [], [lead.bob.id]));
    await host.engine.waitForIdle();

    const wake = await ChatWakesTests.wakeAsync(host.adapter.lastListener, new TurnWake("task-2", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-2", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "Restarted.", null, "w-2"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-2", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(1, (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t)).length);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesNoLeadForALaterReplyOfAnEarlierSendOnceTheLeadSentNewWork(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);
    host.adapter.turnTexts = [["Asked."], ["Starting the server."], ["Thanks."], ["Asked again."], ["Stopped."], ["Good."]];
    const again: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 4)
        again.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 3), lead.second.id, "@Bob stop the server", [lead.bob])));
      await Promise.allSettled(again);
    };
    await host.engine.sendAsync(new MessageSendParams(lead.first.id, "@Alice ask Bob to stop it", null, null, [], [lead.alice.id]));
    await host.adapter.requested(6);
    await host.engine.waitForIdle();
    const sentAgain = await Listed.at(again, 0);

    const wake = await ChatWakesTests.wakeAsync(lead.bobs, new TurnWake("task-1", "npm run dev"));
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server is up.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isNotNull(sentAgain.wakeId);
    Assert.areEqual(2, (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t)).length);
    Assert.areEqual(6, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async wakesTheLeadOnceWithALaterReplyTheReportsOwnBackgroundTaskStartsWhileTheGroupItsSendStartedStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = [["Asked."], ["Starting the server."], ["Carol checked."], ["Thanks."]];
    const sends: Promise<MessageSendResult>[] = [];
    let bobs: ITurnListener | null = null;
    const woken: Promise<void>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob @Carol start", [bob, carol])));
      if (host.adapter.requests.length === 2)
        bobs = host.adapter.lastListener;
      await Promise.allSettled(sends);
    };
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[2]) {
        const wake = await ChatWakesTests.wakeAsync(bobs, new TurnWake("task-1", "npm run dev"));
        woken.push(wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server is up.", null, "w-1"))
          .finally(() => wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null))));
        ChangeSignal.notify();
      }
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask them", null, null, [], [alice.id]));
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    await Promise.all([...sends, ...woken]);

    const wakes = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.areEqual(1, woken.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("The server is up.") ?? false, wakes[0]?.details[0]?.text);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes("Carol checked.") ?? false, wakes[0]?.details[0]?.text);
    Assert.isFalse(wakes[0]?.details[0]?.text.includes("Starting the server.") ?? true, wakes[0]?.details[0]?.text);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  @TestData(true, "Carried on.", "Two background tasks")
  @TestData(false, "Two background tasks", "Asked.")
  public async wakesTheLeadOnceWithTheReplyToItsMessageOnlyWhenTheTurnTheReportsProviderStartsMeanwhilePrecedesThatReply(precedes: boolean, shown: string,
    hidden: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Server");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const sequence = await host.messages.nextSequenceAsync(second.id);
    await host.messages.insertAsync(new Message("cut", second.id, sequence, MessageAuthor.Provider, null, MessageStatus.Running, [], provenance, "t", "t", null,
      [], bob.id, bob.name));
    await host.engine.reconcileAsync();
    host.adapter.turnTexts = [["Asked."], ["Carried on."], ["Thanks."]];
    const sends: Promise<MessageSendResult>[] = [];
    const woken: Promise<void>[] = [];
    host.adapter.steps = [async () => {
      if (host.adapter.requests.length !== 2)
        return;
      const wake = await ChatWakesTests.wakeAsync(host.adapter.lastListener, new TurnWake(null, null, false, null, precedes));
      woken.push(wake.onDetailAsync(new TurnDetail(DetailKind.Text, "Two background tasks didn't finish.", null, "w-1"))
        .finally(() => wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null))));
    }];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        sends.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob carry on", [bob])));
      await Promise.allSettled(sends);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    await Promise.all([...sends, ...woken]);

    const replies = await ChatWakesTests.repliesAsync(host, second.id);
    const wakes = (await ChatWakesTests.chatAsync(host, first.id)).filter(t => ChatWakesTests.isWake(t));
    const [carried, unfinished] = precedes ? [replies[2], replies[1]] : [replies[1], replies[2]];
    Assert.areEqual(3, replies.length);
    Assert.areEqual(JSON.stringify([[MessageStatus.Interrupted, String.empty], [MessageStatus.Completed, "Carried on."], [MessageStatus.Completed,
      "Two background tasks didn't finish."]]), JSON.stringify([replies[0], carried, unfinished].flatMap(t => Object.isUndefined(t) ? []
      : [[t.status, ChatWakesTests.lastTextOf(t)]])));
    Assert.areEqual(carried?.id, unfinished?.inReplyTo);
    Assert.areEqual(`false,true,${String(!precedes)}`, [replies[0], carried, unfinished].map(t => String(t?.isAwaited)).join(","));
    Assert.areEqual(1, wakes.length);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes(shown) ?? false, wakes[0]?.details[0]?.text);
    Assert.isFalse(wakes[0]?.details[0]?.text.includes(hidden) ?? true, wakes[0]?.details[0]?.text);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async stopsWakingTheLeadAtTheTurnLimitWhenItsReportKeepsWakingItselfSinceEachLaterReplyCountsATurn(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, undefined, () => 6);
    const lead = await ChatWakesTests.leadWokenOnceAsync(host);
    host.adapter.turnTexts = [];

    for (let index = 0; index < 8; index++) {
      const wake = await ChatWakesTests.wakeAsync(lead.bobs, new TurnWake(`task-${index}`, "npm run watch"));
      await wake.onStartedAsync(new TurnStart(`native-${index}`, true, null));
      await wake.onDetailAsync(new TurnDetail(DetailKind.Text, `Change ${index}.`, null, `w-${index}`));
      wake.end(new TurnResult(TurnOutcome.Completed, `native-${index}`, new ObservedSettings("fake", null, null, null), null));
      await host.until("the lead's wakes to settle", async () => !/Waiting|Ready/u.test(await ChatWakesTests.statesAsync(host)));
      await host.engine.waitForIdle();
    }

    const wakes = (await ChatWakesTests.chatAsync(host, lead.first.id)).filter(t => ChatWakesTests.isWake(t));
    Assert.isTrue(wakes.length > 2 && wakes.length < 9, String(wakes.length));
    Assert.areEqual(Resources.formatChainTurnsStopped(6), wakes.at(-1)?.details[1]?.text);
    Assert.isFalse(wakes.slice(0, -1).some(t => t.details[1]?.text === Resources.formatChainTurnsStopped(6)));
    Assert.areEqual(2 + wakes.length - 1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsTheSenderAtOnceWhyAReplyToItsMessageFailedWhileItsNextMessageStillWaits(wakes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const told = Promise.withResolvers<void>();
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one", "@Bob two"], wakes, async request => {
      if (request.prompt.includes("@Bob one") && !request.prompt.includes("@Bob two")) {
        host.adapter.outcome = TurnOutcome.Failed;
        host.adapter.error = "Reached the limit of 400 steps.";
      }
      else
        await told.promise;
    });

    await host.until("the notice", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length === 1);
    await host.until("the second reply", async () => (await ChatWakesTests.repliesAsync(host, sent.second.id))[1]?.status === MessageStatus.Running);
    const [failed, waiting] = await ChatWakesTests.repliesAsync(host, sent.second.id);
    told.resolve();
    await host.adapter.requested(wakes ? 5 : 4);
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    const notice = (await ChatWakesTests.chatAsync(host, sent.first.id)).find(t => ChatWakesTests.isWake(t));
    const error = "Reached the limit of 400 steps";
    Assert.areEqual([`The work you sent to chat "Fixes" (${sent.second.id}) has ended.`, `@Bob's reply (message ${failed?.id}) failed: ${error}.`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n"), texts[0]);
    Assert.areEqual("Failed,Running", [failed, waiting].map(t => t?.status).join());
    Assert.isTrue(ChatWakesTests.repliesOf(notice).includes(`"ending":"failed: ${error}"`), ChatWakesTests.repliesOf(notice));
    Assert.areEqual(wakes ? 2 : 1, texts.length);
    Assert.areEqual(wakes ? 5 : 4, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async keepsTheResetsTimeBesideTheReasonItTellsTheSenderOfAReplyStoppedAtAUsageLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reset = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one"], false, request => {
      host.adapter.limits.set(request.provider?.id ?? String.empty, new UsageLimit(reset));
      return Promise.resolve();
    });

    await host.until("the notice", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length === 1);
    await host.engine.waitForIdle();

    const notice = (await ChatWakesTests.chatAsync(host, sent.first.id)).find(t => ChatWakesTests.isWake(t));
    const replies = JsonReader.fromValue(notice?.details[0]?.payload ?? null).readValue("wakeReplies");
    const reply = Array.isArray(replies) ? replies[0] ?? null : null;
    const reason = JsonReader.fromValue(reply).readString("reason");
    const time = Resources.formatSustainResetTime(reset, new Date());
    Assert.isTrue(reason.includes(time), reason);
    Assert.areEqual(reason.replace(time, `<${reset}>`), WrittenTime.rewrite(reason, WrittenTime.ofPayload(reply), t => `<${t.at}>`));
  }

  @TestMethod
  @TestData(false, false, "")
  @TestData(true, false, "false,true")
  @TestData(true, true, "false,true")
  public async tellsTheSenderOfAReplyThatMovedToAnotherAccountOnlyHowItEndedThere(wakes: boolean, asksBack: boolean, told: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const spare = await host.createProviderAsync("fake", "Spare");
    const gate = Promise.withResolvers<void>();
    let turns = 0;
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one"], wakes, async request => {
      turns += 1;
      host.adapter.limits.clear();
      if (turns > 1) {
        await gate.promise;
        if (asksBack)
          await host.engine.sendAsync(ChatWakesTests.from(request, sent.first.id, "@Alice half of it is done", [sent.alice], false));
        return;
      }
      const [bob] = (await host.teammates.listAsync()).filter(t => t.name === "Bob");
      await host.teammates.updateAsync(TeammateUpdateParams.of(String(bob?.id), { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
      host.adapter.limits.set(String(request.provider?.id), new UsageLimit(null));
    });
    await host.adapter.requested(3);
    const early = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    gate.resolve();
    await host.engine.waitForIdle();
    await host.until("the settled wakes", async () => await ChatWakesTests.statesAsync(host) === (asksBack ? "Delivered,Delivered" : "Delivered"));
    await host.engine.waitForIdle();
    const replies = await ChatWakesTests.repliesAsync(host, sent.second.id);
    const notices = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);

    Assert.areEqual(0, early.length);
    Assert.areEqual("Moved,Completed", replies.map(t => t.status).join());
    Assert.areEqual(told, notices.flatMap(t => replies.map(u => t.includes(u.id))).join());
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsTheSenderAtOnceOnlyOfTheReplyThatFailedWhenAnEarlierOneCompletedAndALaterOneRuns(wakes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const told = Promise.withResolvers<void>();
    const outcomes = [TurnOutcome.Completed, TurnOutcome.Failed, TurnOutcome.Completed];
    let turns = 0;
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one", "@Bob two", "@Bob three"], wakes, async () => {
      host.adapter.outcome = Listed.at(outcomes, turns);
      turns += 1;
      if (turns === 3)
        await told.promise;
    });

    await host.until("the notice", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length === 1);
    await host.until("the third reply", async () => (await ChatWakesTests.repliesAsync(host, sent.second.id))[2]?.status === MessageStatus.Running);
    const replies = await ChatWakesTests.repliesAsync(host, sent.second.id);
    const [notice] = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    told.resolve();
    await host.engine.waitForIdle();
    await host.until("the settled wakes", async () => await ChatWakesTests.statesAsync(host) === "Delivered,Delivered,Delivered");

    Assert.areEqual("Completed,Failed,Running", replies.map(t => t.status).join());
    Assert.areEqual("false,true,false", replies.map(t => notice?.includes(t.id)).join());
  }

  @TestMethod
  public async tellsTheSenderOfAFailedReplyThatNamesNoMessageItAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project), await host.createChatAsync(project, "Fixes")];
    const source = await ChatWakesTests.askDefault(host, first.id);
    const now = new Date().toISOString();
    await host.messages.insertAsync(new Message("r1", second.id, 0, MessageAuthor.Provider, null, MessageStatus.Failed, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), now, now, now));
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, source.id, second.id, ["r1"], "Waiting", null, 1, 2, true);

    await ChatWakesTests.askDefault(host, second.id);
    await host.until("the settled wake", async () => await ChatWakesTests.statesAsync(host) === "Delivered");
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, first.id);
    Assert.areEqual(1, texts.length);
    Assert.isTrue(texts[0]?.includes("(message r1) failed") ?? false, texts[0]);
  }

  @TestMethod
  @TestData(false, false, "was stopped by the person")
  @TestData(true, false, "was stopped by the person")
  @TestData(false, true, "was stopped by Carol")
  public async tellsTheSenderOnceOfAStopThatCancelsARunningReplyAndTheOnesWaitingBehindIt(wakes: boolean, isTeammate: boolean, words: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one", "@Bob two", `@Bob ${"long ".repeat(60)}`], wakes, ChatWakesTests.untilStoppedAsync);

    const holdOthers = host.adapter.holdTurn;
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", "Carol's role", (await host.providerOfAsync()).id, Harness.Provider, null, null));
    host.adapter.holdTurn = async (request, signal) => {
      if (request.instructions?.startsWith("Carol's role") === true)
        await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, { chatId: sent.second.id, senderToken: ChatWakesTests.tokenOf(request) }));
      else
        await holdOthers?.(request, signal);
    };
    if (isTeammate)
      await ChatWakesTests.ask(host, (await host.createChatAsync(await host.openProjectAsync())).id, carol);
    else
      await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, { chatId: sent.second.id }));
    await host.adapter.requested(isTeammate ? 4 : 3);
    await host.engine.waitForIdle();

    const [one, two, three] = await ChatWakesTests.repliesAsync(host, sent.second.id);
    const messages = await ChatWakesTests.chatAsync(host, sent.first.id);
    const cut = `@Bob ${"long ".repeat(60)}`.slice(0, 200);
    Assert.areEqual(JSON.stringify([[`The work you sent to chat "Fixes" (${sent.second.id}) has ended.`, `@Bob's reply (message ${one?.id}) ${words}.`,
      `@Bob's reply (message ${two?.id}) ${words} before it read the message "@Bob two".`,
      `@Bob's reply (message ${three?.id}) ${words} before it read the message "${cut}…".`,
      "Read a message whole with `teamrun_list_messages`."].join("\n\n")]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, sent.first.id)));
    const told = JsonReader.fromValue(messages.find(t => ChatWakesTests.isWake(t))?.details[0]?.payload).readObjectArray("wakeReplies").map(t => t.toJson());
    Assert.areEqual(1, new Set(told.map(t => t["stop"])).size);
    Assert.areEqual(JSON.stringify([["@Bob one", null], ["@Bob two", true], [`${cut}…`, true]].map(t => [isTeammate ? "Carol" : null, ...t])),
      JSON.stringify(told.map(t => [t["stoppedBy"], t["asked"], t["unread"] ?? null])));
    Assert.areEqual(isTeammate ? 4 : 3, host.adapter.requests.length);
    Assert.areEqual("Delivered,Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async tellsTheSenderAtOnceWhenOnlyItsWaitingMessagesReplyIsCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const done = Promise.withResolvers<void>();
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one", "@Bob two"], false, () => done.promise);
    const [running, waiting] = await ChatWakesTests.repliesAsync(host, sent.second.id);

    await host.engine.cancelAsync(new MessageIdParams(waiting?.id ?? String.empty));
    await host.adapter.requested(3);
    const during = (await host.messages.findAsync(running?.id ?? String.empty))?.status;
    done.resolve();
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    Assert.areEqual(MessageStatus.Running, during);
    Assert.areEqual(1, texts.length);
    Assert.isTrue(texts[0]?.includes(`@Bob's reply (message ${waiting?.id}) was stopped by the person before it read the message "@Bob two".`) ?? false, texts[0]);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheSenderAtOnceOfOneOfTheRepliesToAMessageThatFailedAndOfTheOthersOnceTheyEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const done = Promise.withResolvers<void>();
    const sent = await ChatWakesTests.sendToTwoAsync(host, TurnOutcome.Failed, done.promise);
    await host.until("the notice", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length === 1);
    await host.until("the running reply", async () => (await ChatWakesTests.repliesAsync(host, sent.second.id))[1]?.status === MessageStatus.Running);
    const [ann, rio] = await ChatWakesTests.repliesAsync(host, sent.second.id);
    done.resolve();
    await host.until("both turns", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length === 2);
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    const opening = `The work you sent to chat "Fixes" (${sent.second.id}) has ended.`;
    Assert.areEqual("Failed,Running", [ann, rio].map(t => t?.status).join());
    Assert.areEqual([opening, `@Ann's reply (message ${ann?.id}) failed: Out of disk.`,
      "The other replies to your message still run; another turn brings them once they end.", "Read a message whole with `teamrun_list_messages`."].join("\n\n"), texts[0]);
    Assert.areEqual("false,true", [ann, rio].map(t => texts[1]?.includes(t?.id ?? "none")).join());
    Assert.isFalse(texts[1]?.includes("still run") ?? true, texts[1]);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
  }

  @TestMethod
  public async tellsTheSenderOnceOfAStopThatCancelsOneOfTwoRepliesToAMessageAndAnotherMessagesWaitingReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const sent = await ChatWakesTests.sendToTwoAsync(host, TurnOutcome.Completed, null, "@Rio two");
    await host.until("the running reply", async () => (await ChatWakesTests.repliesAsync(host, sent.second.id))[1]?.status === MessageStatus.Running);
    await host.until("the waiting message", async () => (await ChatWakesTests.repliesAsync(host, sent.second.id)).length === 3);

    await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, { chatId: sent.second.id }));
    await host.until("the notice", async () => (await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length > 0);
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    const replies = await ChatWakesTests.repliesAsync(host, sent.second.id);
    const told = (await ChatWakesTests.chatAsync(host, sent.first.id)).filter(t => ChatWakesTests.isWake(t))
      .flatMap(t => JsonReader.fromValue(t.details[0]?.payload).readObjectArray("wakeReplies").map(u => u.toJson()));
    Assert.areEqual("Completed,Cancelled,Cancelled", replies.map(t => t.status).join());
    Assert.areEqual(1, texts.length);
    Assert.areEqual("true,true,true", replies.map(t => texts[0]?.includes(t.id)).join());
    Assert.isTrue(texts[0]?.includes("Looked.") ?? false, texts[0]);
    Assert.areEqual(1, new Set(told.map(t => t["stop"]).filter(t => !Object.isUndefined(t))).size);
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.isTrue(JSON.stringify(replies[0]?.toJson()).includes("\"replyTo\""));
  }

  @TestMethod
  public async tellsASenderThatDidNotAskToBeWokenOnlyOfTheLaterReplyThatFailsWhenTheReportsBackgroundTasksStartReplies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let bobs: ITurnListener | null = null;
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one"], false, () => {
      bobs = host.adapter.lastListener;
      return Promise.resolve();
    });
    await host.engine.waitForIdle();
    const states: string[] = [];
    for (const [index, outcome] of [TurnOutcome.Completed, TurnOutcome.Failed, TurnOutcome.Completed].entries()) {
      const wake = await ChatWakesTests.wakeAsync(bobs, new TurnWake(`task-${index}`, "npm test"));
      await wake.onStartedAsync(new TurnStart(`native-${index}`, true, null));
      wake.end(new TurnResult(outcome, `native-${index}`, new ObservedSettings("fake", null, null, null), outcome === TurnOutcome.Failed ? "The tests hang." : null));
      await host.engine.waitForIdle();
      await host.until("the settled wakes", async () => !/Waiting|Ready/u.test(await ChatWakesTests.statesAsync(host)));
      await host.engine.waitForIdle();
      states.push(String((await ChatWakesTests.wakeTextsAsync(host, sent.first.id)).length));
    }

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    const later = await ChatWakesTests.repliesAsync(host, sent.second.id);
    Assert.areEqual("0,1,1", states.join());
    Assert.isTrue(texts[0]?.includes(`@Bob's reply (message ${later[2]?.id}) failed: `) ?? false, texts[0]);
    Assert.isTrue(texts[0]?.includes("The tests hang.") ?? false, texts[0]);
    Assert.isFalse(later.some(t => t.isAwaited));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async saysATeammateStoppedAReplyWhenTheTurnThatAskedHasEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const sent = await ChatWakesTests.sendToBobAsync(host, ["@Bob one"], false, ChatWakesTests.untilStoppedAsync);

    await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, { chatId: sent.second.id, senderToken: "ended" }));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, sent.first.id);
    Assert.isTrue(texts[0]?.includes("was stopped by a teammate.") ?? false, texts[0]);
  }

  @TestMethod
  public async tellsTheManagerOnceWhenAReplyABackgroundTaskStartedFailsAndGoesBackToNoTeammatesMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tests");
    await ChatWakesTests.ask(host, chat.id, chain.rex);
    const rex = host.adapter.lastListener;

    await ChatWakesTests.endWakeAsync(host, rex, TurnOutcome.Completed);
    const quiet = (await ChatWakesTests.wakeTextsAsync(host, chain.annChat)).length;
    await ChatWakesTests.endWakeAsync(host, rex, TurnOutcome.Failed);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const failed = (await ChatWakesTests.repliesAsync(host, chat.id)).at(-1);
    Assert.areEqual(0, quiet);
    Assert.areEqual(JSON.stringify([[`A reply that a teammate you manage started with its own background work has ended in chat "Tests" (${chat.id}). No teammate waits for it, so TeamRun tells you.`,
      `@Rex's reply (message ${failed?.id}) failed: The tests hang.`, "Read a message whole with `teamrun_list_messages`."].join("\n\n")]),
      JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, chain.annChat)));
    Assert.areEqual(`${chain.ann.id}:Completed`, (await ChatWakesTests.repliesAsync(host, chain.annChat)).map(t => `${t.teammateId}:${t.status}`).join());
    Assert.areEqual(0, (await ChatWakesTests.wakeTextsAsync(host, chain.topChat)).length);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheManagerAlsoWhenTheReplyThatStartedTheTaskAnswersNoMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tests");
    const asked = await ChatWakesTests.ask(host, chat.id, chain.rex);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = json_set(json, '$.inReplyTo', NULL) WHERE id = ?", [asked.id]));

    await ChatWakesTests.endWakeAsync(host, host.adapter.lastListener, TurnOutcome.Failed);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.isNull((await host.messages.findAsync(asked.id))?.inReplyTo);
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, chain.annChat)).length);
  }

  @TestMethod
  public async tellsTheNextManagerWhenTheManagersTurnForSuchANoticeFailsToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tests");
    await ChatWakesTests.ask(host, chat.id, chain.rex);
    const rex = host.adapter.lastListener;
    host.adapter.holdTurn = request => {
      host.adapter.outcome = TurnOutcome.Failed;
      host.adapter.error = `${request.instructions?.slice(0, 3)} is out.`;
      return Promise.resolve();
    };

    await ChatWakesTests.endWakeAsync(host, rex, TurnOutcome.Failed);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const [ann, top] = [await ChatWakesTests.wakeTextsAsync(host, chain.annChat), await ChatWakesTests.wakeTextsAsync(host, chain.topChat)];
    Assert.areEqual("1,1", [ann, top].map(t => t.length).join());
    Assert.isTrue(ann[0]?.includes("failed: The tests hang.") ?? false, ann[0]);
    Assert.isTrue(top[0]?.includes("failed: Ann is out.") ?? false, top[0]);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheManagerInTheOrganizationTheChatIsPlacedInWhenTheTeammateHasTwoManagers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const lab = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Lab", null));
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    await host.organization.placeAsync(new TeammatePlaceParams(lab.id, chain.rex.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, chain.rio.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, chain.rex.id, OrganizationParent.teammate(chain.rio.id), 0));
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tests");
    await host.engine.placeChatAsync(new ChatPlaceParams(chat.id, new ChatPlace(studio.id, OrganizationParent.teammate(chain.rio.id))));
    await ChatWakesTests.ask(host, chat.id, chain.rex);

    await ChatWakesTests.endWakeAsync(host, host.adapter.lastListener, TurnOutcome.Failed);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const rios = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, chain.rio.id));
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, rios.id)).length);
    Assert.areEqual(0, (await ChatWakesTests.wakeTextsAsync(host, chain.annChat)).length);
  }

  @TestMethod
  public async tellsABusyManagerOfTwoSuchRepliesOfOneChatInOneTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tests");
    await ChatWakesTests.ask(host, chat.id, chain.rex);
    const rex = host.adapter.lastListener;
    const planned = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => planned.promise;
    await host.engine.sendAsync(new MessageSendParams(chain.annChat, "Plan", null, null, [], [], chain.ann.id));
    await host.adapter.requested(2);

    for (const [index, states] of ["Ready", "Ready,Ready"].entries()) {
      const wake = await ChatWakesTests.wakeAsync(rex, new TurnWake(`task-${index}`, "npm test"));
      await wake.onStartedAsync(new TurnStart(`native-${index}`, true, null));
      wake.end(new TurnResult(TurnOutcome.Failed, `native-${index}`, new ObservedSettings("fake", null, null, null), `Test ${index} hangs.`));
      await host.until("the waiting notice", async () => await ChatWakesTests.statesAsync(host) === states);
    }
    planned.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const texts = await ChatWakesTests.wakeTextsAsync(host, chain.annChat);
    Assert.areEqual(1, texts.length);
    Assert.areEqual("true,true", ["Test 0 hangs.", "Test 1 hangs."].map(t => texts[0]?.includes(t)).join());
    Assert.areEqual("Delivered,Delivered", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async opensTheManagersChatForSuchANoticeWhenItHasNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [ann, rex] = await ChatWakesTests.teamAsync(host, "Ann", "Rex");
    Assert.isDefined(ann);
    Assert.isDefined(rex);
    const organization = Resources.defaultOrganizationId;
    await host.organization.placeAsync(new TeammatePlaceParams(organization, ann.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organization, rex.id, OrganizationParent.teammate(ann.id), 0));
    await ChatWakesTests.ask(host, (await host.createChatAsync(await host.openProjectAsync())).id, rex);
    const before = host.listener.events.filter(t => t.name === EventName.StateInvalidated).length;

    await ChatWakesTests.endWakeAsync(host, host.adapter.lastListener, TurnOutcome.Failed);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const after = host.listener.events.filter(t => t.name === EventName.StateInvalidated).length;

    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(organization, ann.id));
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, chat.id)).length);
    Assert.areEqual(1, after - before);
  }

  @TestMethod
  @TestData(true, false)
  @TestData(false, false)
  @TestData(false, true)
  public async tellsNoTeammateWhenAReplyToThePersonFailsOrNoOneManagesTheTeammate(isTeammate: boolean, isTask: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const chat = await host.createChatAsync(await host.openProjectAsync());
    host.adapter.outcome = isTask ? TurnOutcome.Completed : TurnOutcome.Failed;
    host.adapter.error = isTask ? null : "Out of disk";
    await (isTeammate ? ChatWakesTests.ask(host, chat.id, chain.rex) : ChatWakesTests.askDefault(host, chat.id));
    if (isTask)
      await ChatWakesTests.endWakeAsync(host, host.adapter.lastListener, TurnOutcome.Failed);

    Assert.areEqual(MessageStatus.Failed, (await ChatWakesTests.repliesAsync(host, chat.id)).at(-1)?.status);
    Assert.areEqual(String.empty, await ChatWakesTests.statesAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheSenderWhenTheTurnThatANoticeStartedForItsReportFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chain = await ChatWakesTests.chainAsync(host);
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann, false)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex, false)]]
    ]));
    host.adapter.holdTurn = request => {
      const step = host.adapter.requests.length;
      host.adapter.outcome = step === 3 || step === 4 ? TurnOutcome.Failed : TurnOutcome.Completed;
      host.adapter.error = step === 3 || step === 4 ? `${request.instructions?.slice(0, 3)} is out.` : null;
      return Promise.resolve();
    };

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();
    await Promise.all(sends);

    const [ann, top] = [await ChatWakesTests.wakeTextsAsync(host, chain.annChat), await ChatWakesTests.wakeTextsAsync(host, chain.topChat)];
    Assert.areEqual("1,1", [ann, top].map(t => t.length).join());
    Assert.isTrue(ann[0]?.includes("failed: Rex is out.") ?? false, ann[0]);
    Assert.isTrue(top[0]?.startsWith("The work you sent to chat ") === true && top[0].includes("failed: Ann is out."), top[0]);
    Assert.areEqual(5, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsASenderThatDidNotAskToBeWokenThatARestartCutItsReplyOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project), await host.createChatAsync(project, "Fixes")];
    const now = new Date().toISOString();
    await host.messages.insertAsync(new Message("r1", second.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), now, now, null));
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, "m1", second.id, ["r1"], "Waiting", null, null, 2, true);

    await host.engine.reconcileAsync();

    Assert.areEqual(MessageStatus.Interrupted, (await host.messages.findAsync("r1"))?.status);
    Assert.areEqual(JSON.stringify([Resources.formatWakeLost("Fixes", second.id)]), JSON.stringify(await ChatWakesTests.wakeTextsAsync(host, first.id)));
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async stopsAChainOfNoticesAndNewSendsBetweenTwoTeammatesAtTheTurnLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 100, undefined, null, true, undefined, undefined, () => 6);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.error = "Refused.";
    host.adapter.holdTurn = async request => {
      const isAlice = request.instructions?.startsWith("Alice's role") === true;
      host.adapter.outcome = isAlice ? TurnOutcome.Completed : TurnOutcome.Failed;
      if (isAlice)
        await host.engine.sendAsync(ChatWakesTests.from(request, second.id, "@Bob again", [bob], false));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.until("the turn limit's note", async () => (await ChatWakesTests.chatAsync(host, first.id))
      .some(t => t.details.some(u => u.text === Resources.formatChainTurnsStopped(6))));
    await host.engine.waitForIdle();

    Assert.areEqual(6, host.adapter.requests.length);
    Assert.areEqual(3, (await ChatWakesTests.wakeTextsAsync(host, first.id)).length);
  }

  @TestMethod
  public async settlesTheWatchOfASenderThatDidNotAskSilentlyAfterTheWatchedChatsDeleteOrARestartThatLostNoReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second, third] = [await host.createChatAsync(project), await host.createChatAsync(project), await host.createChatAsync(project)];
    await ChatWakesTests.insertAsync(host, "w1", "Reply", first.id, "m1", second.id, ["r1"], "Waiting", null, null, 2, true);
    await ChatWakesTests.insertAsync(host, "w2", "Reply", first.id, "m1", third.id, ["r2"], "Waiting", null, null, 2, true);

    await host.chats.deleteAsync(new ChatIdParams(second.id));
    await host.engine.forgetAsync([second.id]);
    const deleted = await ChatWakesTests.statesAsync(host);
    await host.engine.reconcileAsync();

    Assert.areEqual("Undeliverable,Waiting", deleted);
    Assert.areEqual("Undeliverable,Undeliverable", await ChatWakesTests.statesAsync(host));
    Assert.areEqual(0, (await ChatWakesTests.chatAsync(host, first.id)).length);
  }

  @TestMethod
  public async settlesTheWatchOfASenderThatDidNotAskSilentlyOnceTheChainBelowStopsAtTheTurnLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, undefined, () => 3);
    const chain = await ChatWakesTests.chainAsync(host);
    host.adapter.turnTexts = [["Passed to Ann."], ["Sent to Rex."], ["Done."]];
    const sends = ChatWakesTests.script(host, new Map([
      [1, [new ChainSend(chain.annChat, "@Ann please ship the release", chain.ann, false)]],
      [2, [new ChainSend(chain.rexChat, "@Rex please run the tests", chain.rex)]]
    ]));

    await host.engine.sendAsync(new MessageSendParams(chain.topChat, "Ship the release", null, null, [], [], chain.tom.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    await Promise.all(sends);
    await host.until("the settled wakes", async () => await ChatWakesTests.statesAsync(host) === "Delivered,Undeliverable");

    Assert.areEqual(0, (await ChatWakesTests.wakeTextsAsync(host, chain.topChat)).length);
    Assert.areEqual(1, (await ChatWakesTests.wakeTextsAsync(host, chain.annChat)).length);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  private static async endWakeAsync(host: CoreHost, listener: ITurnListener | null, outcome: TurnOutcome): Promise<void> {
    const id = `native-${host.adapter.requests.length}-${outcome}`;
    const wake = await ChatWakesTests.wakeAsync(listener, new TurnWake(id, "npm test"));
    await wake.onStartedAsync(new TurnStart(id, true, null));
    wake.end(new TurnResult(outcome, id, new ObservedSettings("fake", null, null, null), outcome === TurnOutcome.Failed ? "The tests hang." : null));
    await host.engine.waitForIdle();
  }

  private static untilStoppedAsync(_request: TurnRequest, signal: AbortSignal): Promise<void> {
    if (signal.aborted)
      return Promise.resolve();

    return new Promise(resolve => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
  }

  private static async sendToTwoAsync(host: CoreHost, first: TurnOutcome, held: Promise<void> | null, later: string | null = null): Promise<WokenLead> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const [plan, fixes] = [await host.createChatAsync(project, "Release plan"), await host.createChatAsync(project, "Fixes")];
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Ann", "Rio");
    const [alice, ann, rio] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = [["Asked."], ["Looked."]];
    host.adapter.holdTurn = async (request, signal) => {
      const isAnn = request.instructions?.startsWith("Ann's role") === true;
      host.adapter.outcome = isAnn ? first : TurnOutcome.Completed;
      host.adapter.error = isAnn && first === TurnOutcome.Failed ? "Out of disk" : null;
      if (request.instructions?.startsWith("Rio's role") === true)
        await (held ?? ChatWakesTests.untilStoppedAsync(request, signal));
      else if (host.adapter.requests.length === 1) {
        await host.engine.sendAsync(ChatWakesTests.from(request, fixes.id, "@Ann @Rio one", [ann, rio]));
        if (!Object.isNull(later))
          await host.engine.sendAsync(ChatWakesTests.from(request, fixes.id, later, [rio], false));
      }
    };
    await host.engine.sendAsync(new MessageSendParams(plan.id, "@Alice ask them", null, null, [], [alice.id]));
    return new WokenLead(plan, fixes, alice, rio);
  }

  private static async sendToBobAsync(host: CoreHost, texts: readonly string[], wakes: boolean,
    holdBob: (request: TurnRequest, signal: AbortSignal) => Promise<void>): Promise<WokenLead> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.holdTurn = async (request, signal) => {
      host.adapter.outcome = TurnOutcome.Completed;
      host.adapter.error = null;
      if (request.instructions?.startsWith("Bob's role") === true)
        await holdBob(request, signal);
      else if (host.adapter.requests.length === 1)
        for (const text of texts)
          await host.engine.sendAsync(ChatWakesTests.from(request, second.id, text, [bob], wakes));
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.until("the sent messages", async () => (await ChatWakesTests.repliesAsync(host, second.id)).length === texts.length
      && (await ChatWakesTests.repliesAsync(host, first.id))[0]?.status === MessageStatus.Completed);
    return new WokenLead(first, second, alice, bob);
  }

  private static async leadWokenOnceAsync(host: CoreHost): Promise<WokenLead> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Server");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Starting the server."], ["Thanks."], ["Good."]];
    const lead = new WokenLead(first, second, alice, bob);
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id, "@Bob start the server", [bob])));
      if (host.adapter.requests.length === 2)
        lead.bobs = host.adapter.lastListener;
      await Promise.allSettled(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    await crossed[0];
    Assert.areEqual("Delivered", await ChatWakesTests.statesAsync(host));
    return lead;
  }

  private static async chainAsync(host: CoreHost): Promise<Chain> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [tom, ann, rex, rio] = await ChatWakesTests.teamAsync(host, "Tom", "Ann", "Rex", "Rio");
    if (Object.isUndefined(tom) || Object.isUndefined(ann) || Object.isUndefined(rex) || Object.isUndefined(rio))
      throw new Error("The team wasn't made.");
    const organization = Resources.defaultOrganizationId;
    await host.organization.placeAsync(new TeammatePlaceParams(organization, tom.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organization, ann.id, OrganizationParent.teammate(tom.id), 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organization, rex.id, OrganizationParent.teammate(ann.id), 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organization, rio.id, OrganizationParent.teammate(ann.id), 1));
    const chatOf = async (manager: Teammate, report: Teammate): Promise<string> =>
      String((await host.engine.openReportChatAsync(new OrganizationReportParams(manager.id, report.id)))["chatId"]);
    return new Chain(tom, ann, rex, rio, (await host.engine.openOrganizationChatAsync(new OrganizationChat(organization, tom.id))).id,
      await chatOf(tom, ann), await chatOf(ann, rex), await chatOf(ann, rio));
  }

  private static script(host: CoreHost, steps: ReadonlyMap<number, readonly ChainSend[]>, outcomes: ReadonlyMap<number, TurnOutcome> = new Map()): Promise<MessageSendResult>[] {
    const sends: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      const step = host.adapter.requests.length;
      const request = host.adapter.requests.at(-1);
      host.adapter.outcome = outcomes.get(step) ?? host.adapter.outcome;
      const planned = steps.get(step);
      if (Object.isUndefined(request) || Object.isUndefined(planned))
        return;
      const sent = planned.map(t => host.engine.sendAsync(ChatWakesTests.from(request, t.chatId, t.text, [t.teammate], t.wakes)));
      sends.push(...sent);
      await Promise.allSettled(sent);
    };
    return sends;
  }

  private static async assertWokenOnceAfterTheLastTurnAsync(host: CoreHost, chain: Chain, last: string, earlier: string): Promise<void> {
    const wakes = (await ChatWakesTests.chatAsync(host, chain.topChat)).filter(t => ChatWakesTests.isWake(t));
    const ann = await ChatWakesTests.repliesAsync(host, chain.annChat);
    Assert.areEqual(JSON.stringify(["Passed to Ann.", "Thanks."]), JSON.stringify((await ChatWakesTests.repliesAsync(host, chain.topChat))
      .map(t => ChatWakesTests.lastTextOf(t))));
    Assert.areEqual(3, ann.length);
    Assert.areEqual(1, wakes.length);
    Assert.isTrue((wakes[0]?.createdAt ?? String.empty) >= (ann.at(-1)?.endedAt ?? "~"), `${wakes[0]?.createdAt} ${ann.at(-1)?.endedAt}`);
    Assert.isTrue(wakes[0]?.details[0]?.text.includes(last) ?? false, wakes[0]?.details[0]?.text);
    Assert.isFalse(wakes[0]?.details[0]?.text.includes(earlier) ?? true, wakes[0]?.details[0]?.text);
    Assert.areEqual(7, host.adapter.requests.length);
  }

  private static async repliesAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return (await ChatWakesTests.chatAsync(host, chatId)).filter(t => t.author === MessageAuthor.Provider);
  }

  private static isWake(message: Message | undefined): boolean {
    return JSON.stringify(message?.details[0]?.payload ?? null).startsWith('{"source":"chatWake"');
  }

  private static repliesOf(message: Message | undefined): string {
    const payload = JSON.stringify(message?.details[0]?.payload ?? null);
    return payload.slice(Math.max(0, payload.indexOf('"wakeReplies":[') + '"wakeReplies":['.length));
  }

  private static lastTextOf(message: Message): string {
    return message.details.filter(t => t.kind === DetailKind.Text).at(-1)?.text ?? String.empty;
  }

  private static turnOf(host: CoreHost, asked: string): TurnRequest {
    const request = host.adapter.requests.find(t => t.prompt.includes(asked));
    Assert.isDefined(request);
    return request;
  }

  private static agent(status: SubAgentStatus, id: string = "agent-1"): TurnDetail {
    return new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent(id, null, "Explore", null, status, true).toJson(), id);
  }

  private static async compactAsync(listener: ITurnListener | null): Promise<WakeTurn> {
    const compaction = await ChatWakesTests.wakeAsync(listener, new TurnWake(null, null, true));
    await compaction.onStartedAsync(new TurnStart("native-compaction", true, null));
    compaction.end(new TurnResult(TurnOutcome.Completed, "native-compaction", new ObservedSettings("fake", null, null, null), null));
    return compaction;
  }

  private static async askedAsync(host: CoreHost, agents: ReadonlyMap<string, readonly string[]>,
    texts: readonly (readonly string[])[]): Promise<AskedReplies> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const [alice, ...asked] = await ChatWakesTests.teamAsync(host, "Alice", ...agents.keys());
    Assert.isDefined(alice);
    host.adapter.turnTexts = texts.map(t => [...t]);
    const crossed: Promise<MessageSendResult>[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.afterDetails = async () => {
      const step = host.adapter.requests.length;
      if (step === 1)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, 0), second.id,
          `${asked.map(t => `@${t.name}`).join(" ")} check the parser`, asked)));
      else if (listeners.length < asked.length && !Object.isNull(host.adapter.lastListener)) {
        const listener = host.adapter.lastListener;
        for (const id of Listed.at([...agents.values()], listeners.length))
          await listener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running, id));
        listeners.push(listener);
      }
      await Promise.allSettled(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask them", null, null, [], [alice.id]));
    await host.adapter.requested(asked.length + 1);
    await host.engine.waitForIdle();
    for (const [index, ids] of [...agents.values()].entries())
      for (const id of ids) {
        Listed.at(listeners, index).onWakeOwed?.(id);
        await Listed.at(listeners, index).onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed, id));
      }
    await host.engine.waitForIdle();
    return new AskedReplies(first, listeners);
  }

  private static async owingAsync(host: CoreHost, isAnother: boolean, texts: readonly (readonly string[])[]): Promise<OwingReplies> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await ChatWakesTests.teamAsync(host, "Alice", "Bob", "Carol");
    const [alice, bob, carol] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2)];
    host.adapter.turnTexts = texts.map(t => [...t]);
    const crossed: Promise<MessageSendResult>[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.afterDetails = async () => {
      const step = host.adapter.requests.length;
      if (step === 1 || step === 3)
        crossed.push(host.engine.sendAsync(ChatWakesTests.from(Listed.at(host.adapter.requests, step - 1), second.id, "@Carol check the parser", [carol])));
      else if ((step === 2 || step === 4) && !Object.isNull(host.adapter.lastListener)) {
        listeners.push(host.adapter.lastListener);
        if (step === 2)
          await host.adapter.lastListener.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Running));
      }
      await Promise.allSettled(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Carol", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const earlier = Listed.at(listeners, 0);
    earlier.onWakeOwed?.("agent-1");
    await earlier.onDetailAsync(ChatWakesTests.agent(SubAgentStatus.Completed));
    const next = isAnother ? bob : alice;
    await host.engine.sendAsync(new MessageSendParams(first.id, `@${next.name} ask Carol`, null, null, [], [next.id]));
    await host.adapter.requested(5);
    await host.engine.waitForIdle();
    return new OwingReplies(first, earlier, Listed.at(listeners, 1));
  }

  private static async answerAsync(listener: ITurnListener, wake: TurnWake, text: string): Promise<WakeTurn> {
    const turn = await ChatWakesTests.wakeAsync(listener, wake);
    await turn.onDetailAsync(new TurnDetail(DetailKind.Text, text, null, "w-1"));
    turn.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    return turn;
  }

  private static async wokenAsync(host: CoreHost, chatId: string): Promise<string> {
    const messages = await ChatWakesTests.chatAsync(host, chatId);
    return messages.filter(t => ChatWakesTests.isWake(t)).map(t => `${messages.find(u => u.inReplyTo === t.id)?.teammateName}:`
      + ["I started an agent.", "Status is fine.", "The tests pass.", "The parser is fixed.", "Both are done."]
        .filter(u => t.details[0]?.text.includes(u)).join()).join("|");
  }

  private static async wakeAsync(listener: ITurnListener | null, wake: TurnWake): Promise<WakeTurn> {
    Assert.isNotNull(listener);
    const turn = await listener.onWakeAsync(wake);
    Assert.isNotNull(turn);
    return turn;
  }

  private static payloadString(message: Message, field: string): string {
    return JsonReader.fromValue(Listed.at(message.details, 0).payload).readString(field);
  }

  private static from(request: TurnRequest, targetId: string, text: string, mentioned: readonly Teammate[], wake: boolean = true): MessageSendParams {
    return new MessageSendParams(targetId, text, null, null, [], mentioned.map(t => t.id), null, SenderEnvironment.read(request.environment), wake);
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async ask(host: CoreHost, chatId: string, teammate: Teammate): Promise<Message> {
    const sent = await host.engine.sendAsync(new MessageSendParams(chatId, `@${teammate.name} ask`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
    return Listed.at(sent.replies, 0);
  }

  private static async askDefault(host: CoreHost, chatId: string): Promise<Message> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    return Listed.at(sent.replies, 0);
  }

  private static async insertAsync(host: CoreHost, id: string, kind: string, chatId: string, sourceMessageId: string, watchedChatId: string,
    watchedIds: readonly string[], state: string, text: string | null, hop: number | null, turns: number | null = null, quiet: boolean = false): Promise<void> {
    const json = { id, kind, chatId, sourceMessageId, watchedChatId, watchedIds, state, text, hop, createdAt: "t", turns, quiet };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      [id, chatId, state, JSON.stringify(json)]));
  }

  private static async insertEndedAsync(host: CoreHost, id: string, kind: "Command" | "SubAgent", source: Message, place: number, turns: number = 1,
    sourceId: string = source.id, starters: JsonObject = {}, recipientId: string | null = null): Promise<JsonObject> {
    const view = { kind: kind === "Command" ? "command" : "subAgent", name: id, ending: "exited with code 0", text: `${id} passed`, ...starters };
    const json = { id, kind, chatId: source.chatId, sourceMessageId: sourceId, watchedChatId: source.chatId, watchedIds: [`run-${id}`], state: "Ready",
      text: `${id} ended.`, hop: 1, createdAt: "t", turns, place, view, recipientId };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, 'Ready', ?, 't')",
      [id, source.chatId, JSON.stringify(json)]));
    return view;
  }

  private static async wakeTextsAsync(host: CoreHost, chatId: string): Promise<readonly string[]> {
    return (await ChatWakesTests.chatAsync(host, chatId)).filter(t => ChatWakesTests.isWake(t)).map(t => t.details[0]?.text ?? String.empty);
  }

  private static async archiveAsync(host: CoreHost, chatId: string): Promise<void> {
    await host.chats.archiveAsync(chatId);
    await host.context.database.connection.executeAsync(
      new SqlQuery("UPDATE chats SET json = json_set(json, '$.archive.seenAt', '2026-01-01T00:00:00.000Z') WHERE id = ?", [chatId]));
  }

  private static tokenOf(request: TurnRequest): string {
    const token = SenderEnvironment.read(request.environment);
    Assert.isNotNull(token);
    return token;
  }

  private static async statesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join(",");
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }
}

class ChainSend {
  public readonly chatId: string;
  public readonly text: string;
  public readonly teammate: Teammate;
  public readonly wakes: boolean;

  public constructor(chatId: string, text: string, teammate: Teammate, wakes: boolean = true) {
    this.chatId = chatId;
    this.text = text;
    this.teammate = teammate;
    this.wakes = wakes;
  }
}

class Chain {
  public readonly tom: Teammate;
  public readonly ann: Teammate;
  public readonly rex: Teammate;
  public readonly rio: Teammate;
  public readonly topChat: string;
  public readonly annChat: string;
  public readonly rexChat: string;
  public readonly rioChat: string;

  public constructor(tom: Teammate, ann: Teammate, rex: Teammate, rio: Teammate, topChat: string, annChat: string, rexChat: string, rioChat: string) {
    this.tom = tom;
    this.ann = ann;
    this.rex = rex;
    this.rio = rio;
    this.topChat = topChat;
    this.annChat = annChat;
    this.rexChat = rexChat;
    this.rioChat = rioChat;
  }
}

class WokenLead {
  public readonly first: Chat;
  public readonly second: Chat;
  public readonly alice: Teammate;
  public readonly bob: Teammate;
  public bobs: ITurnListener | null = null;

  public constructor(first: Chat, second: Chat, alice: Teammate, bob: Teammate) {
    this.first = first;
    this.second = second;
    this.alice = alice;
    this.bob = bob;
  }
}

class OwingReplies {
  public readonly first: Chat;
  public readonly earlier: ITurnListener;
  public readonly later: ITurnListener;

  public constructor(first: Chat, earlier: ITurnListener, later: ITurnListener) {
    this.first = first;
    this.earlier = earlier;
    this.later = later;
  }
}

class AskedReplies {
  public readonly first: Chat;
  public readonly listeners: readonly ITurnListener[];

  public constructor(first: Chat, listeners: readonly ITurnListener[]) {
    this.first = first;
    this.listeners = listeners;
  }
}
