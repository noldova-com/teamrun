/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AutomationSend, ChatEngine, Resources, TaskStart, type TurnRequest, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, ChatMemberModeParams, ChatMemberParams, CommandStartParams, ErrorCode, Harness, type Message, MessageAuthor, MessageIdParams, MessageListParams,
  MessageSendParams, type MessageSendResult, MessageStatus, ProviderEnabledParams, ProviderKind, SenderAutomation, SenderEnvironment, SubAgentStartParams,
  type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class AutomationRunsTests {
  private static readonly MODES: readonly string[] = ["read", "ask", "edit", "all", "plan"];

  @TestMethod
  public async runsInTheModeItWasSavedWithOrInTheTeammatesLowerOneNow(): Promise<void> {
    const ran: string[] = [];
    for (const saved of ["read", "ask", "edit", "all"])
      for (const now of AutomationRunsTests.MODES) {
        await using host = await CoreHost.createAsync();
        const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, saved);
        const { level } = await host.engine.automationModeAsync(ada.id, chat.id, null);
        await AutomationRunsTests.setModeAsync(host, ada, now);
        await AutomationRunsTests.runAsync(host, chat, ada, level);
        ran.push(`${saved} ${now}: ${AutomationRunsTests.modesOf(host)}`);
      }

    Assert.areEqual([
      "read read: read", "read ask: read", "read edit: read", "read all: read", "read plan: plan",
      "ask read: read", "ask ask: ask", "ask edit: ask", "ask all: ask", "ask plan: plan",
      "edit read: read", "edit ask: ask", "edit edit: edit", "edit all: edit", "edit plan: plan",
      "all read: read", "all ask: ask", "all edit: edit", "all all: all", "all plan: plan"].join("\n"), ran.join("\n"));
  }

  @TestMethod
  public async runsInTheSavedModeWhereTheTeammatesModeIsOneItsProviderDoesNotList(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), learnsModes: true });
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const { level } = await host.engine.automationModeAsync(ada.id, chat.id, null);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "unlisted"));

    await AutomationRunsTests.runAsync(host, chat, ada, level);

    Assert.areEqual("ask", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async leavesThePersonsOwnMessageInTheSameChatInTheTeammatesMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();
    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual("ask,all,ask", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async keepsTheTeammateItSendsToWithinTheSameModeInItsOwnAndInAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", ada.providerId, "all");
    const other = await host.createChatAsync();
    for (const place of [chat, other])
      await host.chats.addMemberAsync(new ChatMemberParams(place.id, bob.id));
    let isFirst = true;
    host.adapter.holdTurn = async request => {
      if (!isFirst)
        return;
      isFirst = false;
      for (const place of [chat, other])
        await host.engine.sendAsync(new MessageSendParams(place.id, "@Bob look", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment)));
    };

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual("ask,ask,ask", AutomationRunsTests.modesOf(host));
    const sent = (await host.messages.listAsync(new MessageListParams(other.id, null))).find(t => t.author === MessageAuthor.User);
    Assert.areEqual(`${ada.id} a1 ${String(Resources.handOffAsksLevel)}`,
      [sent?.sender?.teammateId, sent?.sender?.automation?.automationId, sent?.sender?.automation?.modeLevel].map(String).join(" "));
  }

  @TestMethod
  public async keepsTheReplyThatACommandOfTheRunWakesWithinTheSameMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    let isFirst = true;
    host.adapter.holdTurn = async (request: TurnRequest) => {
      const token = SenderEnvironment.read(request.environment);
      if (!isFirst || Object.isNull(token))
        return;
      isFirst = false;
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);
    host.commands.started.at(0)?.end(0);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("ask,ask", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async keepsItsSubAgentsWithinTheSameModeAlsoWhereOneIsATeammateWithAHigherOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", ada.providerId, "all");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    let isFirst = true;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!isFirst || Object.isNull(token))
        return;
      isFirst = false;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the docs", "Read the docs.", "Bob"));
    };

    await AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffAsksLevel);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const modes = host.adapter.requests.map(t => String(t.requested.mode));
    Assert.isTrue(modes.length >= 3 && modes.every(t => t === "ask"), modes.join());
  }

  @TestMethod
  @TestData("full")
  @TestData("off")
  public async keepsTheAccountThatTakesOverWithinTheSameMode(why: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    host.registry.register(other);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    if (why === "full")
      host.adapter.limits.set(ada.providerId, new UsageLimit(new Date(Date.now() + 3_600_000).toISOString()));
    else
      await host.providers.setEnabledAsync(new ProviderEnabledParams(ada.providerId, false));

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual(why === "full" ? "ask" : "", AutomationRunsTests.modesOf(host));
    Assert.areEqual("ask", AutomationRunsTests.modesOf(host, other));
  }

  @TestMethod
  @TestData("all", "ask")
  @TestData("read", "read")
  public async keepsTheAccountThatGoesOnInTheMiddleOfAReplyWithinTheSavedModeAndTheOneChosenMeanwhile(now: string, kept: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    host.registry.register(other);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    host.adapter.holdTurn = async () => {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, now));
      host.adapter.limits.set(ada.providerId, new UsageLimit(null));
    };

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual(`ask|${kept}`, `${AutomationRunsTests.modesOf(host)}|${AutomationRunsTests.modesOf(host, other)}`);
  }

  @TestMethod
  @TestData("all", "ask")
  @TestData("read", "read")
  public async keepsTheTeammateThatAnswersForOneOutOfUsageWithinTheSavedModeAndItsOwn(now: string, kept: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const spare = await host.createProviderAsync("fake", "Spare");
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", spare.id, now);
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { usageHandOffs: [bob.id] }));
    host.adapter.limits.set(ada.providerId, new UsageLimit(null));
    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual(`${ada.providerId} ask,${spare.id} ${kept}`, host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.mode)}`).join());
  }

  @TestMethod
  @TestData("all", "ask")
  @TestData("read", "read")
  public async keepsAReplyThatWaitedForTheRestartWithinTheSavedModeAndTheOneChosenMeanwhile(now: string, kept: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const reply = await AutomationRunsTests.keepAsync(host, chat, ada, Resources.handOffAsksLevel);
    const before = host.adapter.requests.length;
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, now));

    const engine = await AutomationRunsTests.restartAsync(host);
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(`0 ${kept} ${MessageStatus.Completed}`,
      [before, AutomationRunsTests.modesOf(host), (await host.messages.findAsync(reply.id))?.status].map(String).join(" "));
  }

  @TestMethod
  public async endsAReplyThatWaitedForTheRestartWithoutStartingItWhereNoModeWithinTheSavedOneIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const reply = await AutomationRunsTests.keepAsync(host, chat, ada, Resources.handOffAsksLevel);
    host.adapter.modeIds = ["all"];

    const engine = await AutomationRunsTests.restartAsync(host);
    await engine.waitForIdle();
    await engine.shutdown();

    const ended = await host.messages.findAsync(reply.id);
    Assert.areEqual(`0 ${MessageStatus.Failed}`, `${String(host.adapter.requests.length)} ${String(ended?.status)}`);
    Assert.isTrue(ended?.details.some(t => t.text.includes(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName))) === true,
      ended?.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async triesASessionThatDidNotOpenAgainInTheSameMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);
    host.adapter.unopened = "The provider gave no answer.";
    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);
    host.adapter.unopened = null;

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.areEqual("null ask,session-1 ask,session-1 ask", host.adapter.requests.map(t => `${String(t.resumeNativeSessionId)} ${String(t.requested.mode)}`).join());
  }

  @TestMethod
  @TestData("ask", "confirm")
  @TestData("read", "look")
  public async runsWithinTheSavedModeOnceTheProviderRenamedItsModes(saved: string, renamed: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, saved);
    const { level } = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.modeIds = ["look", "confirm", "write", "free"];
    host.adapter.readOnlyModes = ["look"];
    host.adapter.asksBeforeEditsModes = ["confirm"];
    host.adapter.editsUnaskedModes = ["write"];
    host.adapter.unrestrictedModes = ["free"];
    host.adapter.planMode = null;

    await AutomationRunsTests.runAsync(host, chat, ada, level);

    Assert.areEqual(renamed, AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async runsInALowerModeOnceTheProviderRemovedTheSavedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const { level } = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.modeIds = ["read", "edit", "all"];

    await AutomationRunsTests.runAsync(host, chat, ada, level);

    Assert.areEqual("read", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  @TestData("all", "ask")
  @TestData("read", "read")
  public async startsAWaitingReplyWithinTheSavedModeAndTheOneChosenInItsChatMeanwhile(now: string, kept: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { bob, other, ended } = await AutomationRunsTests.waitAsync(host);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(other.id, bob.id, now));

    ended.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(`all,ask,${kept}`, AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async startsNothingWhereTheProviderHasNoModeWithinTheSavedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    host.adapter.modeIds = ["all"];

    const error = await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffReadOnlyLevel), ServiceException);

    Assert.areEqual(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName), error.message);
    Assert.areEqual("0 0", `${String(host.adapter.requests.length)} ${String((await host.messages.listAsync(new MessageListParams(chat.id, null))).length)}`);
  }

  @TestMethod
  public async startsNothingWhileACommandRunsInTheChatThatTheLowerModeWouldEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    await host.tasks.startAsync(chat.id, "m1", "fake", new TaskStart("t1", "npm run dev", () => Promise.resolve()), ada.id);

    const error = await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffAsksLevel), ServiceException);
    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffUnrestrictedLevel);

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.automationEndsTasks}`, `${error.info.name} ${error.message}`);
    Assert.areEqual("all", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async sendsNothingOnceItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");

    await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffAsksLevel, "a1", AbortSignal.abort()), Error);
    await host.engine.waitForIdle();

    Assert.areEqual("0 0", `${String(host.adapter.requests.length)} ${String((await host.messages.listAsync(new MessageListParams(chat.id, null))).length)}`);
  }

  @TestMethod
  public async savesTheChosenModeOrTheTeammatesOwnThereAndRefusesAHigherOneThePlanModeAndOneItDoesNotHave(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "edit");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "ask"));

    const saved = [await host.engine.automationModeAsync(ada.id, null, null), await host.engine.automationModeAsync(ada.id, chat.id, null),
      await host.engine.automationModeAsync(ada.id, chat.id, "read")];

    Assert.areEqual([`edit ${String(Resources.handOffEditsUnaskedLevel)}`, `ask ${String(Resources.handOffAsksLevel)}`,
      `read ${String(Resources.handOffReadOnlyLevel)}`].join(), saved.map(t => `${String(t.id)} ${String(t.level)}`).join());
    for (const mode of ["edit", "all", "plan", "missing"])
      Assert.areEqual(ErrorCode.InvalidParams,
        (await Assert.throwsAsync(() => host.engine.automationModeAsync(ada.id, chat.id, mode), ServiceException)).info.name, mode);
  }

  @TestMethod
  public async savesNoModeForATeammateWhoseProviderIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    host.registry.unregister(host.adapter.descriptor.id);

    const error = await Assert.throwsAsync(() => host.engine.automationModeAsync(ada.id, null, null), ServiceException);

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatAutomationProviderMissing("Ada")}`, `${error.info.name} ${error.message}`);
  }

  @TestMethod
  public async savesFullAccessWhereTheProviderListsNoModeSinceNothingLimitsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, null);
    host.adapter.modeIds = [];

    const { id, level, name } = await host.engine.automationModeAsync(ada.id, chat.id, null);
    await AutomationRunsTests.runAsync(host, chat, ada, level);

    Assert.areEqual(`null null ${String(Resources.handOffUnrestrictedLevel)} 1`, [id, name, level, host.adapter.requests.length].map(String).join(" "));
  }

  @TestMethod
  public async tellsARunFromAReplyToThePerson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const own: boolean[] = [];
    host.adapter.holdTurn = async request => {
      own.push(await host.engine.startedByItselfAsync(SenderEnvironment.read(request.environment) ?? ""));
    };

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();

    Assert.areEqual("true,false", own.join());
  }

  @TestMethod
  public async listsOnlyTheOpenRepliesOfAnAutomationSoThatOnlyTheyAreStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const [second, third] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const place of [second, third])
      await host.chats.addMemberAsync(new ChatMemberParams(place.id, ada.id));
    host.adapter.holdUntilAbort = true;
    await AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffAsksLevel, "a1");
    await AutomationRunsTests.sendAsync(host, second, ada, Resources.handOffAsksLevel, "a2");
    await host.engine.sendAsync(new MessageSendParams(third.id, "Hello", null, null, [], [], ada.id));
    await host.adapter.requested(3);

    const one = await host.engine.listAutomationRepliesAsync("a1");
    const all = await host.engine.listAutomationRepliesAsync(null);
    for (const reply of all)
      await host.engine.cancelAsync(new MessageIdParams(reply.id));
    const left = (await host.messages.listOpenAsync()).filter(t => t.author === MessageAuthor.Provider);
    for (const reply of left)
      await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(chat.id, one.map(t => t.chatId).join());
    Assert.areEqual([chat.id, second.id].toSorted().join(), all.map(t => t.chatId).toSorted().join());
    Assert.areEqual(third.id, left.map(t => t.chatId).join());
  }

  @TestMethod
  public async tellsTheTeammateThatTheAutomationWritesAndNotThePerson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");

    await AutomationRunsTests.runAsync(host, chat, ada, Resources.handOffAsksLevel);

    Assert.isTrue(host.adapter.requests[0]?.prompt.endsWith(`${Resources.formatAutomationSenderPrefix("Morning check")}Look at what is new`) === true);
  }

  @TestMethod
  public async endsAWaitingReplyWhoseProviderNoLongerHasAModeWithinTheSavedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { other, ended } = await AutomationRunsTests.waitAsync(host);
    host.adapter.modeIds = ["all"];

    ended.resolve();
    const error = await Assert.throwsAsync(() => host.engine.waitForIdle(), ServiceException);

    Assert.areEqual(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName), error.message);
    Assert.areEqual("all,ask", AutomationRunsTests.modesOf(host));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Failed].join(), (await AutomationRunsTests.repliesAsync(host, other)).map(t => t.status).join());
  }

  private static mark(adapter: FakeProviderAdapter): void {
    adapter.modeIds = AutomationRunsTests.MODES;
    adapter.readOnlyModes = ["read", "plan"];
    adapter.asksBeforeEditsModes = ["ask"];
    adapter.editsUnaskedModes = ["edit"];
    adapter.unrestrictedModes = ["all"];
    adapter.planMode = "plan";
  }

  private static async arrangeAsync(host: CoreHost, mode: string | null): Promise<{ chat: Chat; ada: Teammate }> {
    AutomationRunsTests.mark(host.adapter);
    const provider = await host.createProviderAsync();
    const ada = await AutomationRunsTests.teammateAsync(host, "Ada", provider.id, mode);
    const chat = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    return { chat, ada };
  }

  private static async teammateAsync(host: CoreHost, name: string, providerId: string, mode: string | null): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, null, providerId, Harness.Provider, null, null, null, mode));
  }

  private static async setModeAsync(host: CoreHost, teammate: Teammate, mode: string): Promise<void> {
    await host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { mode }, teammate.providerId));
  }

  private static async sendAsync(host: CoreHost, chat: Chat, teammate: Teammate, level: number, id: string = "a1",
    stopped: AbortSignal = new AbortController().signal): Promise<MessageSendResult> {
    return await host.engine.sendAutomationAsync(new AutomationSend(chat.id, teammate.id, "Look at what is new", "Morning check",
      new SenderAutomation(id, level)), stopped);
  }

  private static async runAsync(host: CoreHost, chat: Chat, teammate: Teammate, level: number): Promise<void> {
    await AutomationRunsTests.sendAsync(host, chat, teammate, level);
    await host.engine.waitForIdle();
  }

  private static async waitAsync(host: CoreHost): Promise<{ bob: Teammate; other: Chat; ended: PromiseWithResolvers<void> }> {
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", ada.providerId, "all");
    const other = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, bob.id));
    const ended = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await ended.promise;
      else if (request === host.adapter.requests[1])
        await host.engine.sendAsync(new MessageSendParams(other.id, "@Bob look", null, null, [], [bob.id], null, SenderEnvironment.read(request.environment)));
    };
    await host.engine.sendAsync(new MessageSendParams(other.id, "Hello", null, null, [], [], bob.id));
    await host.adapter.requested(1);
    await AutomationRunsTests.sendAsync(host, chat, ada, Resources.handOffAsksLevel);
    await host.until("the waiting reply", async () => (await AutomationRunsTests.repliesAsync(host, other)).length === 2);
    return { bob, other, ended };
  }

  private static async repliesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider);
  }

  private static async restartAsync(host: CoreHost): Promise<ChatEngine> {
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log);
    await engine.reconcileAsync();
    return engine;
  }

  private static async keepAsync(host: CoreHost, chat: Chat, teammate: Teammate, level: number): Promise<Message> {
    host.engine.prepareUpdate();
    const { replies } = await AutomationRunsTests.sendAsync(host, chat, teammate, level);
    await host.until("the kept reply", async () =>
      (await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies))).length === 1);
    await host.engine.shutdown();
    return Listed.at(replies, 0);
  }

  private static modesOf(host: CoreHost, adapter: FakeProviderAdapter = host.adapter): string {
    return adapter.requests.map(t => String(t.requested.mode)).join();
  }
}
