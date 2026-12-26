/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, type ITurnListener, Resources, TaskEnd, TaskStart, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, BackgroundTaskStatus, ChatIdParams, ChatMemberParams, ErrorCode, Harness, Message,
  MessageDelivery, MessageIdParams, MessageIdsParams, MessageSendParams, MessageStatus, ObservedSettings, RequestedSettings, type Teammate, TeammateCreateParams,
  TeammateUpdateParams, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ReplyStopsTests {
  @TestMethod
  public async freezesQueuedSettingsAndStopsTheWholeSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "old role", provider.id, Harness.Provider, "old", null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const charlie = await host.teammates.createAsync(new TeammateCreateParams("Charlie", null, provider.id, Harness.Provider, null, null));
    host.adapter.afterDetails = async () => {
      await host.teammates.updateAsync(new TeammateUpdateParams(alice.id, "Renamed", "new role", provider.id, Harness.Provider, "new", null));
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, charlie.id));
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice go", null, null, [], [bob.id, alice.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(Resources.formatTeammateInstructions("old role", Resources.defaultCommand, false, null, host.adapter.requests.at(1)?.scratchDirectory ?? null),
      host.adapter.requests.at(1)?.instructions);
    Assert.areEqual("old", Listed.at(host.adapter.requests, 1).requested.model);
    Assert.areEqual("Alice", (await host.messages.findAsync(Listed.at(sent.replies, 1).id))?.teammateName);
    host.adapter.afterDetails = null;
    host.adapter.holdUntilAbort = true;
    const held = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Renamed again", null, null, [], [bob.id, alice.id]));
    await host.adapter.requested(3);
    Assert.areEqual(3, host.adapter.requests.length);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "busy", null, null, [], [], bob.id)), ServiceException);
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.isTrue((await Promise.all(held.replies.map(t => host.messages.findAsync(t.id)))).every(t => t?.status === MessageStatus.Cancelled));
    Assert.isNotNull((await ReplyStopsTests.messageAsync(host, Listed.at(held.replies, 0).id)).startedAt);
    Assert.isNull((await ReplyStopsTests.messageAsync(host, Listed.at(held.replies, 1).id)).startedAt);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async continuesAfterAFailedReplyAndRefusesToStopACompletedReplyWhileTheChatStillStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    host.adapter.outcome = TurnOutcome.Failed;
    const failed = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue((await Promise.all(failed.replies.map(t => host.messages.findAsync(t.id)))).every(t => t?.status === MessageStatus.Failed));
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 4; };
    const held = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob retry", null, null, [], [alice.id, bob.id]));
    await host.adapter.requested(4);
    Assert.areEqual(4, host.adapter.requests.length);
    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(Listed.at(held.replies, 0).id)), ServiceException);
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    Assert.areEqual(`${Listed.at(held.replies, 1).id}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.reply.id}:${t.reply.status}`).join(","));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(held.replies, 0).id))?.status);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(Listed.at(held.replies, 1).id))?.status);
    await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(chat.id)), ServiceException);
  }

  @TestMethod
  public async stopsAWorkingReplyAloneAndTheNextWaitingReplyTakesItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 1; };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    await host.until("the held first turn", () => host.adapter.holdUntilAbort, host.runs());

    const stopped = await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Completed, MessageStatus.Completed].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAReplyItsOwnStopAlreadyStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 1).id));

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual([Listed.at(sent.replies, 0).id, Listed.at(sent.replies, 2).id].join(","), stopped.map(t => t.reply.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersASecondChatStopWithNoneOfTheRepliesAnOverlappingOneIsEnding(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const first = host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    const second = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    const stopped = await first;

    Assert.areEqual(sent.replies.map(t => t.id).join(","), stopped.map(t => t.reply.id).join(","));
    Assert.areEqual(String.empty, second.map(t => t.reply.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAWorkingReplyWhoseOwnStopIsStillEndingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const own = host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await own;

    Assert.areEqual(Listed.at(sent.replies, 1).id, stopped.map(t => t.reply.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAWorkingReplyThatCompletedAsTheStopReachedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    host.adapter.outcomeOnAbort = TurnOutcome.Completed;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual(Listed.at(sent.replies, 1).id, stopped.map(t => t.reply.id).join(","));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async takesAWaitingReplyOutOfTheQueueAtOnceAndEndsTheSendWhenTheLastOneStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const left = await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 1).id));
    const working = (await ReplyStopsTests.messageAsync(host, Listed.at(sent.replies, 0).id)).status;
    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 1).id)), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    await host.adapter.requested(2);
    const last = await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 2).id));
    const runs = host.engine.activeRunCount;
    host.adapter.holdUntilAbort = false;
    const next = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice again", null, null, [], [Listed.at(team, 0).id]));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, left.status);
    Assert.isNull(left.startedAt);
    Assert.areEqual(0, left.details.length);
    Assert.areEqual(MessageStatus.Running, working);
    Assert.areEqual(MessageStatus.Cancelled, last.status);
    Assert.areEqual(0, runs);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
    Assert.areEqual(MessageStatus.Completed, (await ReplyStopsTests.messageAsync(host, Listed.at(next.replies, 0).id)).status);
  }

  @TestMethod
  public async stopsTheWholeChatWithTheWorkingReplyAndSeveralWaiting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(sent.replies.map(t => t.id).join(","), stopped.map(t => t.reply.id).join(","));
    Assert.isTrue(stopped.every(t => t.reply.status === MessageStatus.Cancelled));
    Assert.isNotNull(Listed.at(stopped, 0).reply.startedAt);
    Assert.isTrue(stopped.slice(1).every(t => Object.isNull(t.reply.startedAt)));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async stopsOnlyTheRunningReplyOfThoseNamedAndLetsTheWaitingOnesTakeTheirTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 1; };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    await host.until("the held first turn", () => host.adapter.holdUntilAbort, host.runs());

    const stopped = await host.engine.stopRunningAsync(new MessageIdsParams(sent.replies.map(t => t.id)));
    await host.engine.waitForIdle();

    Assert.areEqual(`${Listed.at(sent.replies, 0).id}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Completed, MessageStatus.Completed].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async stopsNeitherTheReplyThatEndedBeforeTheStopArrivedNorTheNextOneThatStarted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 2; };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    const pressed = new MessageIdsParams([Listed.at(sent.replies, 0).id]);
    await host.adapter.requested(2);
    await host.until("the held second turn", () => host.adapter.holdUntilAbort, host.runs());

    const stopped = await host.engine.stopRunningAsync(pressed);
    const after = await ReplyStopsTests.statusesAsync(host, sent.replies);
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual(0, stopped.length);
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Running, MessageStatus.Pending].join(","), after);
  }

  @TestMethod
  public async stopsANamedReplyThatBeganToWaitForAnAnswerAsStopWasChosenAndCancelsItsApproval(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "Bash", "npm test", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], team.map(t => t.id)));
    const asking = Listed.at(sent.replies, 0).id;
    await host.until("the approval", async () => (await host.approvals.listPendingAsync(asking)).length === 1, host.runs());

    const stopped = await host.engine.stopRunningAsync(new MessageIdsParams([asking]));
    const approvals = await host.approvals.listPendingAsync(asking);

    Assert.areEqual(`${asking}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.areEqual(0, approvals.length);
  }

  @TestMethod
  public async answersASecondStopOfTheSameRunningReplyOnceTheFirstHasEndedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 1; };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    const pressed = new MessageIdsParams([Listed.at(sent.replies, 0).id]);
    await host.until("the held first turn", () => host.adapter.holdUntilAbort, host.runs());

    const answers = await Promise.all([host.engine.stopRunningAsync(pressed), host.engine.stopRunningAsync(pressed)]);
    await host.engine.waitForIdle();
    const late = await host.engine.stopRunningAsync(pressed);

    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), answers.flat().map(t => t.status).join(","));
    Assert.areEqual(0, late.length);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Completed].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersOnceAStoppedWakeUpThatRanAheadHasEndedThoughAReplyBeforeItStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm test"));
    Assert.isNotNull(wake);
    wake.onInterrupt(() => wake.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("fake", null, null, null), null)));
    const woken = Listed.at(await host.messages.listOutlinesAsync(chat.id, Listed.at(sent.replies, 0).sequence), 0).id;
    await host.until("the running wake", async () => (await ReplyStopsTests.messageAsync(host, woken)).status === MessageStatus.Running, host.runs());

    const stopped = await host.engine.stopRunningAsync(new MessageIdsParams([woken]));
    const after = await ReplyStopsTests.statusesAsync(host, sent.replies);
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));

    Assert.areEqual(`${woken}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.areEqual([MessageStatus.Running, MessageStatus.Pending].join(","), after);
  }

  @TestMethod
  @TestData(false, false, "helper")
  @TestData(false, true, "helper,helper")
  @TestData(true, false, "helper")
  @TestData(true, true, "helper,helper")
  public async stopsTheHelperOfAnEndedReplyWithTheChatAndLeavesItsOwnStopToTryAgain(isEarlier: boolean, refuses: boolean, asked: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = team;
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    const stops: string[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await ReplyStopsTests.startHelperAsync(ReplyStopsTests.listenerOf(host), "helper", stops, refuses);
      host.adapter.holdUntilAbort = host.adapter.requests.length === 2;
    };
    const first = await host.engine.sendAsync(new MessageSendParams(chat.id, isEarlier ? "@Alice go" : "@Alice @Bob go", null, null, [],
      isEarlier ? [alice.id] : team.map(t => t.id)));
    let running = first.replies.at(1);
    if (isEarlier) {
      await host.engine.waitForIdle();
      running = (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go on", null, null, [], [bob.id]))).replies.at(0);
    }
    await host.adapter.requested(2);
    await host.until("the held second turn", () => host.adapter.holdUntilAbort, host.runs());

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    const together = stops.join();
    const ended = await host.engine.cancelAsync(new MessageIdParams(Listed.at(first.replies, 0).id));

    Assert.areEqual([running?.id, ...refuses ? [] : [ended.id]].join(), stopped.map(t => t.reply.id).join());
    Assert.areEqual("helper", together);
    Assert.areEqual(asked, stops.join());
    Assert.areEqual(MessageStatus.Completed, ended.status);
    Assert.areEqual(refuses ? 1 : 0, host.log.lines.filter(t => t.startsWith("A stopped reply couldn't")).length);
  }

  @TestMethod
  public async stopsWithTheChatAHelperThatStartsAgainOnceItsReplyWasReleasedWhileTheNextReplyWorks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    const stops: string[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.afterDetails = () => {
      listeners.push(ReplyStopsTests.listenerOf(host));
      host.adapter.holdUntilAbort = host.adapter.requests.length === 2;
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(2);
    await host.until("the held second turn", () => host.adapter.holdUntilAbort, host.runs());

    await ReplyStopsTests.startHelperAsync(Listed.at(listeners, 0), "helper", stops, false);
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await Listed.at(listeners, 0).onTaskEndedAsync(new TaskEnd("helper", BackgroundTaskStatus.Stopped, null));
    await host.until("the release", () => !host.registry.uses.isUsed("fake"));
    const nothing = await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(chat.id)), ServiceException);

    Assert.areEqual("helper", stops.join());
    Assert.areEqual([Listed.at(sent.replies, 1).id, Listed.at(sent.replies, 0).id].join(), stopped.map(t => t.reply.id).join());
    Assert.areEqual(ErrorCode.Conflict, nothing.info.name);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async saysThatItStoppedOnlyTheHelpersOfAReplyThatWasStoppedEarlier(isAnotherWorking: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", ...isAnotherWorking ? ["Bob"] : []);
    const stops: string[] = [];
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, team.map(t => `@${t.name}`).join(" "), null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    const listener = ReplyStopsTests.listenerOf(host);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    await host.adapter.requested(sent.replies.length);

    await ReplyStopsTests.startHelperAsync(listener, "helper", stops, true);
    await host.until("the refused stop's line", () => host.log.lines.some(t => t.startsWith("A stopped reply couldn't")));
    const refused = stops.join();
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await listener.onTaskEndedAsync(new TaskEnd("helper", BackgroundTaskStatus.Stopped, null));
    await host.engine.waitForIdle();

    Assert.areEqual("helper|helper,helper", [refused, stops.join()].join("|"));
    Assert.areEqual([...sent.replies.slice(1).map(t => `${t.id} Cancelled false`), `${Listed.at(sent.replies, 0).id} Cancelled true`].join(),
      stopped.map(t => `${t.reply.id} ${t.reply.status} ${t.helpersOnly}`).join());
  }

  @TestMethod
  public async stopsTheHelpersThatWorkOnInAChatWithoutARunningReplyAndSaysWhenOneRefuses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const stops: string[] = [];
    const listeners: ITurnListener[] = [];
    const replies: Message[] = [];
    host.adapter.afterDetails = async () => {
      const listener = ReplyStopsTests.listenerOf(host);
      await ReplyStopsTests.startHelperAsync(listener, `helper-${String(listeners.push(listener))}`, stops, true);
    };
    for (const place of [chat, other]) {
      const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(place.id, "go", null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      replies.push(...sent.replies);
      await host.engine.waitForIdle();
    }

    const refusal = await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(chat.id)), ServiceException);
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await Listed.at(listeners, 0).onTaskEndedAsync(new TaskEnd("helper-1", BackgroundTaskStatus.Stopped, null));
    const nothing = await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(chat.id)), ServiceException);

    Assert.areEqual(ErrorCode.ProviderError, refusal.info.name);
    Assert.areEqual(`${Listed.at(replies, 0).id}:${MessageStatus.Completed}`, stopped.map(t => `${t.reply.id}:${t.reply.status}`).join());
    Assert.areEqual("helper-1,helper-1", stops.join());
    Assert.areEqual(ErrorCode.Conflict, nothing.info.name);
  }

  @TestMethod
  public async leavesABackgroundCommandOfAnEndedReplyWorkingAndSaysThatNoReplyOrHelperWas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stops: string[] = [];
    host.adapter.afterDetails = () => ReplyStopsTests.listenerOf(host).onTaskStartedAsync(new TaskStart("watch", "npm run watch", () => {
      stops.push("watch");
      return Promise.resolve();
    }));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "go", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const nothing = await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(chat.id)), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, nothing.info.name);
    Assert.areEqual("No reply or helper was working in the chat.", nothing.info.message);
    Assert.areEqual("", stops.join());
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async stopsTheHelperOfAReplyWhoseTurnEndedBeforeItLeftItsPlace(isWholeChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    const asked = Promise.withResolvers<void>();
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await ReplyStopsTests.listenerOf(host).onTaskStartedAsync(new TaskStart("helper", "Explore", () => {
          asked.resolve();
          return Promise.resolve();
        }, "helper"));
    };
    const reached = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const findAsync = host.messages.findAsync.bind(host.messages);
    host.messages.findAsync = async (id, transaction) => {
      const found = await findAsync(id, transaction);
      if (found?.status === MessageStatus.Completed && !Object.isNull(found.teammateId)) {
        host.messages.findAsync = findAsync;
        reached.resolve();
        await gate.promise;
      }
      return found;
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    const [first, second] = [Listed.at(sent.replies, 0), Listed.at(sent.replies, 1)];
    await BoundedWait.endAsync(reached.promise);

    const stopping = isWholeChat ? host.engine.cancelChatAsync(new ChatIdParams(chat.id)) : host.engine.cancelAsync(new MessageIdParams(first.id));
    try {
      await BoundedWait.endAsync(asked.promise);
    }
    finally {
      gate.resolve();
    }
    const stopped = await stopping;
    await host.engine.waitForIdle();

    Assert.areEqual([MessageStatus.Completed, isWholeChat ? MessageStatus.Cancelled : MessageStatus.Completed].join(),
      await ReplyStopsTests.statusesAsync(host, sent.replies));
    Assert.areEqual(isWholeChat ? `${second.id} false,${first.id} true` : first.id,
      stopped instanceof Message ? stopped.id : stopped.map(t => `${t.reply.id} ${t.helpersOnly}`).join());
    Assert.areEqual(isWholeChat ? 1 : 2, host.adapter.requests.length);
  }

  @TestMethod
  public async sendsAStopAndSendMessageThoughTheHelperOfAnEndedReplyIsStillStoppingAndThenRefuses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    const refusal = Promise.withResolvers<void>();
    void refusal.promise.catch(() => undefined);
    const stops: string[] = [];
    let before = -1;
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await ReplyStopsTests.listenerOf(host).onTaskStartedAsync(new TaskStart("helper", "Explore", () => {
          stops.push("helper");
          return refusal.promise;
        }, "helper"));
      host.adapter.holdUntilAbort = host.adapter.requests.length === 2;
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(2);
    await host.until("the held second turn", () => host.adapter.holdUntilAbort, host.runs());

    try {
      await BoundedWait.endAsync(host.engine.addWaitingAsync(new WaitingMessageAddParams(
        new MessageSendParams(chat.id, "@Bob now", null, null, [], [Listed.at(team, 1).id]), MessageDelivery.StopAndSend)));
      await BoundedWait.endAsync(host.adapter.requested(3));
      before = host.log.lines.filter(t => t.startsWith("A stopped reply couldn't")).length;
    }
    finally {
      refusal.reject(new RangeError("still busy"));
    }
    await host.engine.waitForIdle();

    Assert.areEqual([MessageStatus.Completed, MessageStatus.Cancelled].join(), await ReplyStopsTests.statusesAsync(host, sent.replies));
    Assert.areEqual("helper", stops.join());
    Assert.areEqual("0,1", [before, host.log.lines.filter(t => t.startsWith("A stopped reply couldn't")).length].join());
  }

  private static async startHelperAsync(listener: ITurnListener, id: string, stops: string[], refusesFirst: boolean): Promise<void> {
    await listener.onTaskStartedAsync(new TaskStart(id, "Explore", () => {
      stops.push(id);
      return refusesFirst && stops.length === 1 ? Promise.reject(new RangeError("still busy")) : Promise.resolve();
    }, id));
  }

  private static listenerOf(host: CoreHost): ITurnListener {
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    return listener;
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async statusesAsync(host: CoreHost, replies: readonly Message[]): Promise<string> {
    return (await Promise.all(replies.map(t => ReplyStopsTests.messageAsync(host, t.id)))).map(t => t.status).join(",");
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const found = await host.messages.findAsync(id);
    Assert.isNotNull(found);
    return found;
  }
}
