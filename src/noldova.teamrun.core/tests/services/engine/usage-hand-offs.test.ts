/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, TurnOutcome, UsageLimit } from "@noldova/teamrun.core";
import {
  type Approval, type Chat, ChatMemberModeParams, ChatMemberParams, Harness, type Message, MessageAuthor, MessageIdParams, MessageListParams,
  MessageSendParams, MessageStatus, PermissionPayload, type Provider, ProviderEnabledParams, SenderEnvironment, type Teammate, TeammateCreateParams,
  TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { EarlierOrganizationChat } from "../../fixtures/earlier-organization-chat.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class UsageHandOffsTests {
  private static readonly hour: number = 3_600_000;

  @TestMethod
  public async handsTheTurnOffAtItsStartWhileSustainIsOffAndTheNextTeammateAnswersTheSameMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "two");

    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Completed,Rita:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const asked = messages.filter(t => t.author === MessageAuthor.User).at(-1);
    const answer = messages.at(-1);
    Assert.areEqual(asked?.id, answer?.inReplyTo);
    Assert.areEqual(1, answer?.details.filter(t => t.text === "Working").length);
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("two") === true);
    Assert.areEqual("model-r", host.adapter.requests[1]?.requested.model);
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, rita.id)));
  }

  @TestMethod
  public async movesTheTurnToASustainEntryFirstAndHandsItOffOnlyOnceEveryEntryIsOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", other, []);
    const listed = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(listed.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    const sam = await UsageHandOffsTests.teammateAsync(host, "Sam", spare, []);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "on the entry");
    await UsageHandOffsTests.runOut(host, chat, sam, null);
    await UsageHandOffsTests.ask(host, chat, bob, "every entry out");

    Assert.areEqual([work.id, spare.id, spare.id, spare.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Completed,Bob:Completed,Sam:Failed,Bob:Completed,Rita:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
  }

  @TestMethod
  public async skipsATeammateStillOutOrUnableToStartAndNeverHandsBackToOneThatRanOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const off = await host.createProviderAsync("fake", "Off");
    const other = await host.createProviderAsync("fake", "Other");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const dana = await UsageHandOffsTests.teammateAsync(host, "Dana", off, []);
    const carol = await UsageHandOffsTests.teammateAsync(host, "Carol", other, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita, dana, carol]);
    const back = await host.teammates.updateAsync(TeammateUpdateParams.of(rita.id, { usageHandOffs: [bob.id] }));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    await UsageHandOffsTests.runOut(host, chat, back, null);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "to whoever has usage");
    await UsageHandOffsTests.ask(host, chat, back, "back to Bob");

    Assert.areEqual([spare.id, work.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Rita:Failed,Bob:Failed,Bob:Completed,Carol:Completed,Rita:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Carol"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
    Assert.areEqual(Resources.formatUsageNoOneLeft("Rita"), (await UsageHandOffsTests.linesAsync(host, chat, false)).join("|"));
  }

  @TestMethod
  public async handsNothingOffInAnOrganizationChatButStillUsesItsTeammatesOwnFallback(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", other, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    const sue = await UsageHandOffsTests.teammateAsync(host, "Sue", work, [rita]);
    const backed = await host.teammates.updateAsync(TeammateUpdateParams.of(sue.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    const bobs = await host.createChatAsync();
    const sues = await host.createChatAsync();
    await EarlierOrganizationChat.takeAsync(host, bobs, bob);
    await EarlierOrganizationChat.takeAsync(host, sues, backed);
    await UsageHandOffsTests.runOut(host, bobs, bob, null);

    await UsageHandOffsTests.ask(host, bobs, bob, "still out");
    await UsageHandOffsTests.ask(host, sues, backed, "on the entry");

    Assert.areEqual("Bob:Failed,Bob:Completed", await UsageHandOffsTests.repliesAsync(host, bobs));
    Assert.areEqual("Sue:Completed", await UsageHandOffsTests.repliesAsync(host, sues));
    Assert.areEqual([work.id, work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(0, (await UsageHandOffsTests.linesAsync(host, bobs, true)).length);
  }

  @TestMethod
  public async handsOffToTheFirstTeammateInTheListsOrderWhenSeveralHaveUsageLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const carol = await UsageHandOffsTests.teammateAsync(host, "Carol", other, []);
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita, carol]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "first on the list");

    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
  }

  @TestMethod
  public async endsTheReplyWithTheNoOneLeftLineAndStartsNothingWhenEveryTeammateOnTheListIsOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, rita, null);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "anyone");

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Rita:Failed,Bob:Failed,Bob:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageNoOneLeft("Bob"), (await UsageHandOffsTests.linesAsync(host, chat, false)).join("|"));
    Assert.areEqual(0, (await UsageHandOffsTests.linesAsync(host, chat, true)).length);
  }

  @TestMethod
  public async endsTheReplyWithTheLimitsNoteWhenTheHandOffWouldPassTheChainsLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    const carol = await UsageHandOffsTests.teammateAsync(host, "Carol", other, []);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    host.adapter.turnTexts = [[], ["@Bob over to you"]];

    await UsageHandOffsTests.ask(host, chat, carol, "start the chain");

    Assert.areEqual([work.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Carol:Completed,Bob:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageChainStopped("Bob", 1), (await UsageHandOffsTests.linesAsync(host, chat, false)).join("|"));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, rita.id)));
  }

  @TestMethod
  public async letsTheTeammateAlreadyAnsweringTheMessageAnswerItOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Rita both", null, null, [], [bob.id, rita.id]));
    await host.engine.waitForIdle();

    Assert.areEqual([work.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(1, (await UsageHandOffsTests.repliesAsync(host, chat)).split(",").filter(t => t.startsWith("Rita:")).length);
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
  }

  @TestMethod
  public async runsTheTeammatesOwnTurnsAgainOnceItsUsageResets(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, new Date(UsageHandOffsTests.hour).toISOString());
    await UsageHandOffsTests.ask(host, chat, bob, "while out");

    host.timer.jump(UsageHandOffsTests.hour + 1);
    await UsageHandOffsTests.ask(host, chat, bob, "after the reset");

    Assert.areEqual([work.id, spare.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Completed,Rita:Completed,Bob:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(1, (await UsageHandOffsTests.linesAsync(host, chat, true)).length);
  }

  @TestMethod
  public async handsNothingOffWhenTheLimitIsHitDuringATurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);

    await UsageHandOffsTests.runOut(host, chat, bob, null);

    Assert.areEqual(work.id, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(0, [...await UsageHandOffsTests.linesAsync(host, chat, true), ...await UsageHandOffsTests.linesAsync(host, chat, false)].length);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, rita.id)));
  }

  @TestMethod
  public async runsTheTurnOutOfUsageAsBeforeWhenTheListIsEmpty(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, []);
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "again");

    Assert.areEqual([work.id, work.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
  }

  @TestMethod
  public async keepsTheChainThroughAHandOffSoTheTeammateTakesNoEntryItAlreadyTriedThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const listed = await UsageHandOffsTests.teammateAsync(host, "Alice", work, []);
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of(listed.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", other, [alice]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    host.adapter.limits.set(work.id, new UsageLimit(new Date(UsageHandOffsTests.hour).toISOString()));
    host.adapter.turnTexts = [[], [], ["@Bob over to you"]];
    host.adapter.afterDetails = (): void => {
      if (host.adapter.requests.length !== 3)
        return;
      host.adapter.limits.delete(work.id);
      host.timer.jump(UsageHandOffsTests.hour + 1);
    };

    await UsageHandOffsTests.ask(host, chat, alice, "start the chain");

    Assert.areEqual([other.id, work.id, spare.id, spare.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Alice:Failed,Alice:Completed,Bob:Completed,Alice:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Alice"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
  }

  @TestMethod
  public async queuesNothingAfterALimitInTheMiddleOfATurnWithNoEntryLeftAndHandsOffAtTheNextTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", other, []);
    const listed = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(listed.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(spare.id, new UsageLimit(null));

    await UsageHandOffsTests.ask(host, chat, bob, "until every entry is out");
    const before = await UsageHandOffsTests.repliesAsync(host, chat);
    host.adapter.limits.clear();
    await UsageHandOffsTests.ask(host, chat, bob, "after");

    Assert.areEqual("Bob:Failed,Bob:Failed", before);
    Assert.areEqual([work.id, spare.id, other.id].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Failed,Bob:Completed,Rita:Completed", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
  }

  @TestMethod
  public async endsTheReplyStoppedWithNoNextReplyWhenStopComesWhileTheCandidatesAreRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    const before = new Set((await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.id));
    const list = host.teammates.listAsync.bind(host.teammates);
    const stops: Promise<Message>[] = [];
    host.teammates.listAsync = async (transaction?: SqlTransaction): Promise<readonly Teammate[]> => {
      if (!Object.isUndefined(transaction) || stops.length > 0)
        return list(transaction);
      const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.author === MessageAuthor.Provider && !before.has(t.id));
      if (!Object.isUndefined(reply))
        stops.push(host.engine.cancelAsync(new MessageIdParams(reply.id)));
      return list(transaction);
    };

    await UsageHandOffsTests.ask(host, chat, bob, "stopped");
    await Promise.all(stops);

    Assert.areEqual(1, stops.length);
    Assert.areEqual(work.id, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Cancelled", await UsageHandOffsTests.repliesAsync(host, chat));
    Assert.areEqual(0, [...await UsageHandOffsTests.linesAsync(host, chat, true), ...await UsageHandOffsTests.linesAsync(host, chat, false)].length);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, rita.id)));
  }

  @TestMethod
  public async stopsTheNextTeammatesReplyWhenStopComesWhileTheHandOffIsWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    const update = host.messages.updateAsync.bind(host.messages);
    const stops: Promise<Message>[] = [];
    host.messages.updateAsync = async (message: Message, transaction?: SqlTransaction): Promise<void> => {
      await update(message, transaction);
      if (message.teammateId === bob.id && message.status === MessageStatus.Completed && stops.length === 0)
        stops.push(host.engine.cancelAsync(new MessageIdParams(message.id)));
    };

    await UsageHandOffsTests.ask(host, chat, bob, "stopped");
    await Promise.all(stops);

    Assert.areEqual(1, stops.length);
    Assert.areEqual(work.id, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual("Bob:Failed,Bob:Completed,Rita:Cancelled", await UsageHandOffsTests.repliesAsync(host, chat));
  }

  @TestMethod
  public async handsOffWhenTheOnlyFallbackWithUsageLeftCantKeepTheTeammatesModeInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["read"];
    host.adapter.readOnlyModes = ["read"];
    const other = new FakeProviderAdapter("other");
    other.modeIds = ["edit"];
    other.editsUnaskedModes = ["edit"];
    host.registry.register(other);
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("other", "Spare");
    const extra = await host.createProviderAsync("fake", "Extra");
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", extra, []);
    const listed = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(listed.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    await UsageHandOffsTests.runOut(host, chat, bob, null);

    await UsageHandOffsTests.ask(host, chat, bob, "next turn");

    Assert.areEqual(0, other.requests.length);
    Assert.areEqual(Resources.formatUsageHandedOff("Bob", "Rita"), (await UsageHandOffsTests.linesAsync(host, chat, true)).join("|"));
    Assert.isTrue((await UsageHandOffsTests.repliesAsync(host, chat)).endsWith("Rita:Completed"));
  }

  @TestMethod
  @TestData(false, "Bob", "didn't start: ", false)
  @TestData(true, "Rita", "failed: ", false)
  @TestData(false, "Bob", "didn't start: ", true)
  @TestData(true, "Rita", "failed: ", true)
  public async tellsTheTeammateThatSentAMessageWhenNoOneHasUsageLeftOrTheOneItWasHandedToFails(hasUsage: boolean, name: string, words: string, wakes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, chat] = [await host.createChatAsync(), await host.createChatAsync()];
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const alice = await UsageHandOffsTests.teammateAsync(host, "Alice", await host.createProviderAsync("fake", "Other"), []);
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", spare, []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", work, [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    if (!hasUsage)
      await UsageHandOffsTests.runOut(host, chat, rita, null);
    const sends: Promise<unknown>[] = [];
    host.adapter.error = "It broke.";
    host.adapter.holdTurn = async request => {
      host.adapter.outcome = request.instructions?.includes("Work as Rita") === true ? TurnOutcome.Failed : TurnOutcome.Completed;
      if (request.instructions?.includes("Work as Alice") === true && sends.length === 0)
        sends.push(host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob fix it", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment), wakes)));
      await Promise.all(sends);
    };

    await UsageHandOffsTests.ask(host, first, alice, "ask Bob");
    const noticesAsync = async (): Promise<readonly string[]> => (await host.messages.listAsync(new MessageListParams(first.id, null)))
      .filter(t => t.sender?.chatId === chat.id).map(t => t.details[0]?.text ?? String.empty);
    await host.until("the notice", async () => (await noticesAsync()).length === 1);
    await host.engine.waitForIdle();

    const notices = await noticesAsync();
    Assert.areEqual(1, notices.length);
    Assert.isTrue(notices[0]?.includes(`@${name}'s reply (message `) ?? false, notices[0]);
    Assert.isTrue(notices[0]?.includes(`) ${words}`) ?? false, notices[0]);
    const last = (await host.messages.listAsync(new MessageListParams(chat.id, null))).findLast(t => t.author === MessageAuthor.Provider);
    Assert.areEqual(`${name}:${wakes}`, `${last?.teammateName}:${last?.isAwaited}`);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async watchesTheReplyThatStandsInWhileItRunsSoThatARestartFindsIt(wakes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, chat] = [await host.createChatAsync(), await host.createChatAsync()];
    const alice = await UsageHandOffsTests.teammateAsync(host, "Alice", await host.createProviderAsync("fake", "Other"), []);
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", await host.createProviderAsync("fake", "Spare"), []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", await host.createProviderAsync("fake", "Work"), [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    let sent = false;
    const [held, reached] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.includes("Work as Rita") === true) {
        reached.resolve();
        await held.promise;
      }
      else if (!sent) {
        sent = true;
        await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob fix it", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment), wakes));
      }
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await reached.promise;
    const ritas = (await host.messages.listAsync(new MessageListParams(chat.id, null))).findLast(t => t.teammateId === rita.id);
    const watched = (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM chatWakes WHERE state = 'Waiting'")))
      .map(t => JsonReader.parse(t.readString("json")).readStringArray("watchedIds").join());
    held.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(ritas?.id, watched.join(";"));
  }

  @TestMethod
  public async putsTheReplyThatStandsInIntoAWatchThatFollowedAContinuedReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, chat] = [await host.createChatAsync(), await host.createChatAsync()];
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", await host.createProviderAsync("fake", "Spare"), []);
    const carol = await UsageHandOffsTests.teammateAsync(host, "Carol", await host.createProviderAsync("fake", "Other"), []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", await host.createProviderAsync("fake", "Work"), [rita]);
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    const [held, reached] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = () => {
      reached.resolve();
      return held.promise;
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Carol @Bob fix it", null, null, [], [carol.id, bob.id]));
    await reached.promise;
    const bobs = sent.replies.find(t => t.teammateId === bob.id)?.id ?? String.empty;
    const wake = { id: "w1", kind: "Reply", chatId: first.id, sourceMessageId: "m1", watchedChatId: chat.id, watchedIds: ["r9", bobs], state: "Waiting", text: null,
      hop: null, createdAt: "t", turns: 2, continued: [{ from: "r1", to: bobs }, { from: "r2", to: "r9" }], quiet: true };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      [wake.id, wake.chatId, wake.state, JSON.stringify(wake)]));

    held.resolve();
    await host.engine.waitForIdle();

    const ritas = (await host.messages.listAsync(new MessageListParams(chat.id, null))).findLast(t => t.teammateId === rita.id)?.id;
    const [stored] = (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM chatWakes WHERE id = 'w1'")))
      .map(t => JsonReader.parse(t.readString("json")));
    Assert.areEqual(JSON.stringify(["r9", ritas]), JSON.stringify(stored?.readStringArray("watchedIds")));
    Assert.areEqual(JSON.stringify([{ from: "r1", to: ritas }, { from: "r2", to: "r9" }]), JSON.stringify(stored?.readObjectArray("continued").map(t => t.toJson())));
  }

  @TestMethod
  public async asksBeforeAStandInStartsInAModeThatAllowsMoreThanTheTeammateThatSentTheMessageFromAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [first, chat] = [await host.createChatAsync(), await host.createChatAsync()];
    const alice = await UsageHandOffsTests.teammateAsync(host, "Alice", await host.createProviderAsync("fake", "Other"), []);
    const rita = await UsageHandOffsTests.teammateAsync(host, "Rita", await host.createProviderAsync("fake", "Spare"), []);
    const bob = await UsageHandOffsTests.teammateAsync(host, "Bob", await host.createProviderAsync("fake", "Work"), [rita]);
    for (const [place, teammate, mode] of [[first, alice, "ask"], [chat, bob, "bypass"], [chat, rita, "bypass"]] as const) {
      await host.chats.addMemberAsync(new ChatMemberParams(place.id, teammate.id));
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(place.id, teammate.id, mode));
    }
    await UsageHandOffsTests.runOut(host, chat, bob, null);
    const sends: Promise<unknown>[] = [];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.includes("Work as Alice") === true && sends.length === 0)
        sends.push(host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob fix it", null, null, [], [bob.id], null,
          SenderEnvironment.read(request.environment))));
      await Promise.all(sends);
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    const cardsAsync = async (): Promise<readonly Approval[]> => {
      const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.teammateId === rita.id);
      return (await Promise.all(replies.map(t => host.approvals.listPendingAsync(t.id)))).flat();
    };
    await host.until("Rita's card", async () => (await cardsAsync()).length === 1, host.runs());

    const [card] = await cardsAsync();
    Assert.isDefined(card);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Alice, in ask", PermissionPayload.fromJson(card.payload).details[0]?.value);
  }

  private static async teammateAsync(host: CoreHost, name: string, provider: Provider, handOffs: readonly Teammate[]): Promise<Teammate> {
    const created = await host.teammates.createAsync(new TeammateCreateParams(name, `Work as ${name}`, provider.id, Harness.Provider, `model-${name.charAt(0).toLowerCase()}`, "low"));
    return handOffs.length === 0 ? created : host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { usageHandOffs: handOffs.map(t => t.id) }));
  }

  private static async runOut(host: CoreHost, chat: Chat, teammate: Teammate, resetsAt: string | null): Promise<void> {
    host.adapter.limits.set(teammate.providerId, new UsageLimit(resetsAt));
    await UsageHandOffsTests.ask(host, chat, teammate, "until the limit");
    host.adapter.limits.delete(teammate.providerId);
  }

  private static async ask(host: CoreHost, chat: Chat, teammate: Teammate, text: string): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} ${text}`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async repliesAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider)
      .map(t => `${t.teammateName}:${t.status}`).join(",");
  }

  private static async linesAsync(host: CoreHost, chat: Chat, handedOff: boolean): Promise<readonly string[]> {
    const payload = JSON.stringify({ source: "usageHandOff", handedOff });
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details.filter(d => JSON.stringify(d.payload) === payload).map(d => d.text));
  }
}
