/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { rmSync } from "node:fs";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ChatEngine, Resources, TurnDetail, TurnOutcome, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import {
  type Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, type Chat, ChatIdParams, ChatInheritance,
  ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams,
  ChatSessionResetParams, CommandStartParams, DetailKind, Harness, Message, MessageDelivery,
  MessageIdParams, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus, PermissionPayload, ReplyAction, RequestedSettings,
  SenderEnvironment, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams, WaitingMessageAddParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class KeptRepliesTests {
  private static readonly RAW: string = "ProcessTransport is not ready for writing";

  @TestMethod
  public async keepsAMessageThatComesDuringAnUpdatePendingAndAnswersItOnceAfterTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    const before = [host.adapter.requests.length, await KeptRepliesTests.statusAsync(host, sent)].join();

    const restarted = await KeptRepliesTests.restartAsync(host);
    await restarted.shutdown();
    await KeptRepliesTests.restartAsync(host);

    Assert.areEqual("0,Pending", before);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 0).prompt.includes("While it updates"));
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  @TestData(true, false, "fake-small medium")
  @TestData(false, false, "gone max")
  @TestData(true, true, "gone max")
  @TestData(false, true, "fake-small medium")
  public async checksAKeptReplyByTheChoiceItWasPreparedWithOrByTheChatsWhenAnOlderVersionKeptIt(isChosen: boolean, isOlder: boolean,
    expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, "gone", "max"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const chooseAsync = async (isOwn: boolean): Promise<unknown> => host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id,
      isOwn ? new ChatMemberSettings("gone", "max") : null));
    await chooseAsync(isChosen);
    host.engine.prepareUpdate();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await chooseAsync(!isChosen);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { model: "fake-small", effort: "medium" }, provider.id));
    await host.engine.shutdown();
    if (isOlder)
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE keptReplies SET senders = json_remove(senders, '$.isChosenHere')"));

    const engine = await KeptRepliesTests.startAgainAsync(host, false, null, host.kinds);
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(expected, host.adapter.requests.map(t => `${String(t.requested.model)} ${String(t.requested.effort)}`).join());
  }

  @TestMethod
  public async endsAMessageKeptInARestoredBackupWithoutAnsweringIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    const restoredFrom = new Date(2026, 11, 22, 17, 5);

    const engine = await KeptRepliesTests.startAgainAsync(host, false, restoredFrom);
    await engine.waitForIdle();
    await engine.shutdown();
    await KeptRepliesTests.restartAsync(host);

    const ended = await host.messages.findAsync(sent.id);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Interrupted, ended?.status);
    Assert.areEqual(Resources.formatReplyRestored(restoredFrom), ended?.details.map(t => t.text).join());
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  public async startsAMessageThatWaitedAsSoonAsTheUpdateIsGivenUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    const before = host.adapter.requests.length;

    await host.engine.giveUpUpdateAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(0, before);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAnotherChatsMessageAndWakesItsSenderOnceItIsAnswered(updated: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await KeptRepliesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["Asked."], ["Fixed."], ["Thanks."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1) {
        host.engine.prepareUpdate();
        crossed.push(host.engine.sendAsync(new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null,
          SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment), true)));
      }
      await Promise.all(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.until("Alice's end", async () => Listed.at(await KeptRepliesTests.chatAsync(host, first), 1).status === MessageStatus.Completed);
    const before = host.adapter.requests.length;

    if (updated)
      await host.engine.shutdown();
    else
      await host.engine.giveUpUpdateAsync();
    const engine = updated ? await KeptRepliesTests.restartAsync(host) : host.engine;
    await host.adapter.requested(3);
    await engine.waitForIdle();

    Assert.areEqual(1, before);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Fixed.", KeptRepliesTests.textsOf(Listed.at(await KeptRepliesTests.chatAsync(host, second), -1)));
    Assert.areEqual("Thanks.", KeptRepliesTests.textsOf(Listed.at(await KeptRepliesTests.chatAsync(host, first), -1)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAWakeAndAWaitingMessageUntilTheUpdateIsOver(updated: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    await KeptRepliesTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    host.engine.prepareUpdate();
    Listed.at(host.commands.started, 0).end(0);
    await host.until("the ready wake", async () => await KeptRepliesTests.wakesAsync(host) === "Ready");
    const params = await host.askAsync(new MessageSendParams(chat.id, "Queued", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(params, MessageDelivery.Queue));
    await host.engine.waitForIdle();
    const listed = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    const before = [host.adapter.requests.length, listed.messages.length, listed.notices.length].join();

    if (updated)
      await host.engine.shutdown();
    else
      await host.engine.giveUpUpdateAsync();
    const engine = updated ? await KeptRepliesTests.restartAsync(host) : host.engine;
    await host.adapter.requested(3);
    await engine.waitForIdle();

    Assert.areEqual("1,1,0", before);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Delivered", await KeptRepliesTests.wakesAsync(host));
    Assert.areEqual(1, host.adapter.requests.filter(t => t.prompt.endsWith("Queued")).length);
  }

  @TestMethod
  @TestData(true, true)
  @TestData(true, false)
  @TestData(false, true)
  @TestData(false, false)
  public async putsAReplyWhoseProgramWasRefusedBackToWaitingAndAnswersItOnce(throws: boolean, updated: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    KeptRepliesTests.refuse(host, throws);
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    const waiting = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);
    KeptRepliesTests.allow(host);

    if (updated) {
      await host.engine.shutdown();
      await KeptRepliesTests.restartAsync(host);
    }
    else {
      await host.engine.giveUpUpdateAsync();
      await host.adapter.requested(2);
      await host.engine.waitForIdle();
    }
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(`${sent.id},Pending,0,null`, [waiting.id, waiting.status, waiting.details.length, String(waiting.startedAt)].join());
    Assert.areEqual(`${sent.id},Completed`, [answered.id, answered.status].join());
    Assert.areEqual("Working", KeptRepliesTests.textsOf(answered));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isFalse(JSON.stringify(answered.toJson()).includes(KeptRepliesTests.RAW));
  }

  @TestMethod
  public async startsARefusedReplyAgainAtOnceWhenTheUpdateWasGivenUpBeforeItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [async () => {
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused(null, null);
      await host.engine.giveUpUpdateAsync();
      KeptRepliesTests.allow(host);
      throw new Error(KeptRepliesTests.RAW);
    }];
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsAReplyThatHadWorkedInPlainWordsAndDoesNotRepeatIt(throws: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    KeptRepliesTests.refuse(host, throws, [new TurnDetail(DetailKind.Text, "Half of it", null, null)]);
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.engine.waitForIdle();
    KeptRepliesTests.allow(host);
    await host.engine.shutdown();
    await KeptRepliesTests.restartAsync(host);
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(`${sent.id},Interrupted`, [ended.id, ended.status].join());
    Assert.areEqual(`Half of it|${Resources.replyInterruptedByUpdate}`, ended.details.map(t => t.text).join("|"));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true, true)
  @TestData(true, false)
  @TestData(false, true)
  @TestData(false, false)
  public async leavesAFailureTheUpdateDidNotCauseWithItsOwnReason(worked: boolean, givenUp: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [...worked ? [new TurnDetail(DetailKind.Text, "Half of it", null, null)] : [], async () => {
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused("another", null);
      host.engine.noteProgramRefused("fake", "another");
      if (givenUp)
        await host.engine.giveUpUpdateAsync();
      throw new Error("The connection was lost");
    }];
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.engine.waitForIdle();
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(`${sent.id},Failed`, [ended.id, ended.status].join());
    Assert.isTrue(ended.details.some(t => t.kind === DetailKind.Error && t.text.includes("The connection was lost")));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async asksForAKeptMessageOfATeammateWhoMayDoLessAlsoAfterTheRestart(readable: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    await KeptRepliesTests.setModeAsync(host, first, alice, "ask");
    await KeptRepliesTests.setModeAsync(host, second, bob, "bypass");
    host.adapter.turnTexts = [["Asked."], ["Fixed."]];
    host.adapter.holdTurn = async request => {
      if (host.adapter.requests.length > 1)
        return;
      host.engine.prepareUpdate();
      await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.until("Alice's end", async () => Listed.at(await KeptRepliesTests.chatAsync(host, first), 1).status === MessageStatus.Completed);
    await host.engine.shutdown();
    if (!readable)
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE keptReplies SET senders = '{'"));

    const engine = await KeptRepliesTests.startAgainAsync(host);
    const card = await KeptRepliesTests.cardAsync(host, second);
    const before = host.adapter.requests.length;
    await engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();

    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "bypass"), card.summary);
    Assert.areEqual(readable ? "Alice, in ask" : `${Resources.handOffSenderUnknown}, in ${Resources.handOffSenderModeUnknown}`,
      PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual("1,2", [before, host.adapter.requests.length].join());
    Assert.areEqual("Fixed.", KeptRepliesTests.textsOf(Listed.at(await KeptRepliesTests.chatAsync(host, second), -1)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async asksForAHandOffThatJoinedAKeptReplyAndGivesItsTextAfterTheRestart(isGone: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    await KeptRepliesTests.setModeAsync(host, chat, alice, "ask");
    await KeptRepliesTests.setModeAsync(host, chat, bob, "bypass");
    host.adapter.turnTexts = [["@Bob check the second file"], ["Checked."]];
    const holding = Promise.withResolvers<void>();
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length > 1)
        return;
      host.engine.prepareUpdate();
      await holding.promise;
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go on", null, null, [], [alice.id, bob.id]));
    await host.adapter.requested(1);
    holding.resolve();
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    const lost = Listed.at(sent.replies, 0).id;
    const findAsync = host.messages.findAsync.bind(host.messages);
    if (isGone)
      host.messages.findAsync = (id, transaction) => id === lost ? Promise.resolve(null) : findAsync(id, transaction);

    const engine = await KeptRepliesTests.startAgainAsync(host);
    const card = await KeptRepliesTests.cardAsync(host, chat);
    await engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();

    Assert.areEqual("Alice, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual(2, host.adapter.requests.length);
    const { prompt } = Listed.at(host.adapter.requests, 1);
    Assert.areEqual(!isGone, prompt.trimEnd().endsWith("@Bob check the second file"), prompt);
  }

  @TestMethod
  public async keepsAHandOffThatJoinsAReplyAlreadyKeptForTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    host.adapter.turnTexts = [["@Bob check the second file"], ["Checked."]];
    host.adapter.steps = [() => host.engine.prepareUpdate()];
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null,
      [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go on", null, null, [], team.map(t => t.id)));
    const card = await KeptRepliesTests.cardAsync(host, chat);
    await KeptRepliesTests.keptAsync(host, 1);
    const before = await KeptRepliesTests.sendersAsync(host);
    host.adapter.approvalAsk = null;
    host.adapter.steps = [];

    await host.engine.decideAsync(new ApprovalDecideParams(card.id, "accept"));
    await host.until("the hand-off in the kept reply", async () => await KeptRepliesTests.sendersAsync(host) !== before);
    await host.engine.shutdown();
    const engine = await KeptRepliesTests.startAgainAsync(host);
    await engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    const { prompt } = Listed.at(host.adapter.requests, 1);
    Assert.isTrue(prompt.trimEnd().endsWith("@Bob check the second file"), prompt);
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  @TestData("the turn's end")
  @TestData("the reply's end")
  @TestData("the hand-off")
  public async endsAReplyWhoseTurnIsOverAndKeepsItsHandOffWhenTheUpdateStopsTheRuntimeThen(at: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    host.adapter.turnTexts = [["@Bob go on"], ["Done."]];
    let isOver = false;
    host.adapter.afterDetails = () => {
      isOver = true;
    };
    const stops: Promise<void>[] = [];
    const stopAt = (point: string): void => {
      if (!isOver || at !== point || stops.length > 0)
        return;
      host.engine.prepareUpdate();
      stops.push(host.engine.shutdown());
    };
    const findMemberAsync = host.chats.findMemberAsync.bind(host.chats);
    host.chats.findMemberAsync = (params, transaction) => {
      stopAt("the turn's end");
      return findMemberAsync(params, transaction);
    };
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text === Resources.updateMessage && t.parameters[0] === MessageStatus.Completed)
          stopAt("the reply's end");
        if (t.text === Resources.insertMessage && JSON.stringify(t.parameters).includes(bob.id))
          stopAt("the hand-off");
        return t;
      });
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
      await host.until("the stop", () => stops.length === 1);
      await Promise.all(stops);
    }
    const [, ended, waiting] = await KeptRepliesTests.chatAsync(host, chat);

    await KeptRepliesTests.restartAsync(host);
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual(`${alice.id},Completed,@Bob go on`, [ended?.teammateId, ended?.status, ended?.details.map(t => t.text)].join());
    Assert.areEqual(`${bob.id},Pending`, [waiting?.teammateId, waiting?.status].join());
    Assert.areEqual(`${waiting?.id},Completed,Done.`, [answered.id, answered.status, KeptRepliesTests.textsOf(answered)].join());
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(Resources.insertMessage, true)
  @TestData(Resources.insertMessage, false)
  @TestData("AS triggerSequence", true)
  public async asksForAKeptStandInOfATeammateWhoMayDoLessAlsoAfterTheRestart(at: string, stops: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [rita] = await KeptRepliesTests.modedTeamAsync(host, "Rita");
    Assert.isDefined(rita);
    const work = await host.createProviderAsync("fake", "Main");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, work.id, Harness.Provider, null, null));
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { usageHandOffs: [rita.id] }));
    await KeptRepliesTests.setModeAsync(host, chat, bob, "ask");
    await KeptRepliesTests.setModeAsync(host, chat, rita, "bypass");
    const params = new MessageSendParams(chat.id, "@Bob go on", null, null, [], [bob.id]);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await host.engine.sendAsync(params);
    await host.engine.waitForIdle();
    let [isBobStored, isHeld] = [false, false];
    const stopping: Promise<void>[] = [];
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        const inserts = t.text === Resources.insertMessage;
        if (isBobStored && t.text.includes(at) && (!inserts || JSON.stringify(t.parameters).includes(rita.id)) && !isHeld) {
          isHeld = true;
          host.engine.prepareUpdate();
          if (stops)
            stopping.push(host.engine.shutdown());
        }
        isBobStored ||= inserts && JSON.stringify(t.parameters).includes(bob.id);
        return t;
      });
      await host.engine.sendAsync(params);
      await KeptRepliesTests.keptAsync(host, 1);
      await Promise.all(stopping);
    }
    await host.engine.shutdown();

    const engine = await KeptRepliesTests.startAgainAsync(host);
    const card = await KeptRepliesTests.cardAsync(host, chat);
    await engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual("Bob, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual(`${rita.id},Completed`, [answered.teammateId, answered.status].join());
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAHandOffWhoseProgramWasRefusedOrThatTheStopEndedBeforeItsFirstStep(refused: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    for (const teammate of team)
      await KeptRepliesTests.setModeAsync(host, chat, teammate, "bypass");
    host.adapter.turnTexts = [["@Bob go on"], [], ["Done."]];
    const updating = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (_, signal) => {
      if (host.adapter.requests.length !== 2)
        return;
      host.engine.prepareUpdate();
      if (refused) {
        host.engine.noteProgramRefused("fake", bob.providerId);
        throw new Error(KeptRepliesTests.RAW);
      }
      const stopped = once(signal, "abort");
      updating.resolve();
      await stopped;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await (refused ? KeptRepliesTests.keptAsync(host, 1) : updating.promise);
    await host.engine.shutdown();
    const waiting = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    await KeptRepliesTests.restartAsync(host);
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual(`${bob.id},Pending`, [waiting.teammateId, waiting.status].join());
    Assert.areEqual(`${waiting.id},Completed,Done.`, [answered.id, answered.status, KeptRepliesTests.textsOf(answered)].join());
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAReplyThatWaitsAtTheCardBeforeItsHandOffAndAsksAgainAfterTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    await KeptRepliesTests.setModeAsync(host, chat, alice, "ask");
    await KeptRepliesTests.setModeAsync(host, chat, bob, "bypass");
    host.adapter.turnTexts = [["@Bob go on"], ["Done."]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    const first = await KeptRepliesTests.cardAsync(host, chat);
    host.engine.prepareUpdate();
    await host.engine.shutdown();
    const waiting = await KeptRepliesTests.statusAsync(host, Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1));

    const engine = await KeptRepliesTests.startAgainAsync(host);
    const second = await KeptRepliesTests.cardAsync(host, chat);
    await engine.decideAsync(new ApprovalDecideParams(second.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual(MessageStatus.Pending, waiting);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(first.id))?.status);
    Assert.areEqual("Completed,Done.", [answered.status, KeptRepliesTests.textsOf(answered)].join());
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAReplyThatWaitsForItsProvidersUpdateAndAnswersItOnceAfterTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const update = host.registry.uses.hold("fake");
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.until("the wait's note", async () => Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1).details.length === 1);
    host.engine.prepareUpdate();
    await host.engine.shutdown();
    const waiting = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);
    update[Symbol.dispose]();

    await KeptRepliesTests.restartAsync(host);
    const answered = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(`${sent.id},Pending,0`, [waiting.id, waiting.status, waiting.details.length].join());
    Assert.areEqual(`${sent.id},Completed,Working`, [answered.id, answered.status, KeptRepliesTests.textsOf(answered)].join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsAReplyThePersonStopsWhileItGoesBackToWaiting(all: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    KeptRepliesTests.refuse(host, true);
    const stops: Promise<unknown>[] = [];
    let sent: Message;
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text === Resources.keepReply && stops.length === 0)
          stops.push(all ? host.engine.stopAgentsAsync() : host.engine.cancelAsync(new MessageIdParams(String(t.parameters[0]))));
        return t;
      });
      sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
      await host.until("the stop", () => stops.length === 1);
      await Promise.all(stops);
    }
    KeptRepliesTests.allow(host);
    await host.engine.giveUpUpdateAsync();
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheTeammateThatWaitsWhenAKeptReplyCannotBeStarted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await KeptRepliesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const lost: string[] = [];
    host.adapter.holdTurn = async request => {
      if (host.adapter.requests.length > 1)
        return;
      host.engine.prepareUpdate();
      lost.push((await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null,
        SenderEnvironment.read(request.environment), true))).sent.id);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.until("Alice's end", async () => Listed.at(await KeptRepliesTests.chatAsync(host, first), 1).status === MessageStatus.Completed);
    await host.engine.shutdown();
    const requireAsync = host.messages.findAsync.bind(host.messages);
    host.messages.findAsync = (id, transaction) => lost.includes(id) ? Promise.resolve(null) : requireAsync(id, transaction);

    const engine = await KeptRepliesTests.startAgainAsync(host);
    await host.adapter.requested(2);
    await engine.waitForIdle();

    Assert.areEqual(MessageStatus.Interrupted, Listed.at(await KeptRepliesTests.chatAsync(host, second), -1).status);
    Assert.areEqual(alice.id, Listed.at(await KeptRepliesTests.chatAsync(host, first), -1).teammateId);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Delivered", await KeptRepliesTests.wakesAsync(host));
  }

  @TestMethod
  @TestData(true, false)
  @TestData(false, false)
  @TestData(false, true)
  public async keepsTheNumberOfARefusedReplyAboveARunningOneAlsoOnceThatEndedAndTheUpdateIsOver(updated: boolean, handsOn: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Zoe", "Alice", "Bob", "Carl");
    const [zoe, alice, bob, carl] = [Listed.at(team, 0), Listed.at(team, 1), Listed.at(team, 2), Listed.at(team, 3)];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    await KeptRepliesTests.setModeAsync(host, first, zoe, "ask");
    for (const teammate of [alice, bob])
      await KeptRepliesTests.setModeAsync(host, second, teammate, "bypass");
    await KeptRepliesTests.setModeAsync(host, second, carl, "ask");
    const [ending, updating, sent] = [Promise.withResolvers<void>(), Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async request => {
      const at = host.adapter.requests.indexOf(request);
      if (at === 0) {
        const sender = SenderEnvironment.read(request.environment);
        await host.engine.sendAsync(new MessageSendParams(second.id, "@Alice @Bob check it", null, null, [], [alice.id, bob.id], null, sender));
        await updating.promise;
        if (!handsOn)
          await host.engine.sendAsync(new MessageSendParams(second.id, "@Carl too", null, null, [], [carl.id], null, sender));
        sent.resolve();
      }
      if (at === 1)
        await ending.promise;
      if (at === 2) {
        host.engine.noteProgramRefused("fake", null);
        throw new Error(KeptRepliesTests.RAW);
      }
    };
    host.adapter.turnTexts = [["Sent."], [handsOn ? "@Carl too" : "Bob's."], [], ["One."], ["Two."]];
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Zoe go", null, null, [], [zoe.id]));
    const cards = await KeptRepliesTests.cardsAsync(host, second, 2);
    const replies = await KeptRepliesTests.chatAsync(host, second);
    const cardOf = (teammate: Teammate): string =>
      Listed.at(cards.filter(t => t.messageId === replies.find(u => u.teammateId === teammate.id)?.id), 0).id;
    await host.engine.decideAsync(new ApprovalDecideParams(cardOf(bob), Resources.allowOnceOptionId));
    await host.adapter.requested(2);
    host.engine.prepareUpdate();
    await host.engine.decideAsync(new ApprovalDecideParams(cardOf(alice), Resources.allowOnceOptionId));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(second.id, carl.id));
    const during = await KeptRepliesTests.orderAsync(host, second, team);
    updating.resolve();
    await sent.promise;
    ending.resolve();
    await KeptRepliesTests.keptAsync(host, 2);
    await host.until("Bob's end", async () =>
      (await KeptRepliesTests.chatAsync(host, second)).some(t => t.teammateId === bob.id && t.status === MessageStatus.Completed));

    if (updated)
      await host.engine.shutdown();
    else
      await host.engine.giveUpUpdateAsync();
    const engine = updated ? await KeptRepliesTests.startAgainAsync(host) : host.engine;
    const [card] = await KeptRepliesTests.cardsAsync(host, second, 1);
    Assert.isDefined(card);
    await engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();

    Assert.areEqual("Alice,Bob", during);
    Assert.areEqual("Alice,Bob,Carl", await KeptRepliesTests.orderAsync(host, second, team));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsARunningReplyAtTheUpdateAndRunsItAgainOnlyWhenItHadDoneNothing(worked: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.detailTexts = worked ? ["Half of it"] : [];
    host.adapter.holdUntilAbort = true;
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.adapter.requested(1);
    await host.until("the running reply", async () => {
      const reply = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);
      return reply.status === MessageStatus.Running && reply.details.length === (worked ? 1 : 0);
    });
    host.engine.prepareUpdate();
    await host.engine.shutdown();
    host.adapter.holdUntilAbort = false;
    host.adapter.detailTexts = ["Whole"];
    const stopped = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);
    await KeptRepliesTests.restartAsync(host);
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(worked ? MessageStatus.Interrupted : MessageStatus.Pending, stopped.status);
    Assert.areEqual(worked ? `Half of it|${Resources.replyInterruptedByUpdate}` : "Whole", ended.details.map(t => t.text).join("|"));
    Assert.areEqual(`${sent.id},${worked ? 1 : 2}`, [ended.id, host.adapter.requests.length].join());
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async answersAMessageOnceThatWaitedOverTwoUpdatesInARowAlsoWhenTheAppEndsWithoutAStop(stops: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    if (stops)
      await host.engine.shutdown();

    const second = await KeptRepliesTests.startAgainAsync(host, true);
    const open = (await host.messages.listOpenAsync()).map(t => t.id).join();
    if (stops)
      await second.shutdown();
    const before = host.adapter.requests.length;
    await KeptRepliesTests.restartAsync(host);
    await KeptRepliesTests.restartAsync(host);
    const answered = [host.adapter.requests.length, await KeptRepliesTests.statusAsync(host, sent), await KeptRepliesTests.rowsAsync(host)].join();
    if (!stops)
      await second.shutdown();

    Assert.areEqual(sent.id, open);
    Assert.areEqual(0, before);
    Assert.areEqual("1,Completed,0", answered);
  }

  @TestMethod
  public async neverStartsAWaitingReplyThePersonStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);

    await host.engine.cancelAsync(new MessageIdParams(sent.id));
    await host.engine.shutdown();
    await KeptRepliesTests.restartAsync(host);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  public async holdsThePersonsMessageForTheUpdateAlsoWhileAgentsAreStoppedAndSendsItOnceTheUpdateIsGivenUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.stopAgentsAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Mine")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.resumeAgentsAsync();
    await host.engine.stopAgentsAsync();
    const before = [host.adapter.requests.length, await KeptRepliesTests.statusAsync(host, sent)].join();
    const mine = Listed.at((await KeptRepliesTests.askAsync(host, await host.createChatAsync(), "Mine too")).replies, 0);
    await host.engine.giveUpUpdateAsync();
    await host.adapter.requested(1);
    await host.engine.waitForIdle();

    Assert.areEqual("0,Cancelled", before);
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, mine));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async leavesAgentsStoppedByThePersonStoppedWhenTheUpdateIsGivenUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    await host.engine.stopAgentsAsync();
    host.engine.prepareUpdate();
    const params = await host.askAsync(new MessageSendParams(first.id, "From the command line", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const held = Listed.at((await host.engine.sendAsync(params, undefined, true)).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);

    await host.engine.giveUpUpdateAsync();
    const mine = Listed.at((await KeptRepliesTests.askAsync(host, second, "Mine")).replies, 0);
    await host.until("my reply", async () => await KeptRepliesTests.statusAsync(host, mine) === MessageStatus.Completed);
    const before = [host.adapter.requests.length, await KeptRepliesTests.statusAsync(host, held)].join();
    await host.engine.resumeAgentsAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,Pending", before);
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, held));
  }

  @TestMethod
  public async failsAKeptReplyAsAnyOtherWhenItsChatsFolderIsGoneAtTheStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    rmSync(project.rootPath, { recursive: true });

    const restarted = await KeptRepliesTests.restartAsync(host);
    await restarted.shutdown();
    await KeptRepliesTests.restartAsync(host);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Failed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  public async endsAKeptReplyThatCannotBeStartedInPlainWordsAndStillStartsTheOtherChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    host.engine.prepareUpdate();
    const lost = await KeptRepliesTests.askAsync(host, first, "Lost");
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, second, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 2);
    await host.engine.shutdown();
    const findAsync = host.messages.findAsync.bind(host.messages);
    host.messages.findAsync = (id, transaction) => id === lost.sent.id ? Promise.resolve(null) : findAsync(id, transaction);

    await KeptRepliesTests.restartAsync(host);
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, first), 1);

    Assert.areEqual(`${MessageStatus.Interrupted}|${Resources.replyInterruptedByUpdate}`, [ended.status, ...ended.details.map(t => t.text)].join("|"));
    Assert.isTrue(host.log.lines.includes(Resources.formatKeptReplyNotStarted(first.id, "ServiceException")), host.log.lines.join("\n"));
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async endsAReplyThatWaitsToGoOnUnderAnotherAccountInPlainWordsWhenTheUpdateStopsTheRuntime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await KeptRepliesTests.sustainedAsync(host);
    host.adapter.steps = [() => {
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused("fake", null);
    }];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.until("the reply that goes on", async () =>
      (await KeptRepliesTests.chatAsync(host, chat)).slice(1).map(t => t.status).join() === "Moved,Pending");

    await host.engine.shutdown();
    await KeptRepliesTests.restartAsync(host);
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual(MessageStatus.Interrupted, ended.status);
    Assert.areEqual(Resources.replyInterruptedByUpdate, ended.details.at(-1)?.text);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async leavesAFailureThatNamesWhatToDoAsItIsDuringAnUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    KeptRepliesTests.refuse(host, false);
    host.adapter.error = "Grok doesn't offer the model grok-4.7.";
    host.adapter.action = ReplyAction.ChooseModel;
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.engine.waitForIdle();
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), 1);

    Assert.areEqual(`${sent.id},Failed`, [ended.id, ended.status].join());
    Assert.areEqual(JSON.stringify({ action: ReplyAction.ChooseModel }), JSON.stringify(ended.details.find(t => t.kind === DetailKind.Error)?.payload));
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  public async endsAReplyThatWentOnUnderAnotherAccountInPlainWordsWhenItIsRefusedAndDoesNotRepeatIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await KeptRepliesTests.sustainedAsync(host);
    host.adapter.detailTexts = [];
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = KeptRepliesTests.RAW;
    host.adapter.steps = [() => {
      if (host.adapter.requests.length < 2)
        return;
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused("fake", null);
    }];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    KeptRepliesTests.allow(host);
    await host.engine.giveUpUpdateAsync();
    await host.engine.waitForIdle();
    const ended = Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1);

    Assert.areEqual(`Interrupted|${Resources.replyInterruptedByUpdate}`, [ended.status, ended.details.at(-1)?.text].join("|"));
    Assert.isFalse(JSON.stringify(ended.toJson()).includes(KeptRepliesTests.RAW));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheSenderThatDoesNotWaitWhenItsKeptMessageFailsAfterTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const team = await KeptRepliesTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1) {
        host.engine.prepareUpdate();
        crossed.push(host.engine.sendAsync(new MessageSendParams(second.id, "@Bob fix it", null, null, [], [bob.id], null,
          SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment), false)));
      }
      await Promise.all(crossed);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.until("Alice's end", async () => Listed.at(await KeptRepliesTests.chatAsync(host, first), 1).status === MessageStatus.Completed);
    await host.engine.shutdown();
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "The tests hang.";

    const engine = await KeptRepliesTests.restartAsync(host);
    await host.adapter.requested(3);
    await engine.waitForIdle();
    const { prompt } = Listed.at(host.adapter.requests, 2);

    Assert.areEqual(3, host.adapter.requests.length);
    Assert.isTrue(prompt.includes("The tests hang."), prompt);
  }

  @TestMethod
  public async putsAReplyBackToWaitingWhenTheUpdateBeganWhileItWasStarting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [() => {
      host.engine.noteProgramRefused("fake", null);
      throw new Error(KeptRepliesTests.RAW);
    }];
    const updates: string[] = [];
    let sent: Message;
    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text.startsWith("UPDATE messages") && updates.length === 0) {
          updates.push(t.text);
          host.engine.prepareUpdate();
        }
        return t;
      });
      sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
      await KeptRepliesTests.keptAsync(host, 1);
    }
    const before = [host.adapter.requests.length, await KeptRepliesTests.statusAsync(host, sent)].join();
    KeptRepliesTests.allow(host);
    await host.engine.giveUpUpdateAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("1,Pending", before);
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsTheEndOfAProvidersOwnTaskAndSaysThatAnUpdateWasPrepared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await KeptRepliesTests.askAsync(host, chat, "Go");
    await host.engine.waitForIdle();
    host.engine.prepareUpdate();
    const woken = await host.adapter.lastListener?.onWakeAsync(new TurnWake("task-1", "npm test"));
    const before = host.adapter.requests.length;

    await host.engine.giveUpUpdateAsync();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const { prompt } = Listed.at(host.adapter.requests, 1);

    Assert.isNull(woken);
    Assert.areEqual(1, before);
    Assert.isTrue(prompt.includes('"npm test" (task-1) ended while TeamRun prepared an update.'), prompt);
  }

  @TestMethod
  public async startsTwoWaitingRepliesOfOneChatInTheirOrderAfterTheRestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.teamAsync(host, "Alice", "Bob");
    host.adapter.turnTexts = [["First."], ["Second."]];
    host.engine.prepareUpdate();
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go on", null, null, [], team.map(t => t.id)));
    await KeptRepliesTests.keptAsync(host, 2);
    await host.engine.shutdown();
    const before = host.adapter.requests.length;

    await KeptRepliesTests.restartAsync(host);
    const answers = (await KeptRepliesTests.chatAsync(host, chat)).slice(1);

    Assert.areEqual(0, before);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(sent.replies.map(t => t.id).join(), answers.map(t => t.id).join());
    Assert.areEqual(team.map(t => t.id).join(), answers.map(t => t.teammateId).join());
    Assert.areEqual("First.,Second.", answers.map(t => KeptRepliesTests.textsOf(t)).join());
  }

  @TestMethod
  public async writesToTheLogWhenAWaitingReplyCannotBeKeptAndStillStartsItOnceTheUpdateIsGivenUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    using failed = new FailedCommit(Resources.keepReply, () => undefined);
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await host.until("the log's line", () => host.log.lines.includes(Resources.formatRepliesNotKept("Error")));

    await host.engine.giveUpUpdateAsync();
    await host.engine.waitForIdle();

    Assert.isTrue(failed.isHit);
    Assert.areEqual(MessageStatus.Completed, await KeptRepliesTests.statusAsync(host, sent));
  }

  @TestMethod
  @TestData(true, true)
  @TestData(true, false)
  @TestData(false, true)
  public async givesAReplyOfTheDefaultThatAnOlderTeamRunKeptToTheTeammateWhoGoesOn(hasTeammate: boolean, hasProvider: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.engine.prepareUpdate();
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "While it updates")).replies, 0);
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    const helper = String(sent.teammateId);
    await KeptRepliesTests.takeTeammateAsync(host, sent.id, hasProvider);
    await OldChat.leaveAsync(host, chat, new ChatInheritance(new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    if (!hasTeammate)
      for (const table of ["chatTeammates WHERE teammateId", "teammates WHERE id"])
        await host.context.database.connection.executeAsync(new SqlQuery(`DELETE FROM ${table} = ?`, [helper]));

    const engine = await KeptRepliesTests.startAgainAsync(host);
    await engine.waitForIdle();
    await engine.shutdown();
    await KeptRepliesTests.restartAsync(host);

    const reply = await host.messages.findAsync(sent.id);
    Assert.areEqual(hasTeammate ? `${helper} Completed 1` : "null Interrupted 0", `${reply?.teammateId} ${reply?.status} ${host.adapter.requests.length}`);
    Assert.areEqual(0, await KeptRepliesTests.rowsAsync(host));
  }

  @TestMethod
  public async namesTheDefaultAsTheSenderOfAHandOffThatAnOlderTeamRunKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await KeptRepliesTests.modedTeamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    await KeptRepliesTests.setModeAsync(host, chat, alice, "ask");
    await KeptRepliesTests.setModeAsync(host, chat, bob, "bypass");
    host.adapter.turnTexts = [["@Bob go on"], ["Done."]];
    host.adapter.steps = [() => host.engine.prepareUpdate()];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await KeptRepliesTests.keptAsync(host, 1);
    await host.engine.shutdown();
    host.adapter.steps = [];
    await KeptRepliesTests.takeTeammateAsync(host, Listed.at(sent.replies, 0).id, true);

    const engine = await KeptRepliesTests.startAgainAsync(host);
    const card = await KeptRepliesTests.cardAsync(host, chat);
    await engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await engine.waitForIdle();

    Assert.areEqual("the default teammate (fake), in ask", PermissionPayload.fromJson(card.payload).details.find(t => t.label === "From")?.value);
    Assert.areEqual(MessageStatus.Completed, Listed.at(await KeptRepliesTests.chatAsync(host, chat), -1).status);
  }

  private static async takeTeammateAsync(host: CoreHost, replyId: string, keepsProvider: boolean): Promise<void> {
    const reply = await host.messages.findAsync(replyId);
    Assert.isNotNull(reply);
    const provenance = reply.provenance?.toJson() ?? null;
    await host.messages.updateAsync(Message.fromJson({ ...reply.toJson(), teammateId: null, teammateName: null, mentions: [],
      provenance: keepsProvider || Object.isNull(provenance) ? provenance : { ...provenance, providerId: null } }));
  }

  private static refuse(host: CoreHost, throws: boolean, details: readonly TurnDetail[] = []): void {
    host.adapter.steps = [...details, () => {
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused("fake", null);
      if (throws)
        throw new Error(KeptRepliesTests.RAW);
    }];
    host.adapter.detailTexts = [];
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = KeptRepliesTests.RAW;
  }

  private static allow(host: CoreHost): void {
    host.adapter.steps = [];
    host.adapter.detailTexts = ["Working"];
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.error = null;
  }

  private static async restartAsync(host: CoreHost): Promise<ChatEngine> {
    const engine = await KeptRepliesTests.startAgainAsync(host);
    await engine.waitForIdle();
    return engine;
  }

  private static async startAgainAsync(host: CoreHost, isUpdating: boolean = false, restoredFrom: Date | null = null,
    kinds: CoreHost["kinds"] | null = null): Promise<ChatEngine> {
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log, undefined, null, null, null, null, null, null, null, undefined, undefined, undefined, undefined, undefined,
      undefined, kinds);
    if (isUpdating)
      engine.prepareUpdate();
    if (!Object.isNull(restoredFrom))
      await engine.settleRestoredAsync(restoredFrom, () => Promise.resolve());
    await engine.reconcileAsync();
    return engine;
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string): Promise<MessageSendResult> {
    return host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async keptAsync(host: CoreHost, count: number): Promise<void> {
    await host.until("the kept reply", async () => await KeptRepliesTests.rowsAsync(host) === count);
  }

  private static async rowsAsync(host: CoreHost): Promise<number> {
    return (await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies))).length;
  }

  private static async sendersAsync(host: CoreHost): Promise<string> {
    const rows = await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies));
    return rows.map(t => t.readString("senders")).join("|");
  }

  private static async wakesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join();
  }

  private static async sustainedAsync(host: CoreHost): Promise<Teammate> {
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, work.id, Harness.Provider, "model-b", "low"));
    await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    return created;
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async modedTeamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    return KeptRepliesTests.teamAsync(host, ...names);
  }

  private static async setModeAsync(host: CoreHost, chat: Chat, teammate: Teammate, mode: string): Promise<void> {
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
  }

  private static async cardAsync(host: CoreHost, chat: Chat): Promise<Approval> {
    return Listed.at(await KeptRepliesTests.cardsAsync(host, chat, 1), 0);
  }

  private static async cardsAsync(host: CoreHost, chat: Chat, count: number): Promise<readonly Approval[]> {
    const listAsync = async (): Promise<readonly Approval[]> => {
      const cards: Approval[] = [];
      for (const reply of await KeptRepliesTests.chatAsync(host, chat))
        cards.push(...await host.approvals.listPendingAsync(reply.id));
      return cards;
    };
    await host.until("the card", async () => (await listAsync()).length === count);
    return listAsync();
  }

  private static async orderAsync(host: CoreHost, chat: Chat, team: readonly Teammate[]): Promise<string> {
    return (await KeptRepliesTests.chatAsync(host, chat)).flatMap(t => team.filter(u => u.id === t.teammateId)).map(t => t.name).join();
  }

  private static async statusAsync(host: CoreHost, reply: Message): Promise<string> {
    return (await host.messages.findAsync(reply.id))?.status ?? String.empty;
  }

  private static chatAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static textsOf(reply: Message): string {
    return reply.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|");
  }
}
