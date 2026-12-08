/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, TurnOutcome } from "@noldova/teamrun.core";
import { ConversationIdParams, ConversationMemberParams, Harness, Message, MessageIdParams, MessageSendParams, MessageStatus, type Teammate,
  TeammateCreateParams, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ReplyStopsTests {
  @TestMethod
  public async freezesQueuedSettingsAndStopsTheWholeSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "old role", provider.id, Harness.Provider, "old", null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const charlie = await host.teammates.createAsync(new TeammateCreateParams("Charlie", null, provider.id, Harness.Provider, null, null));
    host.adapter.afterDetails = async () => {
      await host.teammates.updateAsync(new TeammateUpdateParams(alice.id, "Renamed", "new role", provider.id, Harness.Provider, "new", null));
      await host.conversations.addMemberAsync(new ConversationMemberParams(conversation.id, charlie.id));
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Bob @Alice go", null, null, [], [bob.id, alice.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(Resources.formatTeammateInstructions("old role", Resources.defaultCommand, false, null, host.adapter.requests.at(1)?.scratchDirectory ?? null),
      host.adapter.requests.at(1)?.instructions);
    Assert.areEqual("old", host.adapter.requests[1]!.requested.model);
    Assert.areEqual("Alice", (await host.messages.findAsync(sent.replies[1]!.id))?.teammateName);
    host.adapter.afterDetails = null;
    host.adapter.holdUntilAbort = true;
    const held = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Bob @Renamed again", null, null, [], [bob.id, alice.id]));
    await host.adapter.requested(3);
    Assert.areEqual(3, host.adapter.requests.length);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(conversation.id, "busy", null, null, [], [], bob.id)), ServiceException);
    await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.isTrue((await Promise.all(held.replies.map(t => host.messages.findAsync(t.id)))).every(t => t?.status === MessageStatus.Cancelled));
    Assert.isNotNull((await host.messages.findAsync(held.replies[0]!.id))!.startedAt);
    Assert.isNull((await host.messages.findAsync(held.replies[1]!.id))!.startedAt);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async continuesAfterAFailedReplyAndRefusesToStopACompletedReplyWhileTheChatStillStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    host.adapter.outcome = TurnOutcome.Failed;
    const failed = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue((await Promise.all(failed.replies.map(t => host.messages.findAsync(t.id)))).every(t => t?.status === MessageStatus.Failed));
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 4; };
    const held = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob retry", null, null, [], [alice.id, bob.id]));
    await host.adapter.requested(4);
    Assert.areEqual(4, host.adapter.requests.length);
    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(held.replies[0]!.id)), ServiceException);
    const stopped = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));
    Assert.areEqual(`${held.replies[1]!.id}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(held.replies[0]!.id))?.status);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(held.replies[1]!.id))?.status);
    await Assert.throwsAsync(() => host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id)), ServiceException);
  }

  @TestMethod
  public async stopsAWorkingReplyAloneAndTheNextWaitingReplyTakesItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 1; };
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    await host.until("the held first turn", () => host.adapter.holdUntilAbort, host.runs());

    const stopped = await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]!.id));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Completed, MessageStatus.Completed].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAReplyItsOwnStopAlreadyStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[1]!.id));

    const stopped = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));

    Assert.areEqual([sent.replies[0]!.id, sent.replies[2]!.id].join(","), stopped.map(t => t.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersASecondChatStopWithNoneOfTheRepliesAnOverlappingOneIsEnding(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const first = host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));
    const second = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));
    const stopped = await first;

    Assert.areEqual(sent.replies.map(t => t.id).join(","), stopped.map(t => t.id).join(","));
    Assert.areEqual(String.empty, second.map(t => t.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAWorkingReplyWhoseOwnStopIsStillEndingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const own = host.engine.cancelAsync(new MessageIdParams(sent.replies[0]!.id));
    const stopped = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));
    await own;

    Assert.areEqual(sent.replies[1]!.id, stopped.map(t => t.id).join(","));
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async answersTheChatsStopWithoutAWorkingReplyThatCompletedAsTheStopReachedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob");
    host.adapter.holdUntilAbort = true;
    host.adapter.outcomeOnAbort = TurnOutcome.Completed;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const stopped = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));

    Assert.areEqual(sent.replies[1]!.id, stopped.map(t => t.id).join(","));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
  }

  @TestMethod
  public async takesAWaitingReplyOutOfTheQueueAtOnceAndEndsTheSendWhenTheLastOneStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const left = await host.engine.cancelAsync(new MessageIdParams(sent.replies[1]!.id));
    const working = (await host.messages.findAsync(sent.replies[0]!.id))!.status;
    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(sent.replies[1]!.id)), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]!.id));
    await host.adapter.requested(2);
    const last = await host.engine.cancelAsync(new MessageIdParams(sent.replies[2]!.id));
    const runs = host.engine.activeRunCount;
    host.adapter.holdUntilAbort = false;
    const next = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice again", null, null, [], [team[0]!.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, left.status);
    Assert.isNull(left.startedAt);
    Assert.areEqual(0, left.details.length);
    Assert.areEqual(MessageStatus.Running, working);
    Assert.areEqual(MessageStatus.Cancelled, last.status);
    Assert.areEqual(0, runs);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([MessageStatus.Cancelled, MessageStatus.Cancelled, MessageStatus.Cancelled].join(","), await ReplyStopsTests.statusesAsync(host, sent.replies));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(next.replies[0]!.id))!.status);
  }

  @TestMethod
  public async stopsTheWholeChatWithTheWorkingReplyAndSeveralWaiting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const team = await ReplyStopsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Alice @Bob @Charlie go", null, null, [], team.map(t => t.id)));
    await host.adapter.requested(1);

    const stopped = await host.engine.cancelConversationAsync(new ConversationIdParams(conversation.id));

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(sent.replies.map(t => t.id).join(","), stopped.map(t => t.id).join(","));
    Assert.isTrue(stopped.every(t => t.status === MessageStatus.Cancelled));
    Assert.isNotNull(stopped[0]!.startedAt);
    Assert.isTrue(stopped.slice(1).every(t => Object.isNull(t.startedAt)));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async statusesAsync(host: CoreHost, replies: readonly Message[]): Promise<string> {
    return (await Promise.all(replies.map(t => host.messages.findAsync(t.id)))).map(t => t!.status).join(",");
  }
}
