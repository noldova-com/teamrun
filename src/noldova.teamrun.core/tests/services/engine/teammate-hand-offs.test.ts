/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, Resources, SignInCheck, TurnDetail, TurnOutcome, UsageLimit } from "@noldova/teamrun.core";
import {
  type Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  AuthStatus,
  ChatMemberModeParams,
  ChatPlanFirstParams,
  ChatResponder,
  ChatResponderParams,
  type ChatStoppedReply,
  type Chat,
  ChatIdParams,
  ChatMemberParams,
  DetailKind,
  ErrorCode,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageIdParams,
  MessageListParams,
  MessageSender,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  OrganizationChat,
  OrganizationParent,
  PermissionPayload,
  PermissionRisk,
  ProviderEnabledParams,
  ProviderIdParams,
  ReplyPlan,
  RequestedSettings,
  SenderEnvironment,
  type Teammate,
  TeammateCreateParams,
  TeammateFallback,
  TeammateIdParams,
  TeammatePlaceParams,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingDelivery } from "../../fixtures/failing-delivery.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

class SentTurn {
  public readonly token: string | null;
  public readonly replies: readonly string[];

  public constructor(token: string | null, replies: readonly string[]) {
    this.token = token;
    this.replies = replies;
  }
}

class ServiceRefusal {
  public readonly code: string;
  public readonly message: string;

  public constructor(code: string, message: string) {
    this.code = code;
    this.message = message;
  }
}

class PublishedEvent {
  public readonly name: string;
  public readonly payload: JsonValue;

  public constructor(name: string, payload: JsonValue) {
    this.name = name;
    this.payload = payload;
  }
}

@TestClass
export class TeammateHandOffsTests {
  private static readonly accept: ApprovalOption = new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);

  @TestMethod
  public async startsNoOneFromAReplyStoppedAfterItsAnswerAndNotesWhoItWouldHaveHandedOffTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob please review, done."]];
    host.checkpoints.holds = "compare";
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.until("the held compare", () => host.checkpoints.compares.length === 1, host.runs());

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    const reply = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(reply);

    Assert.areEqual(reply.id, stopped.map(t => t.reply.id).join());
    Assert.areEqual(MessageStatus.Cancelled, reply.status);
    Assert.areEqual(Resources.formatHandOffStopped(["Bob"]), reply.details.at(-1)?.text);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async cancelsAReplyStoppedAfterItsCompletedWriteAndBeforeItsHandOffAndStartsNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob please review, done."]];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name === EventName.MessageUpdated && stops.length === 0 && Message.fromJson(event.payload).status === MessageStatus.Completed)
          stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
      }
    });

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const stopped = (await Promise.all(stops)).flat();
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    const reply = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(reply);

    Assert.areEqual(reply.id, stopped.map(t => t.reply.id).join());
    Assert.areEqual(MessageStatus.Cancelled, reply.status);
    Assert.areEqual(Resources.formatHandOffStopped(["Bob"]), reply.details.at(-1)?.text);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async keepsAReplyStoppedDuringItsTurnThatTheProviderStillCompletedCompletedAndStartsNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob please review, done."]];
    host.adapter.holdUntilAbort = true;
    host.adapter.outcomeOnAbort = TurnOutcome.Completed;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.adapter.requested(1);

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    const reply = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(reply);

    Assert.areEqual(0, stopped.length);
    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.areEqual(Resources.formatHandOffStopped(["Bob"]), reply.details.at(-1)?.text);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async handsOffToTheTeammateAReplyMentionsWithTheReplyAsItsContext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Bob please review, done."], ["Looks good"]];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const [, first, second] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.areEqual(2, host.adapter.requests.length);
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    Assert.isDefined(first);
    Assert.isDefined(second);
    Assert.areEqual(aliceReply.id, first.id);
    Assert.areEqual("Bob", first.mentions.map(t => t.name).join(","));
    const mention = first.mentions[0];
    Assert.isDefined(mention);
    Assert.areEqual(bob.id, mention.teammateId);
    Assert.areEqual(bob.id, second.teammateId);
    Assert.areEqual(first.id, second.inReplyTo);
    Assert.areEqual(MessageStatus.Completed, second.status);
    Assert.isNotNull(second.startedAt);
    Assert.isNotNull(first.endedAt);
    Assert.isTrue(second.startedAt >= first.endedAt);
    Assert.areEqual(0, second.mentions.length);
    const bobRequest = host.adapter.requests[1];
    Assert.isDefined(bobRequest);
    Assert.areEqual(Resources.formatTeammateInstructions("Bob's role", Resources.defaultCommand, false, null, bobRequest.scratchDirectory), bobRequest.instructions);
    Assert.isTrue(bobRequest.prompt.includes("You are @Bob, a teammate in this TeamRun chat."));
    Assert.isTrue(bobRequest.prompt.includes("User: @Alice start"));
    Assert.isTrue(bobRequest.prompt.endsWith("\n\n@Alice hands off to you:\n\n@Bob please review, done."));
    Assert.isFalse(bobRequest.prompt.includes("@Alice: @Bob please review, done."));
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)));
    Assert.areEqual(2, host.listener.count(EventName.StateInvalidated));
    Assert.isTrue(host.listener.events.some(t => t.name === EventName.MessageCreated && JSON.stringify(t.payload).includes(second.id)));
    Assert.isTrue(host.listener.events.some(t => t.name === EventName.MessageUpdated
      && Message.fromJson(t.payload).id === first.id && Message.fromJson(t.payload).mentions.length === 1));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async startsNoOneForATeammateAReplyNamesInsideASentenceButKeepsTheMention(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["I sent its teammate, @Bob, a message."]];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await TeammateHandOffsTests.chatAsync(host, chat.id)).length);
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    const reply = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(reply);
    Assert.areEqual(bob.id, reply.mentions.map(t => t.teammateId).join(","));
    Assert.isFalse(reply.details.some(t => t.kind === DetailKind.Note));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)));
    Assert.isTrue(host.listener.events.some(t => t.name === EventName.MessageUpdated
      && Message.fromJson(t.payload).id === reply.id && Message.fromJson(t.payload).mentions.length === 1));
  }

  @TestMethod
  public async handsOffOnlyToTheTeammatesAReplyAddressesWhenItAlsoNamesOthersInPassing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob, charlie, dave] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie", "Dave");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(charlie);
    Assert.isDefined(dave);
    host.adapter.turnTexts = [["Charlie's notes are in.\n  @Bob please review what @Charlie wrote\nthen tell @Dave"], ["Reviewed"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const [, first, second, ...rest] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(first);
    Assert.isDefined(second);
    Assert.areEqual([bob.id, charlie.id, dave.id].join(","), first.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(bob.id, second.teammateId);
    Assert.areEqual(0, rest.length);
    Assert.areEqual(2, host.adapter.requests.length);
    for (const teammate of [charlie, dave])
      Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)), teammate.name);
  }

  @TestMethod
  public async handsOffByAFirstWordOnlyOneTeammatesNameBeginsWith(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, chatGpt, code] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Chat GPT", "Code Reviewer", "Code Writer");
    Assert.isDefined(alice);
    Assert.isDefined(chatGpt);
    Assert.isDefined(code);
    host.adapter.turnTexts = [["@Chat, then @Code, please"], ["Chat here"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const [, first, second] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(first);
    Assert.isDefined(second);
    Assert.areEqual(chatGpt.id, first.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(chatGpt.id, second.teammateId);
    Assert.isFalse((await TeammateHandOffsTests.chatAsync(host, chat.id)).some(t => t.teammateId === code.id));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async handsOffOnlyToAPlainMentionInAReplyNotToNamesInQuotesOrCodeWhileThePersonsQuotedMentionStillCounts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob, ...others] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Opus", "Carol", "Dave");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    const reply = ["Sent Opus a message in her \"@Opus hi\" chat, and ask “@Carol” too.",
      "Run `@Dave hi`, then:", "```", "@Dave", "```", "@Bob please review"];
    host.adapter.turnTexts = [[reply.join("\n")], ["Looks good"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Ask \"@Alice\" to start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const [sent, first, second, ...rest] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(sent);
    Assert.isDefined(first);
    Assert.isDefined(second);
    Assert.areEqual(alice.id, sent.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(bob.id, first.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(bob.id, second.teammateId);
    Assert.areEqual(0, rest.length);
    Assert.areEqual(2, host.adapter.requests.length);
    for (const teammate of others)
      Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)), teammate.name);
  }

  @TestMethod
  public async startsAHandOffsNewTeammatesAfterTheQueueJoinsAQueuedReplyAndIgnoresASelfMention(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Alice noted.\n@Charlie, @Bob, over to you"], ["Bob here"], ["Charlie here"], ["As @Alice, I'm done"]];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1);
    Assert.areEqual("Alice,Bob,Charlie", replies.map(t => t.teammateName).join(","));
    Assert.areEqual("1,2,3", replies.map(t => t.sequence).join(","));
    const [aliceReply, bobReply, charlieReply] = replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    Assert.isDefined(charlieReply);
    Assert.areEqual("Alice,Charlie,Bob", aliceReply.mentions.map(t => t.name).join(","));
    Assert.areEqual(sent.sent.id, bobReply.inReplyTo);
    Assert.areEqual(aliceReply.id, charlieReply.inReplyTo);
    Assert.isNotNull(charlieReply.startedAt);
    Assert.isNotNull(bobReply.endedAt);
    Assert.isTrue(charlieReply.startedAt >= bobReply.endedAt);
    Assert.areEqual(3, host.adapter.requests.length);
    const bobRequest = host.adapter.requests[1];
    const charlieRequest = host.adapter.requests[2];
    Assert.isDefined(bobRequest);
    Assert.isDefined(charlieRequest);
    Assert.areEqual([
      "You are @Bob, a teammate in this TeamRun chat. What was said before:",
      "User: @Alice @Bob go",
      "@Alice: @Alice noted.\n@Charlie, @Bob, over to you",
      "@Alice hands off to you:",
      "@Charlie, @Bob, over to you"
    ].join("\n\n"), bobRequest.prompt);
    Assert.isTrue(charlieRequest.prompt.includes("@Bob: Bob here"));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice once more", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const last = (await TeammateHandOffsTests.chatAsync(host, chat.id)).at(-1);
    Assert.isDefined(last);
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Alice", last.mentions.map(t => t.name).join(","));
    Assert.isFalse(last.details.some(t => t.kind === DetailKind.Note));
  }

  @TestMethod
  public async closesAQueuedReplysPromptWithEachHandOffItJoined(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob, charlie] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(charlie);
    host.adapter.turnTexts = [["@Charlie check the parser"], ["Fixed the docs.\n@Charlie check the docs"], ["Both checked"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob @Charlie go", null, null, [], [alice.id, bob.id, charlie.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("Alice,Bob,Charlie", (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1).map(t => t.teammateName).join(","));
    Assert.areEqual(3, host.adapter.requests.length);
    const charlieRequest = host.adapter.requests[2];
    Assert.isDefined(charlieRequest);
    Assert.areEqual([
      "You are @Charlie, a teammate in this TeamRun chat. What was said before:",
      "User: @Alice @Bob @Charlie go",
      "@Bob: Fixed the docs.\n@Charlie check the docs",
      "@Alice hands off to you:",
      "@Charlie check the parser",
      "@Bob hands off to you:",
      "@Charlie check the docs"
    ].join("\n\n"), charlieRequest.prompt);
  }

  @TestMethod
  public async startsANewReplyForATeammateWhoseQueuedReplyHasEndedOrWasCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob, charlie] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(charlie);
    host.adapter.turnTexts = [["Bob done"], ["@Bob, @Charlie please check"], ["Bob checked"], ["Charlie checked"]];
    const cancelled: Promise<Message>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 2 && cancelled.length === 0) {
        const queued = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === charlie.id);
        Assert.isDefined(queued);
        cancelled.push(host.engine.cancelAsync(new MessageIdParams(queued.id)));
      }
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice @Charlie go", null, null, [], [bob.id, alice.id, charlie.id]));
    await host.engine.waitForIdle();
    await cancelled[0];

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1);
    Assert.areEqual("Bob,Alice,Charlie,Bob,Charlie", replies.map(t => t.teammateName).join(","));
    const [, aliceReply, cancelledReply, bobAgain, charlieAgain] = replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(cancelledReply);
    Assert.isDefined(bobAgain);
    Assert.isDefined(charlieAgain);
    Assert.areEqual(MessageStatus.Cancelled, cancelledReply.status);
    Assert.areEqual(`${aliceReply.id},${aliceReply.id}`, [bobAgain.inReplyTo, charlieAgain.inReplyTo].join(","));
    Assert.areEqual(4, host.adapter.requests.length);
    const handOffRequest = host.adapter.requests[2];
    Assert.isDefined(handOffRequest);
    Assert.areEqual("@Alice hands off to you:\n\n@Bob, @Charlie please check", handOffRequest.prompt);
  }

  @TestMethod
  public async countsAJoinedReplysHandOffsFromTheLongestChainItJoined(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Bob over to you"], ["@Charlie please check"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1);
    Assert.areEqual("Alice,Bob", replies.map(t => t.teammateName).join(","));
    Assert.areEqual(2, host.adapter.requests.length);
    const bobReply = replies[1];
    Assert.isDefined(bobReply);
    Assert.areEqual(Resources.formatChainStopped(1), bobReply.details.find(t => t.kind === DetailKind.Note)?.text);
  }

  @TestMethod
  public async startsNoOneForARemovedOrUnavailableTeammateOrForTheDefaultProvidersReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob, charlie] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(charlie);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(bob, other.id));
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    await host.providers.checkAsync(new ProviderIdParams(other.id));
    await host.teammates.deleteAsync(new TeammateIdParams(charlie.id));
    host.adapter.detailTexts = ["@Bob, @Charlie: over to you"];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(4, (await TeammateHandOffsTests.chatAsync(host, chat.id)).length);
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    const aliceStored = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(aliceStored);
    Assert.areEqual("Bob", aliceStored.mentions.map(t => t.name).join(","));
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)));
    Assert.areEqual(0, host.engine.activeRunCount);

    host.adapter.detailTexts = ["Ask @Alice"];
    const asked = await host.engine.sendAsync(new MessageSendParams(chat.id, "Who knows?", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    Assert.areEqual(3, host.adapter.requests.length);
    const defaultReply = asked.replies[0];
    Assert.isDefined(defaultReply);
    const defaultStored = await host.messages.findAsync(defaultReply.id);
    Assert.isNotNull(defaultStored);
    Assert.areEqual(0, defaultStored.mentions.length);
    Assert.areEqual(6, (await TeammateHandOffsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  @TestData("off", "is turned off")
  @TestData("signed out", "is signed out")
  @TestData("gone", "is of a kind TeamRun doesn't have")
  @TestData("deleted", "was deleted")
  public async saysWhyATeammateDidNotStartToThePersonAndOnceToTheTeammateThatHandedOver(provider: string, reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const team = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    const [alice, bob] = [Listed.at(team, 0), Listed.at(team, 1)];
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(bob, other.id));
    if (provider === "off")
      await host.providers.setEnabledAsync(new ProviderEnabledParams(other.id, false));
    if (provider === "signed out") {
      host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
      await host.providers.checkAsync(new ProviderIdParams(other.id));
    }
    if (provider === "gone")
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE providers SET kind = 'gone', json = json_set(json, '$.kind', 'gone') WHERE id = ?", [other.id]));
    if (provider === "deleted")
      await host.providers.deleteAsync(new ProviderIdParams(other.id));
    host.adapter.detailTexts = ["@Bob: over to you"];

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const [, reply, wake, told, ...rest] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    const note = `Bob didn't start: its provider ${reason}.`;
    Assert.areEqual(JSON.stringify([alice.id, MessageStatus.Completed, ["Bob"], note, { source: "handOff" }]),
      JSON.stringify([reply?.teammateId, reply?.status, reply?.mentions.map(t => t.name), reply?.details.at(-1)?.text, reply?.details.at(-1)?.payload]));
    Assert.isTrue(JSON.stringify(wake?.details[0]?.payload).includes("\"name\":\"Bob\",\"ending\":\"unanswered\""), JSON.stringify(wake?.details[0]?.payload));
    Assert.areEqual(`Your last reply handed work to Bob, and nobody took it. ${note} TeamRun won't try again by itself. Go on without that answer, `
      + "ask another teammate, or say so to the person. If nothing is left to do, end your turn.", wake?.details[0]?.text);
    Assert.areEqual(JSON.stringify([alice.id, Resources.unreachedNote, note]), JSON.stringify([told?.teammateId, told?.details[0]?.text, told?.details.at(-1)?.text]));
    Assert.areEqual("0 2 0", `${rest.length} ${host.adapter.requests.length} ${host.engine.activeRunCount}`);
  }

  @TestMethod
  public async handsOverToTheOneThatCanAnswerAndSaysWhyTheOtherDidNotStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const team = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(Listed.at(team, 1), other.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(other.id, false));
    host.adapter.turnTexts = [["@Bob, @Charlie: over to you"], ["Done."], ["Fine."]];

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [Listed.at(team, 0).id]));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).filter(t => !Object.isNull(t.teammateId));
    Assert.areEqual("Alice,Charlie,Alice", replies.map(t => t.teammateName).join());
    Assert.areEqual("Bob didn't start: its provider is turned off.", replies[0]?.details.at(-1)?.text);
  }

  @TestMethod
  public async stopsTheChainAfterFourHandOffsByDefaultWithOneNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob yours"], ["@Alice yours"], ["@Bob yours"], ["@Alice yours"], ["@Bob yours"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1);
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual("Alice,Bob,Alice,Bob,Alice", replies.map(t => t.teammateName).join(","));
    Assert.isTrue(replies.every(t => t.status === MessageStatus.Completed));
    const notes = replies.flatMap(t => t.details.filter(detail => detail.kind === DetailKind.Note));
    Assert.areEqual(1, notes.length);
    const note = notes[0];
    const lastReply = replies[4];
    Assert.isDefined(note);
    Assert.isDefined(lastReply);
    Assert.areEqual("The chain stopped after 4 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.", note.text);
    Assert.areEqual(JSON.stringify({ source: "handOff" }), JSON.stringify(note.payload));
    Assert.areEqual(note.sequence, lastReply.details.length - 1);
    Assert.areEqual("Bob", lastReply.mentions.map(t => t.name).join(","));
  }

  @TestMethod
  public async addsNoChainNoteForANameInPassingOnceTheLimitIsReached(): Promise<void> {
    let limit = 0;
    await using host = await CoreHost.createAsync(false, false, undefined, () => limit);
    const chat = await host.createChatAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["I asked @Bob"], ["@Bob yours"], ["Thanks, @Alice"]];
    const send = async (): Promise<Message> => {
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
      await host.engine.waitForIdle();
      const latest = (await TeammateHandOffsTests.chatAsync(host, chat.id)).at(-1);
      Assert.isDefined(latest);
      return latest;
    };

    const none = await send();
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual("Bob", none.mentions.map(t => t.name).join(","));
    Assert.isFalse(none.details.some(t => t.kind === DetailKind.Note));
    limit = 1;
    const last = await send();
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Bob", last.teammateName);
    Assert.areEqual("Alice", last.mentions.map(t => t.name).join(","));
    Assert.isFalse((await TeammateHandOffsTests.chatAsync(host, chat.id)).some(t => t.details.some(detail => detail.kind === DetailKind.Note)));
  }

  @TestMethod
  public async readsTheLimitAtEachHandOffAndStartsNoOneAtZero(): Promise<void> {
    let limit = 0;
    await using host = await CoreHost.createAsync(false, false, undefined, () => limit);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob yours"], ["Only @Alice"], ["@Bob yours"], ["@Alice yours"]];
    const send = async (): Promise<Message> => {
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
      await host.engine.waitForIdle();
      const latest = (await TeammateHandOffsTests.chatAsync(host, chat.id)).at(-1);
      Assert.isDefined(latest);
      return latest;
    };

    const none = await send();
    Assert.areEqual(1, host.adapter.requests.length);
    const noneNote = none.details.at(-1);
    Assert.isDefined(noneNote);
    Assert.areEqual("Teammates' mentions start no one: the limit in Settings › TeamRun is 0 hand-offs. Mention a teammate to go on.", noneNote.text);
    const self = await send();
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isFalse(self.details.some(t => t.kind === DetailKind.Note));
    limit = 1;
    const stopped = await send();
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.areEqual("Bob", stopped.teammateName);
    const stoppedNote = stopped.details.at(-1);
    Assert.isDefined(stoppedNote);
    Assert.areEqual("The chain stopped after 1 hand-off. You can change this limit in Settings › TeamRun. Mention a teammate to go on.", stoppedNote.text);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async runsTheQueuedRepliesWhenAHandOffFailsAndTakesTheNextSend(thrownAsError: boolean): Promise<void> {
    const failure = "The limit could not be read.";
    await using host = await CoreHost.createAsync(false, false, undefined, () => { throw thrownAsError ? new Error(failure) : failure; });
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Charlie yours"]];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    const ended = await host.engine.waitForIdle().then(() => null, (error: unknown) => error);

    Assert.areEqual(failure, String(ended instanceof Error ? ended.message : ended));
    Assert.areEqual(2, host.adapter.requests.length);
    const [aliceReply, bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    const aliceStored = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(aliceStored);
    Assert.areEqual(MessageStatus.Completed, aliceStored.status);
    const bobStored = await host.messages.findAsync(bobReply.id);
    Assert.isNotNull(bobStored);
    Assert.areEqual(MessageStatus.Completed, bobStored.status);
    Assert.areEqual(3, (await TeammateHandOffsTests.chatAsync(host, chat.id)).length);
    Assert.areEqual(0, host.engine.activeRunCount);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "after", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async startsNoOneFromAFailedOrCancelledReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    host.adapter.detailTexts = ["@Bob take it"];
    host.adapter.outcome = TurnOutcome.Failed;
    const failed = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(1, host.adapter.requests.length);
    const failedReply = failed.replies[0];
    Assert.isDefined(failedReply);
    const failedStored = await host.messages.findAsync(failedReply.id);
    Assert.isNotNull(failedStored);
    Assert.areEqual(MessageStatus.Failed, failedStored.status);

    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.holdUntilAbort = true;
    const held = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice again", null, null, [], [alice.id]));
    const heldReply = held.replies[0];
    Assert.isDefined(heldReply);
    await host.adapter.requested(2);
    await host.until("the hand-off detail", async () => {
      const current = await host.messages.findAsync(heldReply.id);
      Assert.isNotNull(current);
      return current.details.some(t => t.text === "@Bob take it");
    }, host.runs());
    await host.engine.cancelAsync(new MessageIdParams(heldReply.id));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
    const heldStored = await host.messages.findAsync(heldReply.id);
    Assert.isNotNull(heldStored);
    Assert.areEqual(MessageStatus.Cancelled, heldStored.status);
    Assert.areEqual(4, (await TeammateHandOffsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  public async stopCancelsTheRunningChainedReplyAndTheQueuedOnesAndRefusesSendsUntilThen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob, @Charlie, go"], ["Bob working"]];
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 2; };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.until("the held third turn", () => host.adapter.holdUntilAbort, host.runs());
    const [, , bobReply, charlieReply] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(bobReply);
    Assert.isDefined(charlieReply);
    Assert.areEqual(MessageStatus.Pending, charlieReply.status);
    const provider = await host.providerOfAsync();
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "busy", new RequestedSettings("fake", null, null), provider.id)),
      ServiceException);

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    Assert.areEqual([bobReply.id, charlieReply.id].join(","), stopped.map(t => t.reply.id).join(","));
    Assert.areEqual(2, host.adapter.requests.length);
    const bob = await host.messages.findAsync(bobReply.id);
    Assert.isNotNull(bob);
    Assert.areEqual(MessageStatus.Cancelled, bob.status);
    const charlie = await host.messages.findAsync(charlieReply.id);
    Assert.isNotNull(charlie);
    Assert.areEqual(MessageStatus.Cancelled, charlie.status);
    Assert.isNull(charlie.startedAt);
    Assert.areEqual(0, host.engine.activeRunCount);
    host.adapter.afterDetails = null;
    host.adapter.holdUntilAbort = false;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "after", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async cancelsAndListsTheRepliesAHandOffStoresWhenStopLandsDuringItsTransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Bob please review"], ["Bob working"]];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (message.teammateId === bob.id && stops.length === 0)
        stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
      return insert(message, transaction);
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.until("the hand-off's Stop", () => stops.length === 1, host.runs());
    const stop = stops[0];
    Assert.isDefined(stop);
    const stopped = await stop;
    await host.engine.waitForIdle();

    const [, aliceReply, bobReply] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    Assert.areEqual(MessageStatus.Completed, aliceReply.status);
    Assert.areEqual(bob.id, bobReply.teammateId);
    Assert.areEqual(MessageStatus.Cancelled, bobReply.status);
    Assert.isNull(bobReply.startedAt);
    Assert.areEqual(bobReply.id, stopped.map(t => t.reply.id).join(","));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async listsAReplyAHandOffStoresOnlyInTheFirstOfTwoStopsThatLandDuringItsTransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Bob please review"], ["Bob working"]];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (message.teammateId === bob.id && stops.length === 0)
        stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)),
          host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
      return insert(message, transaction);
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.until("the hand-off's Stops", () => stops.length === 2, host.runs());
    const [first, second] = await Promise.all(stops);
    await host.engine.waitForIdle();

    const [, , bobReply] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(first);
    Assert.isDefined(second);
    Assert.isDefined(bobReply);
    Assert.areEqual(MessageStatus.Cancelled, bobReply.status);
    Assert.areEqual(`${bobReply.id}|`, `${first.map(t => t.reply.id).join(",")}|${second.map(t => t.reply.id).join(",")}`);
  }

  @TestMethod
  public async asksForAChainedTurnsApprovalsOnItsOwnReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["@Bob run it"], ["Ran it"]];
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    const aliceReply = sent.replies[0];
    Assert.isDefined(aliceReply);
    await host.until("the approval", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    const [aliceApproval] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(aliceApproval);
    await host.engine.decideAsync(new ApprovalDecideParams(aliceApproval.id, "accept"));
    await host.until("the teammate awaiting approval", async () => (await TeammateHandOffsTests.chatAsync(host, chat.id))[2]?.status === MessageStatus.AwaitingApproval, host.runs());

    const chained = (await TeammateHandOffsTests.chatAsync(host, chat.id))[2];
    Assert.isDefined(chained);
    Assert.areEqual(bob.id, chained.teammateId);
    const pending = await host.approvals.listPendingAsync(chained.id);
    Assert.areEqual(1, pending.length);
    const chainedApproval = pending[0];
    Assert.isDefined(chainedApproval);
    Assert.areEqual("Run tests", chainedApproval.summary);
    await host.engine.decideAsync(new ApprovalDecideParams(chainedApproval.id, "accept"));
    await host.engine.waitForIdle();
    const decided = await host.messages.findAsync(chained.id);
    Assert.isNotNull(decided);
    Assert.areEqual(MessageStatus.Completed, decided.status);
    Assert.isTrue(decided.details.some(t => t.text === "decided accept"));
  }

  @TestMethod
  public async runsTheRepliesQueuedBehindAReplyThatWaitsOnThePersonsAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    const [aliceReply, bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    await host.until("Alice's ask", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;

    await host.until("Bob's reply while Alice's ask waits", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed,
      host.runs());
    const waiting = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(waiting);
    Assert.areEqual(MessageStatus.AwaitingApproval, waiting.status);
    Assert.isTrue(waiting.details.some(t => t.kind === DetailKind.Note && t.text === Resources.wentAheadNote));
    const [ask] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
    const answered = await host.messages.findAsync(aliceReply.id);
    Assert.isNotNull(answered);
    Assert.areEqual(MessageStatus.Completed, answered.status);
    Assert.isTrue(answered.details.some(t => t.text === "decided accept"));
  }

  @TestMethod
  public async keepsATeammatesNextReplyBehindItsOwnReplyThatWaitsOnThePersonsAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["Alice done"], ["@Alice check it"], ["Alice checked"]];
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    const [aliceReply, bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    await host.until("Alice's ask", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;
    await host.until("Bob's hand-off to Alice", async () => (await TeammateHandOffsTests.chatAsync(host, chat.id)).length === 4, host.runs());
    await host.until("Bob's reply", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed, host.runs());

    const queued = (await TeammateHandOffsTests.chatAsync(host, chat.id))[3];
    Assert.isDefined(queued);
    Assert.areEqual(alice.id, queued.teammateId);
    Assert.areEqual(MessageStatus.Pending, queued.status);
    Assert.areEqual(2, host.adapter.requests.length);
    const [ask] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
    Assert.areEqual(3, host.adapter.requests.length);
    const first = await host.messages.findAsync(aliceReply.id);
    const second = await host.messages.findAsync(queued.id);
    Assert.isNotNull(first);
    Assert.isNotNull(second);
    Assert.areEqual(MessageStatus.Completed, first.status);
    Assert.areEqual(MessageStatus.Completed, second.status);
  }

  @TestMethod
  public async startsWorkThatJoinsTheChatAfterTheRepliesThatWentAheadEndedWhileAReplyStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const ops = await host.createChatAsync(project, "Ops");
    const [alice, bob, carol] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Carol");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(carol);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    const [aliceReply, bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    await host.until("Alice's ask", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;
    await host.until("Bob's reply", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed, host.runs());
    const joined: MessageSendResult[] = [];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.startsWith("Carol's role") === true && joined.length === 0)
        joined.push(await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob again", null, null, [], [bob.id], null,
          SenderEnvironment.read(request.environment), false)));
    };

    await host.engine.sendAsync(new MessageSendParams(ops.id, "@Carol ask Bob", null, null, [], [carol.id]));
    await host.until("the joined send's reply while Alice's ask waits", async () => {
      const [reply] = joined.at(0)?.replies ?? [];
      return !Object.isUndefined(reply) && (await host.messages.findAsync(reply.id))?.status === MessageStatus.Completed;
    }, host.runs());

    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(aliceReply.id))?.status);
    const [ask] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(aliceReply.id))?.status);
  }

  @TestMethod
  public async showsATeammateWhoseReplyWentAheadTheWaitingReplyAsItEndedInItsNextPrompt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, carol, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Carol", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(carol);
    Assert.isDefined(bob);
    host.adapter.turnTexts = [["Alice ran the tests"], ["Carol checked the docs"], ["Bob done"], ["Bob again"]];
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Carol @Bob go", null, null, [], [alice.id, carol.id, bob.id]));
    const [aliceReply, , bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    await host.until("Alice's ask", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;
    await host.until("Bob's reply", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed, host.runs());
    const [ask] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob next", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    const next = host.adapter.requests.at(-1);
    Assert.isDefined(next);
    Assert.isNotNull(next.resumeNativeSessionId);
    Assert.areEqual(JSON.stringify([true, false]),
      JSON.stringify([next.prompt.includes("Alice ran the tests"), next.prompt.includes("Carol checked the docs")]));
  }

  @TestMethod
  public async asksBeforeAHandOffStartsATeammateInAModeThatAllowsMoreThanTheSendersAndStartsItOnlyOnceAllowed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "bypass");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "bypass"), card.summary);
    Assert.areEqual(PermissionRisk.High, PermissionPayload.fromJson(card.payload).risk);
    Assert.areEqual(1, host.adapter.requests.length);
    const asking = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(asking);
    Assert.isNotNull(asking.startedAt);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    const bobReply = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(bobReply);
    Assert.areEqual(asking.startedAt, bobReply.startedAt);
    Assert.areEqual("Bob done", bobReply.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(""));
    Assert.areEqual(MessageStatus.Completed, bobReply.status);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(1, sent.replies.length);
  }

  @TestMethod
  public async endsAHandOffToAModeThatAllowsMoreWithoutItsTurnWhenThePersonDenies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "edit");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.denyOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(1, host.adapter.requests.length);
    const bobReply = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(bobReply);
    Assert.areEqual(MessageStatus.Completed, bobReply.status);
    Assert.isTrue(bobReply.details.some(t => t.text === Resources.formatHandOffModeNotAllowed("Bob", "edit", "Alice", "plan")));
  }

  @TestMethod
  public async asksBeforeAHandOffFromATeammateWhoseProviderIsGoneAndNamesItsModeAsUnknown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "bypass");
    const gone = new FakeProviderAdapter("gone");
    gone.modeIds = ["ask"];
    gone.turnTexts = [["@Bob go on"]];
    gone.holdTurn = () => {
      host.registry.unregister("gone");
      return Promise.resolve();
    };
    host.registry.register(gone);
    const provider = await host.createProviderAsync("gone", "Gone");
    const alice = await host.teammates.findAsync(chat.alice);
    Assert.isNotNull(alice);
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(alice, provider.id));
    host.adapter.turnTexts = [["Bob done"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.denyOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(0, host.adapter.requests.length);
    const bobReply = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(bobReply);
    Assert.isTrue(bobReply.details.some(t => t.text === Resources.formatHandOffModeNotAllowed("Bob", "bypass", "Alice", "its provider's default mode")));
  }

  @TestMethod
  public async keepsAReplyStoppedAtItsHandOffCardCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "bypass");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());
    const asking = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.isDefined(asking);

    await host.engine.cancelAsync(new MessageIdParams(asking.id));
    await host.engine.waitForIdle();

    const stopped = await host.messages.findAsync(asking.id);
    Assert.areEqual(MessageStatus.Cancelled, stopped?.status);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAQueuedReplyStartsWhenAHandOffItJoinedComesFromAModeThatAllowsLessThanItsTrigger(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "bypass", "bypass");
    const alice = await host.teammates.findAsync(chat.alice);
    Assert.isNotNull(alice);
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", "Carol's role", alice.providerId, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, carol.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, carol.id, "ask"));
    host.adapter.turnTexts = [["@Bob go on"], ["@Bob check this too"], ["Bob done"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Carol go", null, null, [], [chat.alice, carol.id]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual("Carol, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAUsageHandOffStartsTheNextTeammateInAModeThatAllowsMoreThanTheOneThatRanOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "bypass");
    const alice = await host.teammates.findAsync(chat.alice);
    Assert.isNotNull(alice);
    const spare = await host.createProviderAsync("fake", "Spare");
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(bob, spare.id));
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { usageHandOffs: [bob.id] }));
    host.adapter.turnTexts = [["Bob done"]];
    host.adapter.limits.set(alice.providerId, new UsageLimit(null));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice one", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.limits.delete(alice.providerId);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice two", null, null, [], [alice.id]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual("Alice, in plan", PermissionPayload.fromJson(card.payload).details[0]?.value);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    const bobReply = (await TeammateHandOffsTests.chatAsync(host, chat.id)).find(t => t.teammateId === bob.id);
    Assert.areEqual(MessageStatus.Completed, bobReply?.status);
  }

  @TestMethod
  public async startsAHandOffToATeammateThatPlansFirstWithoutACardSinceItsPlanIsAskedFor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "bypass");
    host.adapter.planMode = "plan";
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAHandOffFromATeammateWhosePlanAwaitsApprovalAsFromItsPlanMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "ask");
    host.adapter.planMode = "plan";
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, bob.id);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    const planning = "Alice, in its plan mode, until its plan is approved";
    Assert.areEqual(planning, PermissionPayload.fromJson(card.payload).details[0]?.value);
  }

  @TestMethod
  public async startsAHandOffFromATeammateWhosePlanWasApprovedAsFromItsOwnMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "ask");
    host.adapter.planMode = "plan";
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, bob.id);
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Plan, "Plan", new ReplyPlan([], null, "Fix it", false, true).toJson(), "plan-1")];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData("plan", "yolo")
  @TestData("edit", "yolo")
  public async asksBeforeAHandOffToAModeTeamRunDoesntKnowFromAnyModeButAnUnrestrictedOne(from: string, to: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, from, to);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "yolo"), card.summary);
  }

  @TestMethod
  public async asksBeforeAMessageFromTheCommandLineStartsATeammateAboveReadOnlyAndTellsItNoOneCheckedTheSender(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "bypass");
    host.adapter.turnTexts = [["Bob done"]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]), undefined, true);
    await host.until("the command line's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatCommandLineModeRequest("Bob", "bypass"), card.summary);
    Assert.isTrue(JSON.stringify(card.payload).includes(JSON.stringify(Resources.commandLineHandOffSide)), JSON.stringify(card.payload));
    Assert.areEqual(0, host.adapter.requests.length);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    const [sent] = (await TeammateHandOffsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.User);
    Assert.isDefined(sent);
    Assert.areEqual(JSON.stringify(MessageSender.fromCommandLine(chat.id).toJson()), JSON.stringify(Object.isNull(sent.sender) ? null : sent.sender.toJson()));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.isTrue(host.adapter.requests.every(t => t.prompt.includes(Resources.commandLineSenderPrefix)));
  }

  @TestMethod
  public async endsTheDefaultTeammatesReplyWithoutATurnWhenThePersonDeniesAMessageFromTheCommandLineAModeAboveReadOnly(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "plan");
    const requested = new RequestedSettings(host.adapter.descriptor.id, null, null, null, "ask");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Look around", requested, bob.providerId), undefined, true);
    await host.until("the command line's card", async () => (await TeammateHandOffsTests.defaultCardsAsync(host, chat.id)).length === 1, host.runs());

    const [card] = await TeammateHandOffsTests.defaultCardsAsync(host, chat.id);
    Assert.isDefined(card);
    const defaultTeammate = Resources.formatHandOffDefaultTeammate(host.adapter.descriptor.id);
    Assert.areEqual(Resources.formatCommandLineModeRequest(defaultTeammate, "ask"), card.summary);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.denyOptionId));
    await host.engine.waitForIdle();
    const written = JSON.stringify((await TeammateHandOffsTests.chatAsync(host, chat.id)).map(t => t.toJson()));
    Assert.isTrue(written.includes(JSON.stringify(Resources.formatCommandLineModeNotAllowed(defaultTeammate, "ask"))), written);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAHandOffToAnAgentThatListsNoModesYetAsARegistryAcpAgentBeforeItsFirstSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "ask");
    const agent = new FakeProviderAdapter("acp-agent");
    agent.turnTexts = [["Bob done"]];
    host.registry.register(agent);
    const provider = await host.createProviderAsync("acp-agent", "Agent");
    await host.teammates.updateAsync(TeammateHandOffsTests.onProvider(bob, provider.id));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "its provider's default mode"), card.summary);
    Assert.areEqual(0, agent.requests.length);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(1, agent.requests.length);
  }

  @TestMethod
  public async namesTheSavedModeOnTheCardOfAHandOffToAnAgentThatDoesntListIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "plan", "ask");
    const agent = new FakeProviderAdapter("acp-agent");
    agent.turnTexts = [["Bob done"]];
    host.registry.register(agent);
    const provider = await host.createProviderAsync("acp-agent", "Agent");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: provider.id, harness: Harness.Provider, mode: "yolo" }, bob.providerId));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", Resources.formatHandOffModeUnlisted("yolo")), card.summary);
    Assert.areEqual("Bob, in yolo, a mode TeamRun doesn't know", PermissionPayload.fromJson(card.payload).details[1]?.value);
  }

  @TestMethod
  public async asksBeforeAMessageFromAnotherChatStartsATeammateInAModeThatAllowsMoreThanTheSenders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.sentAsync(host, "ask", "bypass");

    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat, bob.id)).length === 1, host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "bypass"), card.summary);
    Assert.areEqual("Alice, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual(1, host.adapter.requests.length);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async startsATeammateAMessageFromAnotherChatAddressesInAModeNoHigherThanTheSendersWithoutACard(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.sentAsync(host, "edit", "ask");

    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.handOffCardsAsync(host, chat, bob.id)).length);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAMessageRelayedThroughAnotherChatStartsATeammateInAModeThatAllowsMoreThanTheFirstSenders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.sentAsync(host, "ask", "bypass");
    await host.until("Bob's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat, bob.id)).length === 1, host.runs());
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", "Carol's role", bob.providerId, Harness.Provider, null, null));
    const third = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(third.id, carol.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(third.id, carol.id, "bypass"));
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[1])
        await host.engine.sendAsync(new MessageSendParams(third.id, "@Carol ship it", null, null, [], [carol.id], null,
          SenderEnvironment.read(request.environment)));
    };
    const [bobs] = await TeammateHandOffsTests.handOffCardsAsync(host, chat, bob.id);
    Assert.isDefined(bobs);
    await host.engine.decideAsync(new ApprovalDecideParams(bobs.id, Resources.allowOnceOptionId));

    await host.until("Carol's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, third.id, carol.id)).length === 1, host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, third.id, carol.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Carol", "bypass"), card.summary);
    Assert.areEqual("Alice, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeAMessageNamingNoOneStartsTheOtherChatsDefaultTeammateInAModeThatAllowsMoreThanTheSenders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "ask");
    const other = await host.createChatAsync();
    await host.chats.setResponderAsync(new ChatResponderParams(other.id,
      new ChatResponder(null, new RequestedSettings("fake", null, null, null, "bypass"), bob.providerId)));
    host.adapter.turnTexts = [["Sent."], ["Checked."]];
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await host.engine.sendAsync(new MessageSendParams(other.id, "check the fix", null, null, [], [], null, SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice ask the other chat", null, null, [], [chat.alice]));

    await host.until("the default teammate's card", async () => (await TeammateHandOffsTests.defaultCardsAsync(host, other.id)).length === 1, host.runs());

    const [card] = await TeammateHandOffsTests.defaultCardsAsync(host, other.id);
    Assert.isDefined(card);
    const defaultTeammate = Resources.formatHandOffDefaultTeammate("fake");
    Assert.areEqual(Resources.formatHandOffModeRequest(defaultTeammate, "bypass"), card.summary);
    Assert.areEqual(["Alice, in ask", `${defaultTeammate}, in bypass`].join(), PermissionPayload.fromJson(card.payload).details.map(t => t.value).join());
    Assert.areEqual(1, host.adapter.requests.length);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async closesTheCardOfAHandOffToAModeThatAllowsMoreWhenTheChatsOwnModeTurnsReadOnlyWhileItWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "ask");
    const other = await host.createChatAsync();
    const respondAsync = (mode: string): Promise<Chat> => host.engine.setResponderAsync(new ChatResponderParams(other.id,
      new ChatResponder(null, new RequestedSettings("fake", null, null, null, mode), bob.providerId)));
    await respondAsync("bypass");
    host.adapter.turnTexts = [["Sent."], ["Checked."]];
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await host.engine.sendAsync(new MessageSendParams(other.id, "check the fix", null, null, [], [], null, SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice ask the other chat", null, null, [], [chat.alice]));
    await host.until("the default teammate's card", async () => (await TeammateHandOffsTests.defaultCardsAsync(host, other.id)).length === 1, host.runs());
    const [card] = await TeammateHandOffsTests.defaultCardsAsync(host, other.id);
    Assert.isDefined(card);

    await respondAsync("edit");
    const kept = await host.approvals.findAsync(card.id);
    await respondAsync("plan");
    const closed = await host.approvals.findAsync(card.id);
    await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)), ServiceException);
    await host.engine.waitForIdle();

    Assert.areEqual(`${ApprovalStatus.Pending} ${ApprovalStatus.Denied}`, `${kept?.status ?? ""} ${closed?.status ?? ""}`);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async asksBeforeTheDefaultTeammatesMessageStartsATeammateInAnotherChatInAModeThatAllowsMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, "ask", "bypass");
    const other = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, bob.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(other.id, bob.id, "bypass"));
    host.adapter.turnTexts = [["Sent."], ["Bob done"]];
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await host.engine.sendAsync(new MessageSendParams(other.id, "@Bob check the fix", null, null, [], [bob.id], null,
          SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "go", new RequestedSettings("fake", null, null, null, "ask"), bob.providerId, [], []));

    await host.until("Bob's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, other.id, bob.id)).length === 1, host.runs());

    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, other.id, bob.id);
    Assert.isDefined(card);
    Assert.areEqual(Resources.formatHandOffModeRequest("Bob", "bypass"), card.summary);
    Assert.areEqual(`${Resources.formatHandOffDefaultTeammate("fake")}, in ask`, PermissionPayload.fromJson(card.payload).details[0]?.value);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async passesOverAFallbackWhoseOnlyModeAllowsMoreThanTheTeammatesOwnWhenAHandedOffReplyContinuesAfterALimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.continuedAsync(host, "ask", "ask");
    const spare = host.registry.get("spare");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length);
    Assert.isTrue(spare instanceof FakeProviderAdapter && spare.requests.length === 0);
    const last = (await TeammateHandOffsTests.chatAsync(host, chat.id)).filter(t => t.teammateId === bob.id).at(-1);
    Assert.isDefined(last);
    const unkept = Resources.formatSustainEntryModeUnkept(Resources.formatStoppedAccount("Fake provider", "Spare"), "Bob");
    Assert.isTrue(last.details.some(t => t.text.includes(unkept)));
  }

  @TestMethod
  public async asksNothingMoreWhenAHandedOffReplyContinuesOnAFallbackInAModeNoHigherThanTheOneAllowed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.continuedAsync(host, "ask", "bypass");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.until("the hand-off's card", async () => (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length === 1,
      host.runs());
    const [card] = await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id);
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    await host.engine.waitForIdle();

    const replies = (await TeammateHandOffsTests.chatAsync(host, chat.id)).filter(t => t.teammateId === bob.id);
    Assert.areEqual(`${MessageStatus.Failed},${MessageStatus.Completed}`, replies.map(t => t.status).join(","));
    const last = replies.at(-1);
    Assert.isDefined(last);
    Assert.areEqual("Bob went on", last.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(""));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  @TestData("ask", "ask")
  @TestData("edit", "edit")
  @TestData("bypass", "bypass")
  @TestData("edit", "ask")
  @TestData("bypass", "plan")
  @TestData("bypass", "yolo")
  public async startsAHandOffToAModeThatAllowsNoMoreThanTheSendersWithoutACard(from: string, to: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, from, to);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [chat.alice]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.handOffCardsAsync(host, chat.id, bob.id)).length);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsNoManagerWhenTheReportsReplyWaitsInTheManagersOwnChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await TeammateHandOffsTests.placedTeammateAsync(host, "Lead");
    const report = await host.teammates.createAsync(new TeammateCreateParams("Report", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, report.id, OrganizationParent.teammate(lead.id), 0));
    const leadChat = await TeammateHandOffsTests.organizationChatAsync(host, lead);
    await host.chats.addMemberAsync(new ChatMemberParams(leadChat.id, report.id));
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(leadChat.id, "go", null, null, [], [], report.id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.until("the report's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());

    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await TeammateHandOffsTests.chatAsync(host, leadChat.id)).filter(t => t.author === MessageAuthor.TeamRun).length);
  }

  @TestMethod
  public async tellsAReportsManagerWhenTheReportsReplyWaitsOnThePersonsAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await TeammateHandOffsTests.placedTeammateAsync(host, "Lead");
    const report = await host.teammates.createAsync(new TeammateCreateParams("Report", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, report.id, OrganizationParent.teammate(lead.id), 0));
    const leadChat = await TeammateHandOffsTests.organizationChatAsync(host, lead);
    const reportChat = await TeammateHandOffsTests.organizationChatAsync(host, report);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(reportChat.id, "go", null, null, [], [], report.id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.until("the report's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());

    await host.until("the note in the lead's chat", async () => (await TeammateHandOffsTests.chatAsync(host, leadChat.id)).length > 0, host.runs());
    const [note] = await TeammateHandOffsTests.chatAsync(host, leadChat.id);
    Assert.isDefined(note);
    Assert.areEqual(MessageAuthor.TeamRun, note.author);
    const [line] = note.details;
    Assert.isDefined(line);
    Assert.areEqual(Resources.formatWaitingOnPerson("Report", reportChat.title, reportChat.id), line.text);
    Assert.areEqual(JSON.stringify({ source: "wentAhead", chatId: reportChat.id, messageId: reply.id, teammateName: "Report" }), JSON.stringify(line.payload));
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async writesNoNoteForAManagerWithoutAnOrganizationChatYet(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await TeammateHandOffsTests.placedTeammateAsync(host, "Lead");
    const report = await host.teammates.createAsync(new TeammateCreateParams("Report", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, report.id, OrganizationParent.teammate(lead.id), 0));
    const reportChat = await TeammateHandOffsTests.organizationChatAsync(host, report);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(reportChat.id, "go", null, null, [], [], report.id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.until("the report's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();

    const leadChat = await host.context.database.connection.runInTransactionAsync(async transaction =>
      await host.chats.findOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, lead.id), transaction));
    Assert.isNull(leadChat);
    Assert.isFalse(host.log.lines.some(t => t.startsWith(`The chat ${reportChat.id} waits for the person's answer`)));
  }

  @TestMethod
  public async logsByItsKindWhenTheWaitingRepliesNoteFailsAndRunsTheOtherRepliesAnyway(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    TeammateHandOffsTests.failOnce(host, EventName.DetailAppended);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go", null, null, [], [alice.id, bob.id]));
    const [aliceReply, bobReply] = sent.replies;
    Assert.isDefined(aliceReply);
    Assert.isDefined(bobReply);
    await host.until("Alice's ask", async () => (await host.approvals.listPendingAsync(aliceReply.id)).length === 1, host.runs());
    host.adapter.approvalAsk = null;
    await host.until("Bob's reply", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed, host.runs());

    Assert.isTrue(host.log.lines.includes(TeammateHandOffsTests.notTold(chat.id)));
    const [ask] = await host.approvals.listPendingAsync(aliceReply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async logsByItsKindWhenTheManagersNoteFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await TeammateHandOffsTests.placedTeammateAsync(host, "Lead");
    const report = await host.teammates.createAsync(new TeammateCreateParams("Report", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, report.id, OrganizationParent.teammate(lead.id), 0));
    await TeammateHandOffsTests.organizationChatAsync(host, lead);
    const reportChat = await TeammateHandOffsTests.organizationChatAsync(host, report);
    TeammateHandOffsTests.failOnce(host, EventName.MessageCreated);
    host.adapter.approvalAsk = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null, [TeammateHandOffsTests.accept]);
    const sent = await host.engine.sendAsync(new MessageSendParams(reportChat.id, "go", null, null, [], [], report.id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.until("the failed note", async () => host.log.lines.includes(TeammateHandOffsTests.notTold(reportChat.id)), host.runs());

    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async stopsAChainedReplyAloneSoItsMentionsStartNoOneWhileTheRepliesAlreadyWaitingKeepTheirTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob", "Charlie", "Dave");
    Assert.isDefined(alice);
    host.adapter.turnTexts = [["@Bob, @Charlie, go"], ["@Dave next"], ["Charlie done"]];
    host.adapter.afterDetails = () => { host.adapter.holdUntilAbort = host.adapter.requests.length === 2; };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.adapter.requested(2);
    await host.until("the held third turn", () => host.adapter.holdUntilAbort, host.runs());
    const [, , bobReply, charlieReply] = await TeammateHandOffsTests.chatAsync(host, chat.id);
    Assert.isDefined(bobReply);
    Assert.isDefined(charlieReply);

    const stopped = await host.engine.cancelAsync(new MessageIdParams(bobReply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    const charlieStored = await host.messages.findAsync(charlieReply.id);
    Assert.isNotNull(charlieStored);
    Assert.areEqual(MessageStatus.Completed, charlieStored.status);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Alice,Bob,Charlie", (await TeammateHandOffsTests.chatAsync(host, chat.id)).slice(1).map(t => t.teammateName).join(","));
  }

  @TestMethod
  public async refusesAHandOffWhoseChatsReplyEndsWhileItIsPlannedAndLeavesThatChatFree(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    const settings = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    const held = Promise.withResolvers<void>();
    const handOffs: Promise<ServiceException>[] = [];
    const lists = { counting: false, count: 0, reply: "" };
    host.adapter.holdTurn = async (request, signal) => {
      if (request === host.adapter.requests[0])
        return signal.aborted ? undefined : new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      if (request !== host.adapter.requests[1])
        return undefined;
      lists.counting = true;
      handOffs.push(Assert.throwsAsync(() => host.engine.sendAllowedAsync(new MessageSendParams(second.id, "@Bob take it", null, null, [], [bob.id], null,
        SenderEnvironment.read(request.environment)), "Bob"), ServiceException));
      return held.promise;
    };
    const listAsync = host.teammates.listAsync.bind(host.teammates);
    host.teammates.listAsync = async transaction => {
      if (lists.counting && ++lists.count === 2)
        await host.engine.cancelAsync(new MessageIdParams(lists.reply));
      return listAsync(transaction);
    };
    const [running] = (await host.engine.sendAsync(new MessageSendParams(second.id, "Check", settings, providerId))).replies;
    Assert.isDefined(running);
    lists.reply = running.id;
    await host.adapter.requested(1);

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice hand it to Bob", null, null, [], [alice.id]));
    await host.until("the hand-off", () => handOffs.length === 1, host.runs());
    const refused = await Promise.all(handOffs);
    held.resolve();
    await host.engine.waitForIdle();
    const after = await host.engine.sendAsync(new MessageSendParams(second.id, "Again", settings, providerId));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([new ServiceRefusal(ErrorCode.Conflict, Resources.replyEndedWhileSent)]),
      JSON.stringify(refused.map(t => new ServiceRefusal(t.info.name, t.message))));
    const runningStored = await host.messages.findAsync(running.id);
    Assert.isNotNull(runningStored);
    Assert.areEqual(MessageStatus.Cancelled, runningStored.status);
    Assert.isFalse((await TeammateHandOffsTests.chatAsync(host, second.id)).some(t => t.teammateId === bob.id));
    const afterReply = after.replies[0];
    Assert.isDefined(afterReply);
    const afterStored = await host.messages.findAsync(afterReply.id);
    Assert.isNotNull(afterStored);
    Assert.areEqual(MessageStatus.Completed, afterStored.status);
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesAHandOffWhoseSendersTurnEndsWhileItIsPlannedAndStoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    const handOffs: Promise<ServiceException>[] = [];
    const lists = { counting: false, count: 0, planned: false };
    host.adapter.holdTurn = async request => {
      if (request !== host.adapter.requests[0])
        return;
      lists.counting = true;
      handOffs.push(Assert.throwsAsync(() => host.engine.sendAllowedAsync(new MessageSendParams(second.id, "@Bob take it", null, null, [], [bob.id], null,
        SenderEnvironment.read(request.environment)), "Bob"), ServiceException));
      await host.until("the hand-off's second plan", () => lists.planned);
    };
    const listAsync = host.teammates.listAsync.bind(host.teammates);
    host.teammates.listAsync = async transaction => {
      if (lists.counting && ++lists.count === 2) {
        lists.planned = true;
        ChangeSignal.notify();
        await host.until("the sender's ended turn", () => host.engine.activeRunCount === 0);
      }
      return listAsync(transaction);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice hand it to Bob", null, null, [], [alice.id]));
    await host.until("the hand-off", () => handOffs.length === 1, host.runs());
    const refused = await Promise.all(handOffs);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([new ServiceRefusal(ErrorCode.Unauthorized, Resources.senderTurnEnded)]),
      JSON.stringify(refused.map(t => new ServiceRefusal(t.info.name, t.message))));
    Assert.isTrue(lists.planned);
    Assert.areEqual(0, (await TeammateHandOffsTests.chatAsync(host, second.id)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async announcesATeammatesSendFromItsTurnByItsTokenAndAbandonsItByItsId(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const third = await host.createChatAsync(project);
    const [alice] = await TeammateHandOffsTests.teamAsync(host, "Alice");
    Assert.isDefined(alice);
    host.adapter.holdUntilAbort = true;
    const tokenAfterAsync = async (send: MessageSendParams): Promise<SentTurn> => {
      const before = host.adapter.requests.length;
      const sent = await host.engine.sendAsync(send);
      await host.adapter.requested(before + 1);
      const request = host.adapter.requests.at(-1);
      Assert.isDefined(request);
      return new SentTurn(SenderEnvironment.read(request.environment), sent.replies.map(t => t.id));
    };
    const alicesTurn = await tokenAfterAsync(new MessageSendParams(first.id, "@Alice start", null, null, [], [alice.id]));
    const defaultTurn = await tokenAfterAsync(new MessageSendParams(third.id, "Tidy", new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id));
    const sendTo = (senderToken: string | null): MessageSendParams => new MessageSendParams(second.id, "Done", null, null, [], [alice.id], null, senderToken);

    const sendId = host.engine.announceSend(sendTo(alicesTurn.token));
    host.engine.abandonSend("send-1");
    const quiet = [host.engine.announceSend(sendTo(null)), host.engine.announceSend(sendTo("ended")), host.engine.announceSend(sendTo(defaultTurn.token))];
    for (const reply of [...alicesTurn.replies, ...defaultTurn.replies])
      await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([new PublishedEvent(EventName.MessageSending, { sendId, chatId: first.id, teammateId: alice.id, toChatId: second.id }),
      new PublishedEvent(EventName.MessageSendAbandoned, { sendId: "send-1" })]),
    JSON.stringify(host.listener.events.filter(t => t.name === EventName.MessageSending || t.name === EventName.MessageSendAbandoned)
      .map(t => new PublishedEvent(t.name, t.payload))));
    Assert.areEqual("null,null,null", quiet.map(String).join(","));
  }

  @TestMethod
  public async handsOffToTheTeammateAnAtNameInATeammatesOwnReplyNamesInAnOrganizationChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const builder = await TeammateHandOffsTests.placedTeammateAsync(host, "Builder");
    const reviewer = await TeammateHandOffsTests.placedTeammateAsync(host, "Reviewer");
    const chat = await TeammateHandOffsTests.organizationChatAsync(host, builder);
    host.adapter.turnTexts = [["@Reviewer please look, done."]];

    await host.engine.sendAsync(new MessageSendParams(chat.id, "Make the change.", null, null, [], [], builder.id));
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual(`${builder.id}:${reviewer.id}|${reviewer.id}:`,
      replies.map(t => `${t.teammateId ?? "none"}:${t.mentions.map(u => u.teammateId).join(",")}`).join("|"));
  }

  private static failOnce(host: CoreHost, name: EventName): void {
    let failed = false;
    FailingDelivery.on(host.events, {
      onEvent: event => {
        if (failed || event.name !== name || !JSON.stringify(event.payload).includes(Resources.wentAheadSource))
          return;
        failed = true;
        throw new RangeError("The window is gone.");
      }
    });
  }

  private static notTold(chatId: string): string {
    return Resources.formatWaitingNotTold(chatId, Resources.formatFailureKind(new RangeError("The window is gone.")));
  }

  private static async modedAsync(host: CoreHost, from: string, to: string): Promise<HandOffModes> {
    host.adapter.modeIds = ["ask", "plan", "edit", "bypass", "yolo"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.turnTexts = [["@Bob go on"], ["Bob done"]];
    const chat = await host.createChatAsync();
    const [alice, bob] = await TeammateHandOffsTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    for (const [teammate, mode] of [[alice, from], [bob, to]] as const) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    }
    return new HandOffModes(new HandOffChat(chat.id, alice.id), bob);
  }

  private static async sentAsync(host: CoreHost, from: string, to: string): Promise<SentModes> {
    const { chat, bob } = await TeammateHandOffsTests.modedAsync(host, from, from);
    const other = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, bob.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(other.id, bob.id, to));
    host.adapter.turnTexts = [["Sent."], ["Bob done"]];
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await host.engine.sendAsync(new MessageSendParams(other.id, "@Bob check the fix", null, null, [], [bob.id], null,
          SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice ask Bob", null, null, [], [chat.alice]));
    return new SentModes(other.id, bob);
  }

  private static async defaultCardsAsync(host: CoreHost, chatId: string): Promise<readonly Approval[]> {
    const replies = (await TeammateHandOffsTests.chatAsync(host, chatId)).filter(t => t.author === MessageAuthor.Provider && Object.isNull(t.teammateId));
    return (await Promise.all(replies.map(t => host.approvals.listPendingAsync(t.id)))).flat();
  }

  private static async handOffCardsAsync(host: CoreHost, chatId: string, teammateId: string): Promise<readonly Approval[]> {
    const replies = (await TeammateHandOffsTests.chatAsync(host, chatId)).filter(t => t.teammateId === teammateId);
    return (await Promise.all(replies.map(t => host.approvals.listPendingAsync(t.id)))).flat();
  }

  private static async continuedAsync(host: CoreHost, from: string, to: string): Promise<HandOffModes> {
    const moded = await TeammateHandOffsTests.modedAsync(host, from, to);
    const spare = new FakeProviderAdapter("spare");
    spare.modeIds = ["bypass"];
    spare.unrestrictedModes = ["bypass"];
    spare.turnTexts = [["Bob went on"]];
    host.registry.register(spare);
    const provider = await host.createProviderAsync("spare", "Spare");
    const bob = moded.bob;
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: true, fallbacks: [new TeammateFallback(provider.id)] }));
    host.adapter.holdTurn = request => {
      if (request.instructions?.startsWith("Bob's role") === true)
        host.adapter.limits.set(bob.providerId, new UsageLimit(null));
      return Promise.resolve();
    };
    return moded;
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static onProvider(teammate: Teammate, providerId: string): TeammateUpdateParams {
    return new TeammateUpdateParams(teammate.id, teammate.name, teammate.role, providerId, Harness.Provider, null, null);
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async placedTeammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const teammate = await host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, teammate.id, OrganizationParent.person, 0));
    return teammate;
  }

  private static async organizationChatAsync(host: CoreHost, teammate: Teammate): Promise<Chat> {
    return await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, teammate.id));
  }
}

class HandOffChat {
  public readonly id: string;
  public readonly alice: string;

  public constructor(id: string, alice: string) {
    this.id = id;
    this.alice = alice;
  }
}

class SentModes {
  public readonly chat: string;
  public readonly bob: Teammate;

  public constructor(chat: string, bob: Teammate) {
    this.chat = chat;
    this.bob = bob;
  }
}

class HandOffModes {
  public readonly chat: HandOffChat;
  public readonly bob: Teammate;

  public constructor(chat: HandOffChat, bob: Teammate) {
    this.chat = chat;
    this.bob = bob;
  }
}
