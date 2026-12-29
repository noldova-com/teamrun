/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ContextUsage, DetailKind, ErrorCode, Harness, Message,
  MessageAuthor, MessageListParams, MessageSendParams, MessageStatus, MethodName, ObservedSettings, PlanWindow, PlanWindowName, Provenance, type Provider,
  ProviderContextWindows, ProviderEnabledParams, ProviderIdParams, ProviderKind, ProviderRemovalEffect, ProviderUse, ReplyUsage, Request, RequestedSettings, type Teammate, TeammateCreateParams, TeammateFallback, TeammateMoveToParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ProviderRemovalsTests {
  @TestMethod
  public async goesOnWithTheFirstEntryLeftInAllItsChatsWithOneLineInEachAndThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const [chat, other, unused] = [await host.createChatAsync(), await host.createChatAsync(), await ProviderRemovalsTests.chatWithAsync(host, bob)];
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await ProviderRemovalsTests.askAsync(host, other, bob);

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    const now = await host.teammates.findAsync(bob.id);
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);
    await engine.sendAsync(new MessageSendParams(other.id, "@Bob go on", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual("Bob Own Spare", asked);
    Assert.areEqual([spare.id, "fake-small", "low", third.id, spare.id].join(),
      [now?.providerId, now?.model, now?.effort, ...now?.fallbacks.map(t => t.providerId) ?? [], now?.worksOn?.providerId].join());
    Assert.areEqual("Work,Work,Spare,Spare,Spare", ProviderRemovalsTests.accountsOf(host));
    Assert.areEqual("fake-small|low", [host.adapter.requests.at(-1)?.requested.model, host.adapter.requests.at(-1)?.requested.effort].join("|"));
    for (const place of [chat, other])
      Assert.areEqual("Work was removed, so Bob goes on with Spare.", await ProviderRemovalsTests.notesAsync(host, place));
    Assert.areEqual("", await ProviderRemovalsTests.notesAsync(host, unused));
  }

  @TestMethod
  @TestData(true, "")
  @TestData(false, "Spare")
  public async stopsATeammateWithSustainOffOrNoOtherEntry(sustain: boolean, entry: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const created = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    const chat = await host.createChatAsync();
    await ProviderRemovalsTests.askAsync(host, chat, created);
    await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain, fallbacks: created.fallbacks.filter(() => entry === spare.label) }));

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const now = await host.teammates.findAsync(created.id);
    Assert.areEqual("Bob Own null", asked);
    Assert.areEqual(work.id, now?.providerId);
    Assert.isNull(now?.worksOn ?? null);
    Assert.areEqual("", await ProviderRemovalsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async passesAnEntryWhoseProviderIsNoLongerThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const { id, fallbacks } = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    await host.teammates.updateAsync(TeammateUpdateParams.of(id, { fallbacks: [new TeammateFallback("gone"), ...fallbacks] }));

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const now = await host.teammates.findAsync(id);
    Assert.areEqual("Bob Own Spare", asked);
    Assert.areEqual([spare.id, spare.id].join(), [now?.providerId, now?.worksOn?.providerId].join());
  }

  @TestMethod
  public async takesTheAccountOutOfTheListOfATeammateThatIsNotOnIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await host.createChatAsync();
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await ProviderRemovalsTests.teammateAsync(host, "Carol", work, [third]);

    const asked = await ProviderRemovalsTests.previewAsync(host, spare);
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    const now = await host.teammates.findAsync(bob.id);
    Assert.areEqual("Bob Listed Work", asked);
    Assert.areEqual([work.id, third.id].join(), [now?.providerId, ...now?.fallbacks.map(t => t.providerId) ?? []].join());
    Assert.areEqual("Work,Work", ProviderRemovalsTests.accountsOf(host));
    Assert.areEqual("", await ProviderRemovalsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async sendsATeammateThatWorksOnItNowToTheEntrySustainTakesNext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await host.createChatAsync();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    const before = await host.teammates.findAsync(bob.id);

    const asked = await ProviderRemovalsTests.previewAsync(host, spare);
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    const now = await host.teammates.findAsync(bob.id);
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual(spare.id, before?.worksOn?.providerId);
    Assert.areEqual("Bob WorksOn Third", asked);
    Assert.areEqual([work.id, third.id].join(), [now?.providerId, now?.worksOn?.providerId].join());
    Assert.areEqual("Work,Spare,Third", ProviderRemovalsTests.accountsOf(host));
    Assert.isTrue((await ProviderRemovalsTests.notesAsync(host, chat)).endsWith("|Spare was removed, so Bob goes on with Third."));
  }

  @TestMethod
  public async sendsTheOneChatMovedToItByHandBackToWhereTheTeammateWorks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const place of [chat, other])
      await ProviderRemovalsTests.askAsync(host, place, bob);
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], chat.id, spare.id));
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    const asked = await ProviderRemovalsTests.previewAsync(host, spare);
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual("Bob WorksOn Work", asked);
    Assert.isNull(member?.worksOn ?? null);
    Assert.areEqual("Work,Work,Spare,Work", ProviderRemovalsTests.accountsOf(host));
    Assert.isTrue((await ProviderRemovalsTests.notesAsync(host, chat)).endsWith("|Spare was removed, so Bob goes on with Work."));
    Assert.areEqual("", await ProviderRemovalsTests.notesAsync(host, other));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async staysOnTheAccountItWorksOnWhenItsOwnOneIsRemoved(isChosen: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await ProviderRemovalsTests.askAsync(host, other, bob);
    if (isChosen)
      await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, third.id));
    else
      for (const { id } of [work, spare])
        host.adapter.limits.set(id, new UsageLimit(null));
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    const lines = await ProviderRemovalsTests.notesAsync(host, chat);

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    const now = await host.teammates.findAsync(bob.id);
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual("Bob Own Third", asked);
    Assert.areEqual([spare.id, third.id, isChosen].join(), [now?.providerId, now?.worksOn?.providerId, now?.worksOnChosen].join());
    Assert.isTrue(ProviderRemovalsTests.accountsOf(host).endsWith("Third,Third"));
    Assert.areEqual(lines, await ProviderRemovalsTests.notesAsync(host, chat));
    Assert.areEqual("Work was removed, so Bob goes on with Third.", await ProviderRemovalsTests.notesAsync(host, other));
  }

  @TestMethod
  public async letsARunningReplyEndAndRunsTheNextOneOnTheNextAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    const chat = await host.createChatAsync();
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    gate.resolve();
    await host.engine.waitForIdle();
    host.adapter.holdTurn = null;
    const now = await host.teammates.findAsync(bob.id);
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual([spare.id, spare.id].join(), [now?.providerId, now?.worksOn?.providerId].join());
    Assert.areEqual("Work,Spare", ProviderRemovalsTests.accountsOf(host));
  }

  @TestMethod
  @TestData("fake", "Next", "fake-small", "high")
  @TestData("cloud", "Next", "fake-small", "high")
  @TestData("fake", "Work", "model-b", "low")
  public async runsAWaitingReplyWithItsNextEntrysSettingsOrAsPreparedWithNone(kind: string, label: string, model: string, effort: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, , third] = await ProviderRemovalsTests.providersAsync(host);
    const next = await host.createProviderAsync(kind, "Next");
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, []);
    const fallbacks = label === work.label ? [] : [new TeammateFallback(next.id, model, effort)];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { fallbacks }));
    const chat = await host.createChatAsync();
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    const { replies } = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    gate.resolve();
    await host.engine.waitForIdle();

    const request = (kind === "cloud" ? cloud : host.adapter).requests.at(-1);
    const reply = await host.messages.findAsync(String(replies[1]?.id));
    Assert.areEqual([label, kind, model, effort].join(),
      [request?.provider?.label, request?.requested.kind, request?.requested.model, request?.requested.effort].join());
    Assert.areEqual([label === work.label ? work.id : next.id, kind, model, effort].join(), [reply?.provenance?.providerId, reply?.provenance?.requested.kind,
      reply?.provenance?.requested.model, reply?.provenance?.requested.effort].join());
    Assert.areEqual(MessageStatus.Completed, reply?.status);
  }

  @TestMethod
  @TestData("fake")
  @TestData("cloud")
  public async runsAWaitingReplyOnTheNewOwnAccountThoughSustainWasSwitchedOffMeanwhile(kind: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, , third] = await ProviderRemovalsTests.providersAsync(host);
    const next = await host.createProviderAsync(kind, "Next");
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [next]);
    const chat = await host.createChatAsync();
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    const { replies } = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: false }));
    gate.resolve();
    await host.engine.waitForIdle();

    const request = (kind === "cloud" ? cloud : host.adapter).requests.at(-1);
    const reply = await host.messages.findAsync(String(replies[1]?.id));
    Assert.areEqual(["Next", kind, "fake-small", "low"].join(),
      [request?.provider?.label, request?.requested.kind, request?.requested.model, request?.requested.effort].join());
    Assert.areEqual([next.id, MessageStatus.Completed].join(), [reply?.provenance?.providerId, reply?.status].join());
  }

  @TestMethod
  public async runsAWaitingReplyOnTheTeammatesOwnAccountOnceTheOneItsChatChoseIsRemovedWhileSustainIsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const listModels = host.adapter.listModels.bind(host.adapter);
    host.adapter.listModels = (provider, refresh, workingDirectory, wait) => {
      host.adapter.models = provider?.id === work.id ? ["model-b"] : ["model-b", "fake-large"];
      return listModels(provider, refresh, workingDirectory, wait);
    };
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, []);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: false }));
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", "high", null, spare.id)));
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    const before = ProviderRemovalsTests.accountsOf(host);
    gate.resolve();
    await host.engine.waitForIdle();

    const request = host.adapter.requests.at(-1);
    Assert.areEqual("Third", before);
    Assert.areEqual("Work,model-b,low", [request?.provider?.label, request?.requested.model, request?.requested.effort].join());
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async failsAWaitingReplyOnceTheOneItsChatChoseIsRemovedAndTheTeammatesOwnOneIsTurnedOff(sustain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, []);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain }));
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(null, null, null, spare.id)));
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    const { replies } = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    gate.resolve();
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(String(replies[1]?.id));
    Assert.areEqual([MessageStatus.Failed, Resources.formatProviderDisabled("Work")].join(), [reply?.status, reply?.details.at(-1)?.text].join());
    Assert.areEqual("Third", ProviderRemovalsTests.accountsOf(host));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async givesAWaitingReplyTheTeammatesOwnContextWindowOnceTheAccountItsChatChoseIsRemoved(sustain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, []);
    host.adapter.models = [String(bob.model)];
    host.adapter.contextWindows = { [String(bob.model)]: new ProviderContextWindows([], 100_000, 1_000_000, false) };
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain, contextWindow: 400_000 }, work.id));
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings(null, null, null, spare.id)));
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual("Third null,Work 400000", host.adapter.requests.map(t => `${t.provider?.label} ${t.requested.contextWindow}`).join());
  }

  @TestMethod
  public async judgesTheUsageLeftForAWaitingReplyByItsNextEntrysModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), limitPools: [
      { id: "gemini", displayName: "Gemini", modelPrefix: "gemini-" }, { id: "3p", displayName: "Claude and GPT", modelPrefix: "" }] });
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { model: "gemini-neon" }, work.id));
    const chat = await host.createChatAsync();
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice and @Bob go on", null, null, [], [alice.id, bob.id]));
    await started.promise;

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    const reset = new Date(host.timer.now() + 3_600_000).toISOString();
    host.planUsage.record("fake", spare.id, [new PlanWindow(PlanWindowName.Weekly, 100, reset, null, null, false, null, "3p")], new Date(0).toISOString());
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual("Third,Third", ProviderRemovalsTests.accountsOf(host));
  }

  @TestMethod
  public async namesTheAccountAChatMovedByHandGoesOnWith(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const [moved, other] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const chat of [moved, other])
      await ProviderRemovalsTests.askAsync(host, chat, bob);
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], moved.id, third.id));

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    for (const chat of [moved, other])
      await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.isTrue((await ProviderRemovalsTests.notesAsync(host, moved)).endsWith("Work was removed, so Bob goes on with Third."));
    Assert.areEqual("Work was removed, so Bob goes on with Spare.", await ProviderRemovalsTests.notesAsync(host, other));
    Assert.areEqual("Work,Work,Third,Spare", ProviderRemovalsTests.accountsOf(host));
  }

  @TestMethod
  public async namesTheEntryThatKeepsTheStricterModeOfEachChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [cloud, sky] = [ProviderRemovalsTests.cloudOf(host), ProviderRemovalsTests.cloudOf(host, "sky")];
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const [far, near] = [await host.createProviderAsync("cloud", "Far"), await host.createProviderAsync("sky", "Near")];
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, far, near], "ask");
    const [strict, other] = [await ProviderRemovalsTests.chatWithAsync(host, bob), await ProviderRemovalsTests.chatWithAsync(host, bob)];
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(strict.id, bob.id, "look"));
    cloud.modeIds = ["check", "free"];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    for (const chat of [strict, other])
      await ProviderRemovalsTests.askAsync(host, chat, bob);

    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    await ProviderRemovalsTests.askAsync(host, strict, bob);

    const [there, elsewhere] = [await ProviderRemovalsTests.notesAsync(host, strict), await ProviderRemovalsTests.notesAsync(host, other)];
    Assert.areEqual("Spare was removed, so Bob goes on with Near.", there.split("|").at(-1));
    Assert.areEqual("Spare was removed, so Bob goes on with Far.", elsewhere.split("|").at(-1));
    Assert.areEqual("Work,Spare,Spare|Near", [host.adapter, sky].map(t => t.requests.map(u => u.provider?.label).join()).join("|"));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async namesTheAccountItWorksOnUnlessItKeepsTheRemovedOneAsItsOwn(isSpareListed: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const far = await host.createProviderAsync("cloud", "Far");
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, isSpareListed ? [spare, far] : [far], "ask");
    const [strict, other] = [await ProviderRemovalsTests.chatWithAsync(host, bob), await ProviderRemovalsTests.chatWithAsync(host, bob)];
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(strict.id, bob.id, "look"));
    cloud.modeIds = ["check", "free"];
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ProviderRemovalsTests.askAsync(host, other, bob);

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const now = await host.teammates.findAsync(bob.id);
    Assert.areEqual([isSpareListed ? spare.id : work.id, far.id].join(), [now?.providerId, now?.worksOn?.providerId].join());
    Assert.areEqual(isSpareListed ? "Bob Own Far" : "Bob Own null", asked);
    Assert.areEqual(isSpareListed ? "Work was removed, so Bob goes on with Far." : String.empty, await ProviderRemovalsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async goesOnWithTheNextWhenTheOwnOneIsTurnedOffAndTheOneItWorksOnIsRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));

    const asked = await ProviderRemovalsTests.previewAsync(host, spare);
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));

    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual("Bob WorksOn Third", asked);
    Assert.isTrue((await ProviderRemovalsTests.notesAsync(host, chat)).endsWith("Spare was removed, so Bob goes on with Third."));
    Assert.areEqual("Work,Spare,Third", ProviderRemovalsTests.accountsOf(host));
  }

  @TestMethod
  @TestData("Work", false, "Own", "Spare")
  @TestData("Work", true, "Own", "Far")
  @TestData("Third", false, "Listed", "Work")
  @TestData("Third", true, "Listed", "Far")
  public async namesTheAccountTheNextReplyTakesOnceUsageIsBack(removed: string, isChosen: boolean, use: string, next: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const far = await host.createProviderAsync("cloud", "Far");
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third, far], "ask");
    const chat = await host.createChatAsync();
    const hour = 3_600_000;
    for (const { id } of [work, spare, third])
      host.adapter.limits.set(id, new UsageLimit(new Date(hour).toISOString()));
    if (isChosen)
      await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, far.id));
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    const away = await host.teammates.findAsync(bob.id);
    host.adapter.limits.clear();
    host.timer.jump(hour + 1);
    const adapters = [host.adapter, cloud];
    const answered = adapters.map(t => t.requests.length);

    const left = removed === work.label ? work : third;
    const asked = await ProviderRemovalsTests.previewAsync(host, left);
    await host.engine.deleteProviderAsync(new ProviderIdParams(left.id));
    await ProviderRemovalsTests.askAsync(host, chat, bob);

    Assert.areEqual([far.id, isChosen].join(), [away?.worksOn?.providerId, away?.worksOnChosen].join());
    Assert.areEqual(["Bob", use, next].join(" "), asked);
    Assert.areEqual(next, adapters.flatMap((t, i) => t.requests.slice(answered[i])).map(t => t.provider?.label).join());
  }

  @TestMethod
  public async passesOverAnEntryWithoutAModeAsStrictAndNeverLoosensAnyChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const far = await host.createProviderAsync("cloud", "Far");
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [far, spare], "look");
    const carol = await ProviderRemovalsTests.teammateAsync(host, "Carol", work, [far], "look");
    const dave = await ProviderRemovalsTests.teammateAsync(host, "Dave", work, [far], "all");
    const strict = await ProviderRemovalsTests.chatWithAsync(host, dave);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(strict.id, dave.id, "ask"));
    const there = await ProviderRemovalsTests.chatWithAsync(host, dave);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(there.id, dave.id, new ChatMemberSettings(null, null, null, far.id)));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(there.id, dave.id, null));
    cloud.modeIds = ["check", "free"];

    const asked = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const now = await host.teammates.listAsync();
    const modes: string[] = [];
    for (const chat of [strict, there])
      modes.push(String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, dave.id)))?.mode));
    Assert.areEqual("Bob Own Spare,Carol Own null,Dave Own Far", asked);
    Assert.areEqual([spare.id, "look", far.id].join(), [now[0]?.providerId, now[0]?.mode, ...now[0]?.fallbacks.map(t => t.providerId) ?? []].join());
    Assert.areEqual([work.id, "look"].join(), [now.find(t => t.id === carol.id)?.providerId, now.find(t => t.id === carol.id)?.mode].join());
    Assert.areEqual("free|check,check", [now.find(t => t.id === dave.id)?.mode, modes.join()].join("|"));
    Assert.areEqual(bob.id, now[0]?.id);
  }

  @TestMethod
  public async sendsNoTeammateOnToAnEntryWhoseModesAreAllLooserInItsChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = ProviderRemovalsTests.cloudOf(host);
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const far = await host.createProviderAsync("cloud", "Far");
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, far, third], "look");
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    cloud.modeIds = ["check", "free"];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    for (const place of [chat, other])
      await ProviderRemovalsTests.askAsync(host, place, bob);

    const asked = await ProviderRemovalsTests.previewAsync(host, spare);

    Assert.areEqual("Bob WorksOn Third", asked);
  }

  @TestMethod
  public async prefersAnEntryThatCanReplyAndSaysWhenNoneCan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await host.createChatAsync();
    await ProviderRemovalsTests.askAsync(host, chat, bob);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));

    const one = await ProviderRemovalsTests.previewAsync(host, work);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(third.id, false));
    const none = await ProviderRemovalsTests.previewAsync(host, work);
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    const listed = await ProviderRemovalsTests.previewAsync(host, third);

    const now = await host.teammates.findAsync(bob.id);
    Assert.areEqual("Bob Own Third|Bob Own null|Bob Listed null", [one, none, listed].join("|"));
    Assert.areEqual([spare.id, third.id].join(), [now?.providerId, ...now?.fallbacks.map(t => t.providerId) ?? []].join());
    Assert.areEqual("", await ProviderRemovalsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async keepsTheSpeedAndContextWindowOnlyWithTheSameModelOfTheSameKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const names = ["Bob", "Carol"];
    for (const [index, model] of ["model-b", "fake-small"].entries()) {
      const params = new TeammateCreateParams(names[index] ?? "", null, work.id, Harness.Provider, "model-b", "low", "fast", null, 200_000);
      const { id } = await host.teammates.createAsync(params);
      await host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, model, "high")] }));
    }

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    Assert.areEqual("model-b,high,fast,200000|fake-small,high,,", (await host.teammates.listAsync())
      .map(t => [t.model, t.effort, t.speed, t.contextWindow].join()).join("|"));
  }

  @TestMethod
  @TestData(1_000_000, null, 200_000)
  @TestData(150_000, null, 150_000)
  @TestData(1_000_000, 128_000, null)
  public async takesTheContextWindowToAnotherModelOnlyWhereItMakesThatOneSmaller(maximum: number, own: number | null, expected: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    host.adapter.models = ["model-b", "fake-small"];
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([], 100_000, maximum, false) };
    if (!Object.isNull(own)) {
      const provenance = new Provenance(spare.id, new RequestedSettings("fake", "fake-small", null), new ObservedSettings(null, null, null, null), null, false, null, null,
        new ReplyUsage(10, 10, null, new ContextUsage(5, own, null)));
      await host.messages.insertAsync(new Message("earlier", (await host.createChatAsync()).id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance,
        "2026-01-01", "2026-01-01", "2026-01-01"));
    }
    const { id } = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, work.id, Harness.Provider, "model-b", "low", null, null, 200_000));
    await host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "high")] }));

    await ProviderRemovalsTests.previewAsync(host, work);
    const asked = host.adapter.refreshes.length;
    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const bob = await host.teammates.findAsync(id);
    Assert.areEqual(`0 ${spare.id} fake-small ${String(expected)}`, `${asked} ${String(bob?.providerId)} ${String(bob?.model)} ${String(bob?.contextWindow)}`);
  }

  @TestMethod
  public async startsAfreshInAChatWhoseSessionSaysNoProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    const bob = await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    const chat = await ProviderRemovalsTests.chatWithAsync(host, bob);
    const place = new ChatMemberParams(chat.id, bob.id);
    await host.chats.setMemberSessionAsync(place, "session-old", false);

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    Assert.isNull((await host.chats.findMemberAsync(place))?.nativeSessionId ?? null);
    Assert.areEqual("Work was removed, so Bob goes on with Spare.", await ProviderRemovalsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async tellsAWindowWhoGoesWhereWithoutTemporaryTeammatesAndChangesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ProviderRemovalsTests.providersAsync(host);
    const alice = await ProviderRemovalsTests.teammateAsync(host, "Alice", work, []);
    await ProviderRemovalsTests.teammateAsync(host, "Bob", third, [spare]);
    const temporary = new TeammateCreateParams("Temp", null, spare.id, Harness.Provider, null, null, null, null, null, [], false, [], true, true);
    await host.teammates.createAsync(temporary);
    const chat = await ProviderRemovalsTests.chatWithAsync(host, alice);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, spare.id)));
    const before = JSON.stringify(await host.teammates.listAsync());

    const answer = await host.dispatcher.dispatch(new Request("r1", MethodName.ProviderRemovalPreview, new ProviderIdParams(spare.id).toJson()));
    const missing = await Assert.throwsAsync(() => host.engine.previewProviderRemovalAsync(new ProviderIdParams("gone")), ServiceException);

    const effects = Array.isArray(answer.payload) ? answer.payload.map(t => ProviderRemovalEffect.fromJson(t)) : [];
    Assert.areEqual([ProviderUse.Chat, work.id, ProviderUse.Listed, third.id].join(), effects.flatMap(t => [t.use, t.goesOnWith?.providerId]).join());
    Assert.areEqual(ErrorCode.NotFound, missing.info.name);
    Assert.areEqual(before, JSON.stringify(await host.teammates.listAsync()));
    Assert.isNotNull(await host.providers.findAsync(spare.id));
  }

  @TestMethod
  public async deletesNothingWhenReadingATeammatesChatsFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ProviderRemovalsTests.providersAsync(host);
    await ProviderRemovalsTests.teammateAsync(host, "Bob", work, [spare]);
    const listMembersOfTeammateAsync = host.chats.listMembersOfTeammateAsync.bind(host.chats);
    let reads = 0;
    host.chats.listMembersOfTeammateAsync = (id, transaction) =>
      ++reads === 2 ? Promise.reject(new Error("The disk failed.")) : listMembersOfTeammateAsync(id, transaction);

    const failed = await Assert.throwsAsync(() => host.engine.deleteProviderAsync(new ProviderIdParams(work.id)), Error);

    Assert.areEqual("The disk failed.", failed.message);
    Assert.isNotNull(await host.providers.findAsync(work.id));
  }

  private static async providersAsync(host: CoreHost): Promise<readonly [Provider, Provider, Provider]> {
    return [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"), await host.createProviderAsync("fake", "Third")];
  }

  private static cloudOf(host: CoreHost, kind: string = "cloud"): FakeProviderAdapter {
    const cloud = new FakeProviderAdapter(kind);
    host.registry.register(cloud);
    for (const [adapter, reads, asks, all] of [[host.adapter, "look", "ask", "all"], [cloud, "read", "check", "free"]] as const) {
      adapter.modeIds = [asks, reads, all];
      adapter.readOnlyModes = [reads];
      adapter.asksBeforeEditsModes = [asks];
      adapter.unrestrictedModes = [all];
    }
    return cloud;
  }

  private static async teammateAsync(host: CoreHost, name: string, own: Provider, entries: readonly Provider[], mode: string | null = null): Promise<Teammate> {
    const { id } = await host.teammates.createAsync(new TeammateCreateParams(name, null, own.id, Harness.Provider, "model-b", "low", null, mode));
    const fallbacks = entries.map(t => new TeammateFallback(t.id, "fake-small", "low"));
    return host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain: true, fallbacks }));
  }

  private static async chatWithAsync(host: CoreHost, teammate: Teammate): Promise<Chat> {
    const chat = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    return chat;
  }

  private static async askAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} go on`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async previewAsync(host: CoreHost, provider: Provider): Promise<string> {
    const parts: string[] = [];
    for (const { teammateId, use, goesOnWith } of await host.engine.previewProviderRemovalAsync(new ProviderIdParams(provider.id))) {
      const next = Object.isNull(goesOnWith) ? null : await host.providers.findAsync(goesOnWith.providerId);
      parts.push([(await host.teammates.findAsync(teammateId))?.name, use, String(next?.label ?? null)].join(" "));
    }
    return parts.join();
  }

  private static accountsOf(host: CoreHost): string {
    return host.adapter.requests.map(t => t.provider?.label).join();
  }

  private static async notesAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details)
      .filter(t => t.kind === DetailKind.Note && t.text.includes(" on ")).map(t => t.text).join("|");
  }
}
