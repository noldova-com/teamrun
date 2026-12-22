/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rmSync } from "node:fs";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, TurnDetail, TurnOutcome, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, ChatIdParams, CommandStartParams, DetailKind, Harness, type Message, MessageDelivery, MessageIdParams, MessageListParams, MessageSendParams,
  type MessageSendResult, MessageStatus, ReplyAction, RequestedSettings, SenderEnvironment, type Teammate, TeammateCreateParams, TeammateFallback,
  TeammateUpdateParams, WaitingMessageAddParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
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
    const params = new MessageSendParams(chat.id, "Queued", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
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
  public async leavesAFailureAfterAGivenUpUpdateAsItIsOnceTheReplyHadWorked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [new TurnDetail(DetailKind.Text, "Half of it", null, null), async () => {
      host.engine.prepareUpdate();
      await host.engine.giveUpUpdateAsync();
      throw new Error("The disk is full");
    }];
    const sent = Listed.at((await KeptRepliesTests.askAsync(host, chat, "Start me")).replies, 0);
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Failed, await KeptRepliesTests.statusAsync(host, sent));
    Assert.areEqual(1, host.adapter.requests.length);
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
    const params = new MessageSendParams(first.id, "From the command line", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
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
    host.adapter.steps = [() => host.engine.prepareUpdate()];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.until("the reply that goes on", async () =>
      (await KeptRepliesTests.chatAsync(host, chat)).slice(1).map(t => t.status).join() === "Failed,Pending");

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
      if (host.adapter.requests.length === 2)
        host.engine.prepareUpdate();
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
    host.adapter.steps = [() => { throw new Error(KeptRepliesTests.RAW); }];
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

  private static refuse(host: CoreHost, throws: boolean, details: readonly TurnDetail[] = []): void {
    host.adapter.steps = [...details, () => {
      host.engine.prepareUpdate();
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
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log);
    await engine.reconcileAsync();
    await engine.waitForIdle();
    return engine;
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string): Promise<MessageSendResult> {
    return host.engine.sendAsync(new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async keptAsync(host: CoreHost, count: number): Promise<void> {
    await host.until("the kept reply", async () => await KeptRepliesTests.rowsAsync(host) === count);
  }

  private static async rowsAsync(host: CoreHost): Promise<number> {
    return (await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies))).length;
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
