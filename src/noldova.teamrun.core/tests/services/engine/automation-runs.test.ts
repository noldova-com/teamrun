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
import { AutomationMode, AutomationSend, ChatEngine, type ITurnListener, ReminderReport, Resources, TaskStart, TurnOutcome, TurnReminder, type TurnRequest, TurnResult, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import {
  AccountOrder, type Chat, ChatIdParams, ChatMemberModeParams, ChatMemberParams, CommandStartParams, ErrorCode, Harness, type Message, MessageAuthor, MessageIdParams, MessageListParams,
  MessageSendParams, type MessageSendResult, MessageStatus, ObservedSettings, OrganizationChat, OrganizationParent, ProviderEnabledParams, ProviderKind, SenderAutomation, SenderEnvironment, SubAgentStartParams,
  type Teammate, TeammateCreateParams, TeammateFallback, TeammatePlaceParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class AutomationRunsTests {
  private static readonly MODES: readonly string[] = ["read", "ask", "edit", "all", "plan"];
  private static readonly reads: AutomationMode = new AutomationMode("fake", "read", Resources.handOffReadOnlyLevel, null);
  private static readonly asks: AutomationMode = new AutomationMode("fake", "ask", Resources.handOffAsksLevel, null);
  private static readonly all: AutomationMode = new AutomationMode("fake", "all", Resources.handOffUnrestrictedLevel, null);

  @TestMethod
  public async runsInTheModeItWasSavedWithOrInTheTeammatesLowerOneNow(): Promise<void> {
    const ran: string[] = [];
    for (const saved of ["read", "ask", "edit", "all"])
      for (const now of AutomationRunsTests.MODES) {
        await using host = await CoreHost.createAsync();
        const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, saved);
        const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
        await AutomationRunsTests.setModeAsync(host, ada, now);
        await AutomationRunsTests.runAsync(host, chat, ada, kept);
        ran.push(`${saved} ${now}: ${AutomationRunsTests.modesOf(host)}`);
      }

    Assert.areEqual([
      "read read: read", "read ask: read", "read edit: read", "read all: read", "read plan: plan",
      "ask read: read", "ask ask: ask", "ask edit: ask", "ask all: ask", "ask plan: plan",
      "edit read: read", "edit ask: ask", "edit edit: edit", "edit all: edit", "edit plan: plan",
      "all read: read", "all ask: ask", "all edit: edit", "all all: all", "all plan: plan"].join("\n"), ran.join("\n"));
  }

  @TestMethod
  @TestData("unlisted", null, "unlisted")
  @TestData("ask", "unlisted", "")
  @TestData(null, null, "null")
  @TestData(null, "ask", "")
  public async startsOnlyInTheVeryModeItWasSavedWithWhereTeamRunCannotTellWhatAModeAllows(saved: string | null, now: string | null, ran: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), learnsModes: true });
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, saved);
    if (Object.isNull(saved))
      host.adapter.modeIds = [];
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    if (!Object.isNull(now))
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, now));

    const refused = ran.length > 0 ? null
      : await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, kept), ServiceException);
    if (Object.isNull(refused))
      await AutomationRunsTests.runAsync(host, chat, ada, kept);

    Assert.areEqual(ran, AutomationRunsTests.modesOf(host));
    Assert.areEqual(saved === "ask" ? String(Resources.handOffAsksLevel) : "null", String(kept.level));
    Assert.areEqual(Object.isNull(refused) ? null : Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName), refused?.message ?? null);
  }

  @TestMethod
  public async runsInTheSavedOneOfTwoModesThatAllowAlikeAndLowerWhereTheTeammateHasTheOther(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "edit");
    host.adapter.modeIds = ["read", "ask", "edit", "auto", "all"];
    host.adapter.editsUnaskedModes = ["edit", "auto"];
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);

    for (const now of ["edit", "auto", "all"]) {
      await AutomationRunsTests.setModeAsync(host, ada, now);
      await AutomationRunsTests.runAsync(host, chat, ada, kept);
    }
    const chosen = await Assert.throwsAsync(() => host.engine.automationModeAsync(ada.id, chat.id, "missing"), ServiceException);
    await AutomationRunsTests.setModeAsync(host, ada, "auto");
    const alike = await Assert.throwsAsync(() => host.engine.automationModeAsync(ada.id, chat.id, "edit"), ServiceException);

    Assert.areEqual("edit,ask,edit", AutomationRunsTests.modesOf(host));
    Assert.areEqual(`${ErrorCode.InvalidParams} ${ErrorCode.InvalidParams}`, `${chosen.info.name} ${alike.info.name}`);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsWhatARunLeftInTheSessionWithinItsModeAfterAMessageOfThePerson(isReminder: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    if (!isReminder)
      host.adapter.holdTurn = async request => {
        if (request === host.adapter.requests[0])
          await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("task-1", "npm test", () => Promise.resolve()));
      };
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    if (isReminder)
      await AutomationRunsTests.remindAsync(host, chat, ada);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();
    if (isReminder)
      await AutomationRunsTests.remindAsync(host, chat, ada);
    host.timer.advance(600_000);

    const turn = await host.adapter.lastListener?.onWakeAsync(isReminder ? new TurnWake(null, null) : new TurnWake("task-1", "npm test"));
    turn?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("ask,all ask", `${AutomationRunsTests.modesOf(host)} ${String(turn?.mode)}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData(false, true)
  @TestData(false, false)
  @TestData(true, true)
  @TestData(true, false)
  public async takesARunsReminderToTheNextAccountOnlyWithinItsModeOnceItsOwnIsOff(isOpen: boolean, fits: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    if (!fits)
      other.modeIds = ["all"];
    host.registry.register(other);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await AutomationRunsTests.remindAsync(host, chat, ada);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();
    await AutomationRunsTests.remindAsync(host, chat, ada);
    if (isOpen)
      host.adapter.sessionOpenedAt = () => 0;
    await host.providers.setEnabledAsync(new ProviderEnabledParams(ada.providerId, false));

    await AutomationRunsTests.passAsync(host, 600_000);
    const turn = isOpen ? await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) : null;
    await AutomationRunsTests.passAsync(host, 60_000);
    await host.engine.waitForIdle();

    const told = (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details.map(u => u.text)).join("|");
    Assert.isNull(turn);
    Assert.areEqual(`ask,all|${fits ? "ask" : ""}`, `${AutomationRunsTests.modesOf(host)}|${AutomationRunsTests.modesOf(host, other)}`);
    Assert.areEqual(!fits, told.includes(Resources.reminderProviderOff), told);
    await host.engine.shutdown();
  }

  @TestMethod
  public async endsAWakeThatNoModeFitsAndGoesOnWithTheNextOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();
    const [run, own] = await AutomationRunsTests.repliesAsync(host, chat);
    host.adapter.modeIds = ["all"];
    for (const [id, source] of [["w1", run], ["w2", own]] as const)
      await host.context.database.connection.executeAsync(new SqlQuery(Resources.insertChatWake, [id, chat.id, "Ready", JSON.stringify({ id, kind: "Command",
        chatId: chat.id, sourceMessageId: source?.id, watchedChatId: chat.id, watchedIds: [`run-${id}`], state: "Ready", text: `${id} ended.`, hop: 1,
        createdAt: "t", turns: 1, place: id === "w1" ? 1 : 2, view: { kind: "command", name: id, ending: "exited with code 0", text: null } }), "t"]));

    await host.engine.reconcileAsync();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const states = (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state"));
    const told = (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details.map(u => u.text)).join("|");
    Assert.areEqual("Undeliverable,Delivered ask,all,all", `${states.join()} ${AutomationRunsTests.modesOf(host)}`);
    Assert.isTrue(told.includes(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName)), told);
  }

  @TestMethod
  public async startsTheNamedTeammateThatHasAModeWithinTheRunsAndSaysWhyTheOtherDidNotStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    other.modeIds = ["all"];
    host.registry.register(other);
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", (await host.createProviderAsync("other", "Other")).id, "all");
    const carol = await AutomationRunsTests.teammateAsync(host, "Carol", ada.providerId, "all");
    for (const teammate of [bob, carol])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    host.adapter.turnTexts = [["@Bob look\n@Carol look"], ["Done."]];

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const told = (await AutomationRunsTests.repliesAsync(host, chat)).flatMap(t => t.details.map(u => u.text)).join("|");
    Assert.areEqual("ask,ask,ask ", `${AutomationRunsTests.modesOf(host)} ${AutomationRunsTests.modesOf(host, other)}`);
    Assert.isTrue(told.includes(Resources.formatAutomationModeUnkept(other.descriptor.displayName)), told);
  }

  @TestMethod
  public async passesOverATeammateWithoutAModeWithinTheRunsWhenUsageIsHandedOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    other.modeIds = ["all"];
    host.registry.register(other);
    const bob = await AutomationRunsTests.teammateAsync(host, "Bob", (await host.createProviderAsync("other", "Other")).id, "all");
    const spare = await host.createProviderAsync("fake", "Spare");
    const carol = await AutomationRunsTests.teammateAsync(host, "Carol", spare.id, "all");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { usageHandOffs: [bob.id, carol.id] }));
    host.adapter.limits.set(ada.providerId, new UsageLimit(null));

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    Assert.areEqual("0", String(other.requests.length));
    Assert.areEqual(`${spare.id} ask`, host.adapter.requests.slice(-1).map(t => `${String(t.provider?.id)} ${String(t.requested.mode)}`).join());
  }

  @TestMethod
  @TestData("the person's first", false, true, "chat", "ask ask")
  @TestData("the run's first", true, false, "chat", "ask ask")
  @TestData("only the run's reply is gone", false, true, "run", "ask ask")
  @TestData("both the person's", false, false, "chat", "all all")
  public async answersJoinedNoticesInTheLowestOfTheirModesAlsoOnceTheirRepliesAreGone(name: string, isFirstRun: boolean, isSecondRun: boolean, gone: string,
    modes: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const ann = await AutomationRunsTests.teammateAsync(host, "Ann", ada.providerId, "all");
    const organization = Resources.defaultOrganizationId;
    await host.organization.placeAsync(new TeammatePlaceParams(organization, ann.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organization, ada.id, OrganizationParent.teammate(ann.id), 0));
    const listeners: (ITurnListener | null)[] = [];
    for (const isRun of [isFirstRun, isSecondRun]) {
      if (isRun)
        await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
      else {
        await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
        await host.engine.waitForIdle();
      }
      listeners.push(host.adapter.lastListener);
    }
    const planned = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => planned.promise;
    const managers = await host.engine.openOrganizationChatAsync(new OrganizationChat(organization, ann.id));
    await host.engine.sendAsync(new MessageSendParams(managers.id, "Plan", null, null, [], [], ann.id));
    await host.adapter.requested(3);
    for (const [index, listener] of listeners.entries()) {
      const failed = await listener?.onWakeAsync(new TurnWake(`task-${index}`, "npm test"));
      failed?.end(new TurnResult(TurnOutcome.Failed, "session-1", new ObservedSettings("fake", null, null, null), `Test ${index} hangs.`));
      await host.until("the waiting notice", async () => (await host.context.database.connection.queryAsync(
        new SqlQuery("SELECT state FROM chatWakes WHERE state = 'Ready'"))).length === index + 1);
    }
    planned.resolve();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const runs = (await AutomationRunsTests.repliesAsync(host, chat)).slice(isFirstRun ? -2 : -1).slice(0, 1);
    if (gone === "chat")
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
    else
      for (const run of runs)
        await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [run.id]));
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake("task-9", "npm test"));
    turn?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(modes, `${String(host.adapter.requests[3]?.requested.mode)} ${String(turn?.mode)}`, name);
    Assert.areEqual(4, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(true, "read")
  @TestData(false, "")
  public async takesARunSavedInAnUnknownModeToAnotherKindOnlyInAReadOnlyMode(hasReadOnly: boolean, ran: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "careful");
    host.adapter.modeIds = [...AutomationRunsTests.MODES, "careful"];
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    other.modeIds = hasReadOnly ? AutomationRunsTests.MODES : ["ask", "all"];
    host.registry.register(other);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.limits.set(ada.providerId, new UsageLimit(new Date(Date.now() + 3_600_000).toISOString()));

    await AutomationRunsTests.runAsync(host, chat, ada, kept);

    Assert.areEqual(`null careful|${ran}`, `${String(kept.level)} ${AutomationRunsTests.modesOf(host)}|${AutomationRunsTests.modesOf(host, other)}`);
  }

  @TestMethod
  @TestData("ask")
  @TestData("all")
  public async takesTheRunOfATeammateWithoutAModeToAnotherKindAtTheLevelOfTheFirstProvidersDefault(usual: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, null);
    host.adapter.modeIds = [usual, ...AutomationRunsTests.MODES.filter(t => t !== usual)];
    const other = new FakeProviderAdapter("other");
    AutomationRunsTests.mark(other);
    other.modeIds = ["all", ...AutomationRunsTests.MODES.filter(t => t !== "all")];
    host.registry.register(other);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(ada.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.limits.set(ada.providerId, new UsageLimit(new Date(Date.now() + 3_600_000).toISOString()));

    await AutomationRunsTests.runAsync(host, chat, ada, kept);

    Assert.areEqual(`${usual} null|${usual}`, `${String(kept.id)} ${AutomationRunsTests.modesOf(host)}|${AutomationRunsTests.modesOf(host, other)}`);
  }

  @TestMethod
  public async leavesThePersonsOwnMessageInTheSameChatInTheTeammatesMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hello", null, null, [], [], ada.id));
    await host.engine.waitForIdle();
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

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

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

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

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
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

    await AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.asks);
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

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    Assert.areEqual(why === "full" ? "ask" : "", AutomationRunsTests.modesOf(host));
    Assert.areEqual("ask", AutomationRunsTests.modesOf(host, other));
  }

  @TestMethod
  public async keepsTheNextAccountOfTheSharedOrderWithinTheSameMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.reportLimits();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const spare = await host.createProviderAsync("fake", "Spare");
    await host.engine.saveAccountOrderAsync(new AccountOrder("fake", true, [ada.providerId, spare.id], [], false, ada.providerId));
    host.adapter.limits.set(ada.providerId, new UsageLimit(new Date(Date.now() + 3_600_000).toISOString()));

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    Assert.areEqual("ask,ask", AutomationRunsTests.modesOf(host));
    Assert.areEqual(spare.id, (await host.engine.listAccountOrdersAsync()).at(0)?.inUse);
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

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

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
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    Assert.areEqual(`${ada.providerId} ask,${spare.id} ${kept}`, host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.mode)}`).join());
  }

  @TestMethod
  @TestData("all", "ask")
  @TestData("read", "read")
  public async keepsAReplyThatWaitedForTheRestartWithinTheSavedModeAndTheOneChosenMeanwhile(now: string, kept: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    const reply = await AutomationRunsTests.keepAsync(host, chat, ada, AutomationRunsTests.asks);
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
    const reply = await AutomationRunsTests.keepAsync(host, chat, ada, AutomationRunsTests.asks);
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
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    host.adapter.unopened = "The provider gave no answer.";
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
    host.adapter.unopened = null;

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

    Assert.areEqual("null ask,session-1 ask,session-1 ask", host.adapter.requests.map(t => `${String(t.resumeNativeSessionId)} ${String(t.requested.mode)}`).join());
  }

  @TestMethod
  @TestData("write", "look")
  @TestData("confirm", "look")
  @TestData("look", "look")
  public async startsNothingOnceTheProviderRenamedItsModesUntilTheTeammateHasOneThatAllowsLess(now: string, ran: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.modeIds = ["look", "confirm", "write", "free"];
    host.adapter.readOnlyModes = ["look"];
    host.adapter.asksBeforeEditsModes = ["confirm"];
    host.adapter.editsUnaskedModes = ["write"];
    host.adapter.unrestrictedModes = ["free"];
    host.adapter.planMode = null;

    const refused = await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, kept), ServiceException);
    await AutomationRunsTests.setModeAsync(host, ada, now);
    await AutomationRunsTests.runAsync(host, chat, ada, kept);

    Assert.areEqual(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName), refused.message);
    Assert.areEqual(ran, AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async runsInALowerModeOnceTheProviderRemovedTheSavedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    host.adapter.modeIds = ["read", "edit", "all"];
    await AutomationRunsTests.setModeAsync(host, ada, "all");

    await AutomationRunsTests.runAsync(host, chat, ada, kept);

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
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(`all,ask,${kept}`, AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async startsNothingWhereTheProviderHasNoModeWithinTheSavedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    host.adapter.modeIds = ["all"];

    const error = await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.reads), ServiceException);

    Assert.areEqual(Resources.formatAutomationModeUnkept(host.adapter.descriptor.displayName), error.message);
    Assert.areEqual("0 0", `${String(host.adapter.requests.length)} ${String((await host.messages.listAsync(new MessageListParams(chat.id, null))).length)}`);
  }

  @TestMethod
  public async startsNothingWhileACommandRunsInTheChatThatTheLowerModeWouldEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "all");
    await host.tasks.startAsync(chat.id, "m1", "fake", new TaskStart("t1", "npm run dev", () => Promise.resolve()), ada.id);

    const error = await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.asks), ServiceException);
    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.all);

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.automationEndsTasks}`, `${error.info.name} ${error.message}`);
    Assert.areEqual("all", AutomationRunsTests.modesOf(host));
  }

  @TestMethod
  public async sendsNothingOnceItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");

    await Assert.throwsAsync(() => AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.asks, "a1", AbortSignal.abort()), Error);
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
  public async savesAnUnknownModeAndNeverFullAccessWhereTheProviderListsNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, null);
    host.adapter.modeIds = [];

    const kept = await host.engine.automationModeAsync(ada.id, chat.id, null);
    await AutomationRunsTests.runAsync(host, chat, ada, kept);

    Assert.areEqual("fake null null null 1", [kept.kind, kept.id, kept.name, kept.level, host.adapter.requests.length].map(String).join(" "));
  }

  @TestMethod
  public async tellsARunFromAReplyToThePerson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada } = await AutomationRunsTests.arrangeAsync(host, "ask");
    const own: boolean[] = [];
    host.adapter.holdTurn = async request => {
      own.push(await host.engine.startedByItselfAsync(SenderEnvironment.read(request.environment) ?? ""));
    };

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);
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
    await AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.asks, "a1");
    await AutomationRunsTests.sendAsync(host, second, ada, AutomationRunsTests.asks, "a2");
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

    await AutomationRunsTests.runAsync(host, chat, ada, AutomationRunsTests.asks);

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

  private static async sendAsync(host: CoreHost, chat: Chat, teammate: Teammate, mode: AutomationMode, id: string = "a1",
    stopped: AbortSignal = new AbortController().signal): Promise<MessageSendResult> {
    return await host.engine.sendAutomationAsync(new AutomationSend(chat.id, teammate.id, "Look at what is new", "Morning check",
      new SenderAutomation(id, mode.kind, mode.id, mode.level), false), stopped, () => Promise.resolve());
  }

  private static async runAsync(host: CoreHost, chat: Chat, teammate: Teammate, mode: AutomationMode): Promise<void> {
    await AutomationRunsTests.sendAsync(host, chat, teammate, mode);
    await host.engine.waitForIdle();
  }

  private static async remindAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    const session = (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)))?.nativeSessionId ?? "none";
    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(session, 0, host.timer.now(),
      [new TurnReminder("r1", "3 7 22 12 *", false, "Check the runs", true, 600_000),
        new TurnReminder("r2", "3 7 23 12 *", false, "Look again", true, 86_400_000)]));
  }

  private static async passAsync(host: CoreHost, time: number): Promise<void> {
    await AutomationRunsTests.waitsAsync(host);
    host.timer.advance(time);
    await AutomationRunsTests.waitsAsync(host);
  }

  private static async waitsAsync(host: CoreHost): Promise<void> {
    const interval = Resources.reminderCheckInterval;
    while (host.timer.pendingWithin(interval) === host.timer.pendingWithin(interval - 1))
      await host.timer.delayed;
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
    await AutomationRunsTests.sendAsync(host, chat, ada, AutomationRunsTests.asks);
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

  private static async keepAsync(host: CoreHost, chat: Chat, teammate: Teammate, mode: AutomationMode): Promise<Message> {
    host.engine.prepareUpdate();
    const { replies } = await AutomationRunsTests.sendAsync(host, chat, teammate, mode);
    await host.until("the kept reply", async () =>
      (await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies))).length === 1);
    await host.engine.shutdown();
    return Listed.at(replies, 0);
  }

  private static modesOf(host: CoreHost, adapter: FakeProviderAdapter = host.adapter): string {
    return adapter.requests.map(t => String(t.requested.mode)).join();
  }
}
