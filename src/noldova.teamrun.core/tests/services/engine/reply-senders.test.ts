/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, type ITurnListener, ReminderReport, Resources, TaskStart, TurnDetail, TurnOutcome, TurnReminder, TurnResult, TurnWake } from "@noldova/teamrun.core";
import { CommandStartParams, DetailKind, type Message, MessageSendParams, MessageStatus, ObservedSettings, SenderEnvironment, SubAgentStartParams } from "@noldova/teamrun.protocol";

import { AskedAcross } from "../../fixtures/asked-across.fixture.js";
import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { SteeredChat } from "../../fixtures/steered-chat.fixture.js";
import { WokenAcross } from "../../fixtures/woken-across.fixture.js";

@TestClass
export class ReplySendersTests {
  private static readonly minute: number = 60_000;
  private static readonly line: string = "@Alice the tests pass.";

  @TestMethod
  public async tellsATeammateItsCommandWokeThatItsLineForTheSenderReachedNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests")));
    across.sayNext(ReplySendersTests.line, "Nothing needs to arrive.");

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(4);

    await ReplySendersTests.assertToldAsync(across, 1, "Alice");
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.isTrue(Listed.at(await across.noticesAsync(), 0).includes(`@Alice is in chat ${across.asking.id}.`));
  }

  @TestMethod
  public async tellsATeammateItsSubAgentWokeThatItsLineForTheSenderReachedNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const helping = Promise.withResolvers<void>();
    await across.askAsync(across.alice, across.asking, token => {
      host.adapter.holdTurn = request => request.prompt === "Run the tests." ? helping.promise : Promise.resolve();
      return host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Tests", "Run the tests."));
    });
    await host.adapter.requested(3);
    across.sayNext(ReplySendersTests.line, "Nothing needs to arrive.");

    helping.resolve();
    await across.endedAsync(5);

    await ReplySendersTests.assertToldAsync(across, 1, "Alice");
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async tellsATeammateItsReminderWokeWhoAskedInTheReplyThatSetItAlsoAfterALaterReply(byProvider: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const set = await across.askAsync(across.alice, across.asking);
    await ReplySendersTests.remindAsync(host, set);
    across.sayNext("Hello.");
    const later = await across.tellAsync("@Bob hello", across.bob);
    await ReplySendersTests.remindAsync(host, later);

    if (byProvider) {
      across.sayNext("Nothing needs to arrive.");
      host.timer.advance(10 * ReplySendersTests.minute);
      await across.wakeAsync(ReplySendersTests.listenerOf(host), new TurnWake(null, null), ReplySendersTests.line);
    }
    else {
      across.sayNext(ReplySendersTests.line, "Nothing needs to arrive.");
      await ReplySendersTests.waitsAsync(host);
      host.timer.advance(60 * ReplySendersTests.minute);
    }
    await across.endedAsync(byProvider ? 4 : 5);

    await ReplySendersTests.assertToldAsync(across, 1, "Alice");
    await host.engine.shutdown();
  }

  @TestMethod
  public async tellsATeammateItsProvidersTaskWokeWhoAskedInTheReplyThatStartedItAndInTheLastOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const starting = await across.askAsync(across.alice, across.asking, () => ReplySendersTests.listenerOf(host).onTaskStartedAsync(new TaskStart("task-1", "npm test", () => Promise.resolve())));
    const last = await across.askAsync(across.carol, across.third);
    across.sayNext("Nothing needs to arrive.");

    await across.wakeAsync(ReplySendersTests.listenerOf(host), new TurnWake("task-1", "npm test"), "@Alice the tests pass.\n@Carol hello.");
    await across.endedAsync(5);

    const woken = Listed.at(await across.bobsAsync(), 2);
    Assert.areEqual(1, await across.tasksAsync());
    Assert.areEqual(JSON.stringify([last.id, { source: "wake", taskId: "task-1", command: "npm test", startedByIds: [last.id, starting.id], ownerIds: [starting.id] }]),
      JSON.stringify([woken.inReplyTo, woken.details[0]?.payload]));
    await ReplySendersTests.assertToldAsync(across, 1, "Alice and Carol");
  }

  @TestMethod
  public async tellsOnceOfBothSendersWhoseWorkEndedTogether(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
    await across.askAsync(across.carol, across.third, async token => {
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm run lint", "Lint"));
      across.sayNext("@Alice the tests pass.\n@Carol the check passes.", "Nothing needs to arrive.");
      for (const command of host.commands.started)
        command.end(0);
    });
    await across.endedAsync(6);

    await ReplySendersTests.assertToldAsync(across, 1, "Alice and Carol");
    const wake = Listed.at((await across.answersAsync()).filter(t => ReplySendersTests.startersIn(t).length > 0), 0);
    Assert.areEqual((await across.bobsAsync()).slice(0, 2).map(t => t.id).join(), ReplySendersTests.startersIn(wake).join());
    const [notice] = await across.noticesAsync();
    Assert.isTrue(notice?.includes(`@Alice is in chat ${across.asking.id}, @Carol is in chat ${across.third.id}.`) === true, notice);
  }

  @TestMethod
  public async tellsNothingWhenTheSenderAskedToBeWokenByTheAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")), true);
    across.sayNext(ReplySendersTests.line, "Thanks.");

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(4);

    await ReplySendersTests.assertToldAsync(across, 0, String.empty);
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes(ReplySendersTests.line), Listed.at(host.adapter.requests, 3).prompt);
  }

  @TestMethod
  public async letsATeammateThatSentNothingJoinFromAWokenTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
    across.sayNext("@Carol the tests pass.", "Good.");

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(4);

    Assert.areEqual("Carol", await across.othersAsync());
    Assert.areEqual(String.empty, (await across.noticesAsync()).join());
  }

  @TestMethod
  public async startsATeammateOfTheSameChatThatAskedThereWhenTheWokenTurnHasALineForThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.answering, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
    const before = await ReplySendersTests.repliesOfAliceAsync(across);
    across.sayNext(ReplySendersTests.line, "Good.");

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(4);

    Assert.areEqual("1 2", `${before} ${await ReplySendersTests.repliesOfAliceAsync(across)}`);
    Assert.areEqual(String.empty, (await across.noticesAsync()).join());
  }

  @TestMethod
  public async readsNoMessageOfTheSenderFromBeforeTheOneTheWorkBelongsTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const earlier = await across.askAsync(across.alice, across.asking);
    const asked = await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
    across.sayNext(ReplySendersTests.line, "Nothing needs to arrive.");
    const read: string[] = [];
    const find = host.messages.findAsync.bind(host.messages);
    host.messages.findAsync = (messageId, transaction) => {
      read.push(messageId);
      return find(messageId, transaction);
    };

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(6);

    await ReplySendersTests.assertToldAsync(across, 1, "Alice");
    Assert.areEqual("true false", [asked, earlier].map(t => String(read.includes(String(t.inReplyTo)))).join(" "));
  }

  @TestMethod
  public async letsTheSenderJoinOnceThePersonNamedThemInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    await across.askAsync(across.alice, across.asking, token => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
    across.sayNext("Hello.");
    await across.tellAsync("@Alice look at this chat too", across.alice);
    across.sayNext(ReplySendersTests.line, "Good.");

    Listed.at(host.commands.started, 0).end(0);
    await across.endedAsync(5);

    Assert.areEqual("Alice", await across.othersAsync());
    Assert.areEqual(2, await ReplySendersTests.repliesOfAliceAsync(across));
    Assert.areEqual(String.empty, (await across.noticesAsync()).join());
  }

  @TestMethod
  public async knowsTheSenderOfAMessageThatTheReplyWhichStartedTheWorkTookIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "Looking.");
    asked.steersCarol = true;
    await asked.runAsync();
    const before = host.adapter.requests.length;
    host.adapter.holdTurn = null;
    host.adapter.turnTexts = [...host.adapter.requests.map(() => []), ["Nothing needs to arrive."]];

    const across = WokenAcross.of(host, asked);
    await across.wakeAsync(ReplySendersTests.listenerOf(host), new TurnWake(null, null), "@Carol it is in.");
    await across.endedAsync(before + 1);

    await ReplySendersTests.assertToldAsync(across, 1, "Carol");
  }

  @TestMethod
  public async knowsTheSenderOfAnUrgentMessageThatWaitedBehindThePersonsAndWasTakenInByTheReplyToIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.turnTexts = [["Working."], ["Hello."], ["Looking."], ["@Bob it is in."], ["Nothing needs to arrive."]];
    const [releaseBob, release, releasePerson] = [chat.hold("s"), chat.hold("a"), chat.hold("p")];
    await host.engine.sendAsync(new MessageSendParams(chat.other.id, "@Bob #s", null, null, [], [chat.bob.id]));
    await chat.startedAsync("s");
    await chat.startAsync("a");
    await chat.sendUrgentAsync("u", [chat.ada], false, "s");
    await chat.writeAsync("p");
    chat.steer = () => Promise.resolve(true);
    release();
    await chat.startedAsync("p");
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    const reader = await chat.replyToAsync("p");
    await host.engine.startCommandAsync(new CommandStartParams(SenderEnvironment.read(chat.requestOf("p").environment) ?? "none", "npm test", "Test"));
    releasePerson();
    releaseBob();
    await host.until("the reply's end", async () => (await chat.replyToAsync("p")).status === MessageStatus.Completed);

    Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    const messages = await chat.messagesAsync();
    const urgent = messages.find(t => t.details[0]?.text.endsWith("#u"));
    Assert.areEqual(JSON.stringify({ urgent: true, steeredInto: reader.id }), JSON.stringify(urgent?.details[0]?.payload));
    Assert.areEqual(0, messages.filter(t => t.teammateId === chat.bob.id).length);
    Assert.areEqual(1, messages.filter(t => t.details[0]?.text.startsWith("Your last reply had a line for Bob, and") === true).length);
    Assert.areEqual("a,a>,p,p>,u,u>", (await chat.rowsAsync()).split(",").slice(0, 6).join());
  }

  @TestMethod
  public async knowsTheSenderOfAMessageThatKeptItsPlaceOverARestartAndWasTakenInByTheReplyToThePersonsLaterOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    const [releaseBob, release, releasePerson] = [chat.hold("t"), chat.hold("a"), chat.hold("p")];
    await host.engine.sendAsync(new MessageSendParams(chat.other.id, "@Bob #t", null, null, [], [chat.bob.id]));
    await chat.startedAsync("t");
    await chat.startAsync("a");
    await host.engine.sendAsync(new MessageSendParams(chat.home.id, "@Ada #s", null, null, [], [chat.ada.id], null, SenderEnvironment.read(chat.requestOf("t").environment)));
    await SteeredChat.steerAsync(host, chat, "s");
    await chat.writeAsync("p");
    releaseBob();
    host.engine.prepareUpdate();
    release();
    await host.engine.shutdown();
    chat.steer = () => Promise.resolve(true);
    const restarted = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);
    await restarted.reconcileAsync();
    await chat.startedAsync("p");
    await host.until("the steered message", async () => (await chat.replyToAsync("s")).status === MessageStatus.Completed);
    releasePerson();
    await restarted.waitForIdle();
    const taken = (await chat.messagesAsync()).find(t => t.details[0]?.text.endsWith("#s"));
    const reader = await chat.replyToAsync("p");

    const turn = await ReplySendersTests.listenerOf(host).onWakeAsync(new TurnWake(null, null));
    Assert.isNotNull(turn);
    await turn.onDetailAsync(new TurnDetail(DetailKind.Text, "@Bob it is in.", null, null));
    turn.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await restarted.waitForIdle();
    await restarted.shutdown();

    const messages = await chat.messagesAsync();
    Assert.areEqual(JSON.stringify({ steered: true, steeredInto: reader.id }), JSON.stringify(taken?.details[0]?.payload));
    Assert.isTrue((await chat.rowsAsync()).startsWith("a,a>,s,s>,p,p>"), await chat.rowsAsync());
    Assert.areEqual(0, messages.filter(t => t.teammateId === chat.bob.id).length);
    Assert.areEqual(1, messages.filter(t => t.details[0]?.text.startsWith("Your last reply had a line for Bob, and") === true).length);
  }

  @TestMethod
  public async startsNoReplyOfTheSenderOfAMessageSteeredIntoTheReplyThatHasALineForThemAndTellsItsWriter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    host.adapter.turnTexts = [["Working."], ["@Bob it is in."], ["Nothing needs to arrive."]];
    const [releaseBob, release] = [chat.hold("t"), chat.hold("a")];
    chat.steer = () => Promise.resolve(true);
    await host.engine.sendAsync(new MessageSendParams(chat.other.id, "@Bob #t", null, null, [], [chat.bob.id]));
    await chat.startedAsync("t");
    await chat.startAsync("a");
    await host.engine.sendAsync(new MessageSendParams(chat.home.id, "@Ada #s", null, null, [], [chat.ada.id], null, SenderEnvironment.read(chat.requestOf("t").environment)));
    const steered = await SteeredChat.steerAsync(host, chat, "s");
    await host.until("the steered message", async () => (await chat.replyToAsync("s")).status === MessageStatus.Completed);
    const reader = await chat.replyToAsync("a");

    release();
    releaseBob();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const messages = await chat.messagesAsync();
    Assert.isNull(steered.info);
    Assert.areEqual(JSON.stringify({ steered: true, steeredInto: reader.id }), JSON.stringify(messages.find(t => t.details[0]?.text.endsWith("#s"))?.details[0]?.payload));
    Assert.areEqual(0, messages.filter(t => t.teammateId === chat.bob.id).length);
    Assert.areEqual(1, messages.filter(t => t.details[0]?.text.startsWith("Your last reply had a line for Bob, and") === true).length);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async knowsTheSenderAfterARestartAndThroughOneWokenTurnAfterAnother(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const reply = await across.askAsync(across.alice, across.asking);
    await ReplySendersTests.insertReadyAsync(host, reply, [reply.id]);
    across.sayNext("Looking.");
    const restarted = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);

    await restarted.reconcileAsync();
    await host.adapter.requested(3);
    await restarted.waitForIdle();
    across.sayNext("Nothing needs to arrive.");
    await across.wakeAsync(ReplySendersTests.listenerOf(host), new TurnWake("task-1", "npm test"), ReplySendersTests.line);
    await host.adapter.requested(4);
    await restarted.waitForIdle();

    await ReplySendersTests.assertToldAsync(across, 1, "Alice");
  }

  @TestMethod
  @TestData("DELETE FROM messages WHERE id = ?")
  @TestData("UPDATE messages SET json = json_set(json, '$.inReplyTo', NULL) WHERE id = ?")
  public async letsTheLineBringTheTeammateInWhenTheMessageItsWorkBelongsToIsGone(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const across = await WokenAcross.createAsync(host);
    const reply = await across.askAsync(across.alice, across.asking);
    await ReplySendersTests.insertReadyAsync(host, reply, ["gone"]);
    await host.context.database.connection.executeAsync(new SqlQuery(change, [change.startsWith("DELETE") ? reply.inReplyTo : reply.id]));
    across.sayNext(ReplySendersTests.line, "Good.");

    await host.engine.reconcileAsync();
    await across.endedAsync(4);

    Assert.areEqual("Alice", await across.othersAsync());
    Assert.areEqual(String.empty, (await across.noticesAsync()).join());
  }

  private static async assertToldAsync(across: WokenAcross, notices: number, names: string): Promise<void> {
    const told = await across.noticesAsync();
    Assert.areEqual(String.empty, await across.othersAsync());
    Assert.areEqual(notices, told.length, told.join("|"));
    Assert.isTrue(told.every(t => t.startsWith(`Your last reply had a line for ${names}, and`)), told.join("|"));
  }

  private static async repliesOfAliceAsync(across: WokenAcross): Promise<number> {
    return (await across.answersAsync()).filter(t => t.teammateId === across.alice.id).length;
  }

  private static async remindAsync(host: CoreHost, reply: Message): Promise<void> {
    await ReplySendersTests.listenerOf(host).onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? String.empty, 0, host.timer.now(),
      [new TurnReminder("c0ffee01", "3 7 22 12 *", false, "Check the runs", true, 10 * ReplySendersTests.minute)]));
  }

  private static async insertReadyAsync(host: CoreHost, reply: Message, startedByIds: readonly string[]): Promise<void> {
    const json = { id: "w1", kind: "Command", chatId: reply.chatId, sourceMessageId: reply.id, watchedChatId: reply.chatId, watchedIds: ["run-1"], state: "Ready",
      text: "The tests ended.", hop: 1, createdAt: "t", turns: 1, view: { kind: "command", name: "Test", ending: "exited with code 0", text: null, startedByIds } };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES ('w1', ?, 'Ready', ?, 't')",
      [reply.chatId, JSON.stringify(json)]));
  }

  private static startersIn(message: Message): readonly string[] {
    const reader = JsonReader.fromValue(message.details[0]?.payload ?? {});
    return reader.hasField("startedByIds") ? reader.readStringArray("startedByIds") : [];
  }

  private static async waitsAsync(host: CoreHost): Promise<void> {
    const interval = Resources.reminderCheckInterval;
    while (host.timer.pendingWithin(interval) === host.timer.pendingWithin(interval - 1))
      await host.timer.delayed;
  }

  private static listenerOf(host: CoreHost): ITurnListener {
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    return listener;
  }
}
