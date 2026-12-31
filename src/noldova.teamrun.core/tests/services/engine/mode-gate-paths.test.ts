/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mock } from "node:test";

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ModeGate, type ModeGateItem, ModeGatePath, ModeGateVerdict, PermissionAnswer, PermissionAsk, QuestionAsk, ReplyRun, Resources,
  TurnDetail, TurnOutcome, TurnResult, TurnWake, UsageLimit, type WakeTurn } from "@noldova/teamrun.core";
import { Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, type Chat,
  ChatIdParams, ChatMemberModeParams, ChatMoveParams, ChatMemberParams, ChatPlanFirstParams, CommandStartParams, DetailKind, ErrorCode, EventName,
  Harness, type Message, MessageDelivery, MessageIdParams, MessageListParams, MessageSendParams, MessageStatus, MethodName, ObservedSettings,
  PermissionPayload, PermissionRisk, type Provider,
  QuestionAnswer, QuestionOption, ReplyPlan, Request, RequestedSettings, SenderEnvironment, SubAgentStartParams, SubAgentWaitParams, type Teammate, TeammateCreateParams,
  TeammateFallback, TeammateUpdateParams, WaitingMessageAddParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { HeldReply } from "../../fixtures/held-reply.fixture.js";

@TestClass
export class ModeGatePathsTests {
  private static readonly hour: number = 3_600_000;
  private static readonly routes: Readonly<Record<ModeGatePath, string | null>> = {
    [ModeGatePath.TurnStart]: null,
    [ModeGatePath.PlanFirstToggle]: "waits for PR #1076, issue #1120",
    [ModeGatePath.PlanExit]: null,
    [ModeGatePath.Wake]: null,
    [ModeGatePath.WakeFollow]: null,
    [ModeGatePath.ApprovalDecision]: null,
    [ModeGatePath.MovedTurn]: null,
    [ModeGatePath.SubAgent]: "waits for PR #1076, issue #23",
    [ModeGatePath.Push]: null,
    [ModeGatePath.Steer]: null,
    [ModeGatePath.Grant]: null,
    [ModeGatePath.Send]: null
  };
  private static readonly notes: PermissionAsk = new PermissionAsk("notes.deleteItem", "Delete the note Groceries",
    { module: "notes", subject: "item-1", risk: "High", details: [] }, false);

  @TestMethod
  public async passesEveryRoutedPathThroughTheModeGateAndNamesThePullRequestThatRoutesEachOtherOne(): Promise<void> {
    const passing = mock.method(ModeGate.prototype, "verdictAsync");
    try {
      await ModeGatePathsTests.startAndFollowAWakeAsync();
      await ModeGatePathsTests.allowAnAskAsync();
      await ModeGatePathsTests.moveATurnAsync();
      await ModeGatePathsTests.pushAsync();
      await ModeGatePathsTests.askAndSendAsync();
      await ModeGatePathsTests.steerAsync();
      await ModeGatePathsTests.leaveAPlanAsync();
    } finally {
      passing.mock.restore();
    }
    const passed = new Set(passing.mock.calls.map(t => t.arguments[0].path));

    const paths = Object.values(ModeGatePath);
    Assert.areEqual(paths.map(t => `${t} ${ModeGatePathsTests.routes[t] ?? "passes"}`).join("|"),
      paths.map(t => `${t} ${passed.has(t) ? "passes" : ModeGatePathsTests.routes[t] ?? "not routed"}`).join("|"));
  }

  @TestMethod
  public async deniesAnAllowedAskAndStopsTheReplyWhenTheTeammatesModeIsLoweredWhileTheAskWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Denied, decided.status);
    Assert.areEqual("no", decided.decision);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
    Assert.isFalse(texts.includes("decided yes"));
  }

  @TestMethod
  public async cancelsAnAskWithNoDenialAndStopsTheReplyWhenTheTeammatesModeIsLoweredWhileTheAskWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(false);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Cancelled, decided.status);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
    Assert.isFalse(texts.includes("decided yes"));
  }

  @TestMethod
  public async keepsAnAllowedAskAndADenialWhileTheModeStaysWithinTheTeammatesOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const denied = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "no"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Denied, denied.status);
    Assert.isTrue(texts.includes("decided no"));
    Assert.isFalse(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async deniesAnAllowedAskAndKeepsTheReplyRunningWhenTheTeammatesOwnModeOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalRefusal.Restricted, decided.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${decided.status} ${decided.decision ?? ""}`);
    Assert.isTrue(texts.includes("decided no"));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async cancelsAnAskWithNoDenialWithoutStoppingTheReplyWhenTheTeammatesOwnModeOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    host.adapter.approvalAsk = ModeGatePathsTests.ask(false);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Cancelled, decided.status);
    Assert.isFalse(texts.includes("decided yes"));
    Assert.isFalse(texts.some(t => t.startsWith(Resources.formatTurnStopped(""))));
  }

  @TestMethod
  public async stopsARunningReplyAsSoonAsItsTeammatesModeIsLoweredInItsChatAndLeavesOtherChatsRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    const other = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob keep going", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());

    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    await host.engine.regateAsync(bob.id, other.id);
    const running = (await ModeGatePathsTests.repliesAsync(host, chat)).map(t => t.status);
    await host.engine.regateAsync(bob.id, chat.id);
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(MessageStatus.Running, running.join(","));
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async approvesAPlanCardWhileItPlansThenLeavesThePlanAndAllowsAnAskItsWorkingModeAllows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    host.adapter.approvalAsks = [ModeGatePathsTests.ask(true)];

    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const approved = await host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    const ask = await ModeGatePathsTests.nextPendingAsync(host, chat, plan);
    const allowed = await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(`${ApprovalStatus.Approved} ${ApprovalStatus.Approved}`, `${approved.status} ${allowed.status}`);
    Assert.areEqual("decided yes|left plan true|Run tests: yes", texts.filter(t => t.startsWith("decided") || t.startsWith("left") || t.startsWith("Run"))
      .join("|"));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async approvesTheNamedTeammatesPlanCardAfterPlanFirstTurnedOnMidTurnOnlyOnceItsSessionConfirmedItReturnedToPlan(returns: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));
    host.adapter.returnsToPlan = returns;

    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    const deciding = host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    const late = returns ? null : await Assert.throwsAsync(() => deciding, ServiceException);
    await Promise.allSettled([deciding]);
    const decided = await host.approvals.findAsync(plan.id);
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);
    const refused = Resources.formatTurnStopped(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"));

    Assert.areEqual(returns ? ApprovalStatus.Approved : ApprovalStatus.Denied, decided?.status);
    Assert.areEqual(returns ? undefined : ErrorCode.Conflict, late?.info.name);
    Assert.areEqual(`${String(returns)} ${String(!returns)}`, `${String(texts.includes("left plan true"))} ${String(texts.includes(refused))}`);
  }

  @TestMethod
  public async withdrawsAWaitingAskAndKeepsTheReplyRunningWhenItsSessionConfirmsItReturnedToPlanOncePlanFirstTurnsOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));
    host.adapter.returnsToPlan = true;

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    const withdrawn = await host.approvals.findAsync(pending.id);
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalRefusal.ModeChanged, withdrawn?.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${withdrawn?.status ?? ""} ${withdrawn?.decision ?? ""}`);
    Assert.isTrue(texts.includes("decided no"));
    Assert.isFalse(texts.includes(Resources.formatTurnStopped(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"))));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async letsAHelperOfAPlanFirstReplyLeaveThePlanThePersonApprovedThroughItsParentsGate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const left = await ModeGatePathsTests.leaveAHelpersPlanAsync(host, chat, bob, () => Promise.resolve());
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual("yes true", left);
    Assert.isFalse(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async keepsAHelpersPlanAndStopsItsParentsReplyWhenTheModeIsLoweredAfterThePersonApprovedThePlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const left = await ModeGatePathsTests.leaveAHelpersPlanAsync(host, chat, bob,
      () => host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read")).then(() => undefined));
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual("yes false", left);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async letsOnlyTheHelperThatLeftItsApprovedPlanBeAllowedWhileItsParentAndAnotherHelperStillPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const plan = host.adapter.approvalAsk;
    Assert.isNotNull(plan);
    host.adapter.approvalAsk = null;
    const chosen: string[] = [];
    let helpers = 0;
    host.adapter.holdTurn = async request => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        for (const description of ["First", "Second"]) {
          await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", description, "Fix them."));
          await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
        }
        chosen.push(`parent ${await listener.onApprovalRequested(ModeGatePathsTests.ask(true))}`);
        return;
      }
      helpers += 1;
      if (helpers === 1) {
        await listener.onApprovalRequested(plan);
        if (await listener.onPlanLeavingAsync?.() === true)
          listener.onPlanLeft?.();
      }
      chosen.push(`helper ${String(helpers)} ${await listener.onApprovalRequested(ModeGatePathsTests.ask(true))}`);
    };
    let decided = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(decided.id, "yes"));
    for (let i = 0; i < 3; i++) {
      decided = await ModeGatePathsTests.nextPendingAsync(host, chat, decided);
      await host.engine.decideAsync(new ApprovalDecideParams(decided.id, "yes"));
    }
    await host.engine.waitForIdle();

    Assert.areEqual("helper 1 yes|helper 2 no|parent no", chosen.join("|"));
  }

  @TestMethod
  @TestData("before")
  @TestData("building")
  @TestData("starting")
  public async checksPlanFirstAgainWhenContinuingAfterApproval(when: string): Promise<void> {
    let building: (() => Promise<void>) | null = null;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      const change = building;
      building = null;
      await change?.();
      return null;
    });
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const run = host.adapter.runTurn.bind(host.adapter);
    let checks = 0;
    host.adapter.runTurn = async (request, listener, signal) => {
      const again = async (): Promise<void> => {
        const answer = await host.dispatcher.dispatch(new Request("again", MethodName.ChatSetPlanFirst, new ChatPlanFirstParams(chat.id, true).toJson()));
        Assert.isFalse(answer.hasErrors);
      };
      if (request.requiresSession) {
        if (when === "starting")
          await again();
        const before = host.adapter.plannedSessions.length;
        const continued = await run(request, listener, signal);
        checks = host.adapter.plannedSessions.length - before;
        return continued;
      }
      const first = await run(request, listener, signal);
      host.adapter.approvalAsk = null;
      if (when === "before")
        await again();
      if (when === "building")
        building = again;
      listener.onProgramExit?.(0, null);
      return new TurnResult(TurnOutcome.Failed, first.nativeSessionId, first.observed, "exit 0");
    };
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(when !== "starting", host.adapter.requests[1]?.requested.planFirst);
    Assert.areEqual(when === "starting" ? 1 : 0, checks);
  }

  @TestMethod
  @TestData("leaving", "false,false")
  @TestData("storing", "true,false")
  public async keepsAMemberPlanningWhenPlanFirstIsTurnedOnAgainAfterItsPlanWasApprovedAndCountsALaterApproval(during: string, first: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const plan = host.adapter.approvalAsk;
    Assert.isNotNull(plan);
    host.adapter.approvalAsk = null;
    const planAgainAsync = async (): Promise<void> => {
      const answer = await host.dispatcher.dispatch(new Request("again", MethodName.ChatSetPlanFirst, new ChatPlanFirstParams(chat.id, true).toJson()));
      Assert.isFalse(answer.hasErrors);
    };
    const leaves: string[] = [];
    const planned: (boolean | undefined)[] = [];
    host.adapter.holdTurn = async () => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      for (const round of ["again", "kept"]) {
        await listener.onApprovalRequested(plan);
        if (round === "again" && during === "leaving")
          await planAgainAsync();
        const leaving = await listener.onPlanLeavingAsync?.();
        if (round === "again" && during === "storing")
          await planAgainAsync();
        await listener.onDetailAsync(new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy", false, true).toJson(), "plan-text"));
        leaves.push(`${String(leaving)},${String(await listener.onPlanLeavingAsync?.())}`);
        planned.push((await host.chats.findAsync(chat.id))?.plansFirst(bob.id));
      }
    };

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    const next = await ModeGatePathsTests.nextPendingAsync(host, chat, pending);
    await host.engine.decideAsync(new ApprovalDecideParams(next.id, "yes"));
    await host.engine.waitForIdle();

    Assert.areEqual([first, "true,true"].join("|"), leaves.join("|"));
    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify(planned));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.planApprovalWithdrawn));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async keepsCheckingAsksAsWhileItPlansWhenItsProviderFailsToLeaveAnApprovedPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    host.adapter.approvalAsks = [ModeGatePathsTests.ask(true)];
    host.adapter.leavesPlanMode = false;

    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    const ask = await ModeGatePathsTests.nextPendingAsync(host, chat, plan);
    const allowed = await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${allowed.status} ${allowed.decision ?? ""}`);
    Assert.areEqual("decided yes|left plan true|Run tests: no", texts.filter(t => t.startsWith("decided") || t.startsWith("left") || t.startsWith("Run"))
      .join("|"));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async deniesACommandAskWhileItPlansAndKeepsTheReplyRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalRefusal.Restricted, decided.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${decided.status} ${decided.decision ?? ""}`);
    Assert.isTrue(texts.includes("decided no"));
    Assert.areEqual(MessageStatus.Completed, (await ModeGatePathsTests.repliesAsync(host, chat))[0]?.status);
  }

  @TestMethod
  public async deniesAPlanCardAndStopsTheReplyWhenTheTeammatesModeIsLoweredBelowItsWorkingModeWhileTheCardWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);

    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalRefusal.ModeChanged, decided.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${decided.status} ${decided.decision ?? ""}`);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
    Assert.isFalse(texts.some(t => t.startsWith("left plan")));
  }

  @TestMethod
  public async keepsThePlanModeAndStopsTheReplyWhenTheModeIsLoweredAfterThePlanIsApprovedAndBeforeItLeavesThePlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    host.adapter.beforePlanLeaving = () => host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));

    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const approved = await host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Approved, approved.status);
    Assert.isTrue(texts.includes("left plan false"));
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async startsNoWakeTheGateRefusesSoItsProviderGetsNoTurnToResume(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run it in the background", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const gate = mock.method(ModeGate.prototype, "passAsync", (item: ModeGateItem): Promise<string | null> =>
      Promise.resolve(item.path === ModeGatePath.Wake ? "No mode fits" : null));
    let wake: WakeTurn | null | undefined;
    try {
      wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
      await host.engine.waitForIdle();
    } finally {
      gate.mock.restore();
    }
    const replies = await ModeGatePathsTests.repliesAsync(host, chat);

    Assert.isNull(wake);
    Assert.areEqual(1, replies.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async dropsAWakeTheGateRefusesOnceItsReplyIsSavedSoItsProviderGetsNoTurnToResume(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run it in the background", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    let wakeChecks = 0;
    const gate = mock.method(ModeGate.prototype, "passAsync", (item: ModeGateItem): Promise<string | null> =>
      Promise.resolve(item.path === ModeGatePath.Wake && ++wakeChecks > 1 ? "No mode fits" : null));
    let wake: WakeTurn | null | undefined;
    try {
      wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
      await host.engine.waitForIdle();
    } finally {
      gate.mock.restore();
    }
    const replies = await ModeGatePathsTests.repliesAsync(host, chat);

    Assert.isNull(wake);
    Assert.areEqual(2, wakeChecks);
    Assert.isFalse(replies.some(t => t.status === MessageStatus.Running));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async endsAWakeWhoseCheckFailsOnceItsReplyIsSavedAndFreesItsProjectForARewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run it in the background", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const folder = host.adapter.requests[0]?.workingDirectory;
    Assert.isDefined(folder);
    let wakeChecks = 0;
    const gate = mock.method(ModeGate.prototype, "passAsync", (item: ModeGateItem): Promise<string | null> =>
      item.path === ModeGatePath.Wake && ++wakeChecks > 1 ? Promise.reject(new Error("The database is locked")) : Promise.resolve(null));
    let failure = "";
    try {
      failure = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev")).then(() => "", (error: unknown) => String(error)) ?? "";
      await host.engine.waitForIdle();
    } finally {
      gate.mock.restore();
    }
    const replies = await ModeGatePathsTests.repliesAsync(host, chat);
    const rewind = host.context.projectActivity.enter(folder);
    host.context.projectActivity.leave(rewind);

    Assert.areEqual("Error: The database is locked", failure);
    Assert.isFalse(replies.some(t => t.status === MessageStatus.Pending || t.status === MessageStatus.Running));
    Assert.isTrue(rewind.length > 0);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async endsAReplyWhosePlanFirstIsTurnedOnAfterItWasPreparedWithTheRefusalAndNoRequest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.planMode = "plan";
    const gate = mock.method(ModeGate.prototype, "passAsync", async (): Promise<string | null> => {
      gate.mock.restore();
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      return null;
    });
    try {
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob change it", null, null, [], [bob.id]));
      await host.engine.waitForIdle();
    } finally {
      gate.mock.restore();
    }
    const replies = await ModeGatePathsTests.repliesAsync(host, chat);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, replies.map(t => t.status).join(","));
    Assert.isTrue(replies.flatMap(t => t.details.map(d => d.text)).includes(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider")));
  }

  @TestMethod
  public async deniesAToolsAskWithoutACardAndKeepsTheReplyRunningWhenTheTeammatesOwnModeOnlyReads(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);

    const answer = await host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal);
    const status = (await host.messages.findAsync(reply))?.status;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
    Assert.areEqual(MessageStatus.Running, status);
  }

  @TestMethod
  public async deniesAToolsAskAndStopsTheReplyWhenTheTeammatesModeWasLoweredSinceItsTurnStarted(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await ModeGatePathsTests.holdAsync(host, chat, bob);

    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const answer = await host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal);
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async stopsAReplyInsteadOfSteeringAMessageIntoItOnceItsTeammatesModeIsLowered(): Promise<void> {
    const { steers, texts } = await ModeGatePathsTests.steerAsync(true);

    Assert.areEqual(0, steers.length);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async stopsAReplyInsteadOfSteeringAMessageIntoItWhenItsTeammatesModeIsLoweredAfterTheSteersCheck(): Promise<void> {
    const { steers, texts } = await ModeGatePathsTests.steerAsync(false, true);

    Assert.areEqual(0, steers.length);
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async checksAToolsAskWithoutACardAgainWhenTheTeammatesModeIsLoweredAfterItsCheck(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    await ModeGatePathsTests.holdAsync(host, chat, bob);
    const read = new PermissionAsk("notes.readItem", "Read the note Groceries", { module: "notes", subject: "item-1", risk: "Medium", details: [] }, false);
    const allowed = await host.engine.askPermissionAsync("session-1", "notes", read, new AbortController().signal);
    const granting = ModeGatePathsTests.lowerAfterTheCheck(host, chat, bob);

    const answer = await host.engine.askPermissionAsync("session-1", "notes", read, new AbortController().signal).finally(() => granting.mock.restore());
    await host.engine.waitForIdle();

    Assert.areEqual(`${PermissionAnswer.AllowedOnce} ${PermissionAnswer.Denied}`, `${allowed} ${answer}`);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async keepsAWaitingMessageOutOfATurnThatWithdrewItsSteerWhileTheSteerWasCheckedAndSendsItAfterTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = (_request, signal) => {
      signal.addEventListener("abort", () => held.resolve(), { once: true });
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t.text);
        return Promise.resolve(true);
      });
      return held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob tidy the notes", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    let withdrawn = false;
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", async function (this: ReplyRun, path: ModeGatePath): Promise<ModeGateVerdict> {
      granting.mock.restore();
      const verdict = await this.grantVerdictAsync(path);
      host.adapter.lastListener?.onSteerable?.(null);
      withdrawn = true;
      return verdict;
    });
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Bob also this", null, null, [], [bob.id]),
      MessageDelivery.Steer));
    await host.until("the withdrawal", () => withdrawn, host.runs()).finally(() => granting.mock.restore());
    host.adapter.holdTurn = null;
    held.resolve();
    await host.until("the waiting message's own reply", () => host.adapter.requests.length === 2, host.runs());
    await host.engine.waitForIdle();

    Assert.areEqual(0, steers.length);
  }

  @TestMethod
  public async deniesAToolsAskWithoutACardThatIsStoppedWhileItsModeIsRead(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    const replyId = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const read = new PermissionAsk("notes.readItem", "Read the note Groceries", { module: "notes", subject: "item-1", risk: "Medium", details: [] }, false);
    const stop = new AbortController();
    let checked = false;
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", async function (this: ReplyRun, path: ModeGatePath): Promise<ModeGateVerdict> {
      granting.mock.restore();
      const verdict = await this.grantVerdictAsync(path);
      checked = true;
      return verdict;
    });
    const find = host.messages.findAsync.bind(host.messages);
    const finding = mock.method(host.messages, "findAsync", async (...args: Parameters<typeof find>) => {
      const found = await find(...args);
      if (checked && args[0] === replyId)
        stop.abort();
      return found;
    });

    const answer = await host.engine.askPermissionAsync("session-1", "notes", read, stop.signal).finally(() => {
      granting.mock.restore();
      finding.mock.restore();
    });
    await host.engine.cancelAsync(new MessageIdParams(replyId));
    await host.engine.waitForIdle();

    Assert.isTrue(stop.signal.aborted);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
  }

  @TestMethod
  public async deniesAToolsAskWithoutACardWhenTheTeammatesModeIsLoweredAfterItsModeWasRead(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    const replyId = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const read = new PermissionAsk("notes.readItem", "Read the note Groceries", { module: "notes", subject: "item-1", risk: "Medium", details: [] }, false);
    let checked = false;
    let lowered = false;
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", async function (this: ReplyRun, path: ModeGatePath): Promise<ModeGateVerdict> {
      granting.mock.restore();
      const verdict = await this.grantVerdictAsync(path);
      checked = true;
      return verdict;
    });
    const find = host.messages.findAsync.bind(host.messages);
    const finding = mock.method(host.messages, "findAsync", async (...args: Parameters<typeof find>) => {
      const found = await find(...args);
      if (checked && !lowered && args[0] === replyId) {
        lowered = true;
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
        host.engine.modeChanged(bob.id, chat.id);
      }
      return found;
    });

    const answer = await host.engine.askPermissionAsync("session-1", "notes", read, new AbortController().signal).finally(() => {
      granting.mock.restore();
      finding.mock.restore();
    });
    await host.engine.waitForIdle();

    Assert.isTrue(lowered);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  @TestData("teamrun.addChatFolder", "teamrun")
  @TestData("browser.click", "browser")
  @TestData("terminal.write", "terminal")
  public async deniesALateAllowOnAToolsCardAndStopsTheReplyOnceItsTeammatesModeIsLoweredWhileTheCardWaits(action: string, module: string): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await ModeGatePathsTests.holdAsync(host, chat, bob);
    const ask = new PermissionAsk(action, "Change it", { module, subject: "s1", risk: "High", details: [] }, false);

    const asked = host.engine.askPermissionAsync("session-1", module, ask, new AbortController().signal);
    await host.until("the card", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const card = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(card);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const answer = await asked;
    await host.engine.waitForIdle();

    Assert.areEqual(`${ApprovalStatus.Denied} ${Resources.denyOptionId}`, `${decided.status} ${decided.decision ?? ""}`);
    Assert.areEqual(ApprovalStatus.Denied, (await host.approvals.findAsync(card.id))?.status);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async cancelsAWaitingCardThatOffersNoDenyAndKeepsTheReplyRunningOnceItsSessionReturnedToPlanForPlanFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const held = Promise.withResolvers<void>();
    host.adapter.approvalAsk = null;
    host.adapter.holdTurn = () => held.promise;
    host.adapter.returnsToPlan = true;
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob tidy the notes", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    const asked = host.adapter.lastListener?.onApprovalRequested(ModeGatePathsTests.ask(false)).catch(() => "withdrawn");
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);

    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    const answer = await asked;
    const withdrawn = await host.approvals.findAsync(card.id);
    const status = (await host.messages.findAsync(sent.replies[0]?.id ?? ""))?.status;
    held.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual("withdrawn", answer);
    Assert.areEqual(`${ApprovalStatus.Cancelled} null`, `${withdrawn?.status ?? ""} ${String(withdrawn?.decision)}`);
    Assert.areEqual(MessageStatus.Running, status);
  }

  @TestMethod
  @TestData("teamrun.addChatFolder", "teamrun")
  @TestData("browser.click", "browser")
  @TestData("terminal.write", "terminal")
  public async withdrawsAToolsWaitingCardAsDeniedAndStopsTheReplyOnceItsChatTurnsPlanFirstOnWithNoAnswer(action: string, module: string): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.planMode = "plan";
    await ModeGatePathsTests.holdAsync(host, chat, bob);
    const ask = new PermissionAsk(action, "Change it", { module, subject: "s1", risk: "High", details: [] }, false);

    const asked = host.engine.askPermissionAsync("session-1", module, ask, new AbortController().signal);
    await host.until("the card", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const card = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(card);
    host.engine.modeChanged(null, chat.id);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.engine.modeChanged(null, chat.id);
    await host.engine.planFirstAsync(chat.id);
    const answer = await asked;
    const late = await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)), ServiceException);
    await host.engine.waitForIdle();
    const withdrawn = await host.approvals.findAsync(card.id);

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(`${ApprovalStatus.Denied} ${Resources.denyOptionId}`, `${withdrawn?.status ?? ""} ${withdrawn?.decision ?? ""}`);
    Assert.areEqual(ErrorCode.Conflict, late.info.name);
    const stopped = Resources.formatTurnStopped(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(stopped));
  }

  @TestMethod
  @TestData("teamrun.addChatFolder", "teamrun", "teamrun_add_chat_folder")
  @TestData("browser.click", "browser", "browser_click")
  @TestData("terminal.write", "terminal", "terminal_write")
  @TestData("notes.deleteItem", "notes", null)
  public async withdrawsAToolsWaitingCardAsDeniedAndKeepsTheReplyRunningOnceItsSessionReturnedToPlanForPlanFirst(action: string, module: string,
    tool: string | null): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const asked = host.engine.askPermissionAsync("session-1", module, ModeGatePathsTests.toolAsk(action, module, tool), new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);

    await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat);
    const answer = await asked;
    const late = await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)), ServiceException);
    const withdrawn = await host.approvals.findAsync(card.id);
    const status = (await host.messages.findAsync(reply))?.status;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(ApprovalRefusal.ModeChanged, withdrawn?.refusal);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(`${ApprovalStatus.Denied} ${Resources.denyOptionId}`, `${withdrawn?.status ?? ""} ${withdrawn?.decision ?? ""}`);
    Assert.areEqual(ErrorCode.Conflict, late.info.name);
    Assert.areEqual(MessageStatus.Running, status);
  }

  @TestMethod
  public async asksOnlyForReadsInAReplyThatStartedReadOnlyAfterItsTeammateMayDoMore(): Promise<void> {
    const sessions = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, sessions);
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const [session] = sessions.opened;
    Assert.isDefined(session);
    session.reads = ["git_github_read"];
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "edit"));
    const signal = new AbortController().signal;

    const changing = await host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"), signal);
    const unnamed = await host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.toolAsk("notes.deleteItem", "notes", null), signal);
    const reading = host.engine.askPermissionAsync("session-1", "git", ModeGatePathsTests.toolAsk("git.read", "git", "git_github_read"), signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const read = await reading;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual([PermissionAnswer.Denied, PermissionAnswer.Denied, PermissionAnswer.AllowedOnce].join(), [changing, unnamed, read].join());
  }

  @TestMethod
  public async letsAReplyWithoutToolsThatStartedReadOnlyBeAnsweredAfterItsTeammateMayDoMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "edit"));
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);

    const asked = listener.onApprovalRequested(ModeGatePathsTests.ask(true));
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, "yes"));
    const answer = await asked;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("yes", answer);
  }

  @TestMethod
  public async asksForASendOfAReplyThatStartedReadOnlyAfterItsTeammateMayDoMore(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    host.allowsSends = false;
    const { chat, bob, other } = await ModeGatePathsTests.arrangeSendAsync(host, "read");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "edit"));

    const sending = host.engine.sendAsync(ModeGatePathsTests.from(host, other.id));
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const sent = await sending;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(other.id, sent.sent.chatId);
  }

  @TestMethod
  public async stillAsksForAReplyWhoseTeammateIsGone(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    await host.until("the teammate's saved session",
      async () => !Object.isNullOrUndefined((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId), host.runs());
    const connection = host.context.database.connection;
    for (const sql of ["CREATE TABLE keptMembers AS SELECT * FROM chatTeammates", "CREATE TABLE keptTeammates AS SELECT * FROM teammates",
      `DELETE FROM chatTeammates WHERE teammateId = '${bob.id}'`, `DELETE FROM teammates WHERE id = '${bob.id}'`])
      await connection.executeAsync(new SqlQuery(sql));

    const asked = host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const answer = await asked;
    for (const sql of [`INSERT INTO teammates SELECT * FROM keptTeammates WHERE id = '${bob.id}'`,
      `INSERT INTO chatTeammates SELECT * FROM keptMembers WHERE teammateId = '${bob.id}'`])
      await connection.executeAsync(new SqlQuery(sql));
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, answer);
  }

  @TestMethod
  public async leavesOnlyAQuestionWaitingOnceItsSessionReturnedToPlanForPlanFirstAndDeniesEveryAsk(): Promise<void> {
    const sessions = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, sessions);
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const [session] = sessions.opened;
    Assert.isDefined(session);
    session.reads = ["git_github_read"];
    const signal = new AbortController().signal;
    const reading = host.engine.askPermissionAsync("session-1", "git", ModeGatePathsTests.toolAsk("git.read", "git", "git_github_read"), signal);
    const account = host.engine.askPermissionAsync("session-1", "teamrun", ModeGatePathsTests.toolAsk(Resources.gitHubAccountAction, "teamrun", null), signal);
    const edit = host.adapter.lastListener?.onApprovalRequested(ModeGatePathsTests.ask(true)).catch(() => "cancelled");
    const question = host.adapter.lastListener?.onQuestionsAsked(new QuestionAsk("req-q", "AskUserQuestion", [new ApprovalQuestion("platform", "Platform",
      "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false)])).catch(() => null);
    await host.until("the cards", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 4, host.runs());

    await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat);
    const cards = await host.approvals.listAsync(new ChatIdParams(chat.id));
    const asks = await Promise.all([reading, account]);
    const status = (await host.messages.findAsync(reply))?.status;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();
    await Promise.all([edit, question]);

    Assert.areEqual("AskUserQuestion Pending", cards.map(t => `${t.nativeKind} ${t.status}`).join(","));
    Assert.areEqual(`${PermissionAnswer.Denied},${PermissionAnswer.Denied}`, asks.join(","));
    Assert.areEqual(MessageStatus.AwaitingApproval, status);
  }

  @TestMethod
  public async asksForAMovedChatsPageInTheReplyThatCallsItAndDeniesAnAskOfNoTurn(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, work } = await ModeGatePathsTests.arrangeAsync(host);
    await host.chats.moveAsync(new ChatMoveParams(chat.id, (await host.openProjectAsync("moved to")).id));
    const reply = await ModeGatePathsTests.holdOwnReplyAsync(host, chat, work);
    const ask = ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click");

    const asked = host.engine.askPermissionAsync(`session-1 ${chat.pageWorkspace}`, "browser", ask, new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const answers = [await asked, await host.engine.askPermissionAsync("session-1 other", "browser", ask, new AbortController().signal)];
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(reply, card.messageId);
    Assert.areEqual(`${PermissionAnswer.AllowedOnce} ${PermissionAnswer.Denied}`, answers.join(" "));
  }

  @TestMethod
  public async deniesAnAllowedToolsAskWhoseChatTurnedPlanFirstOnBeforeTheAnswerReachedItsCall(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const asked = host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"),
      new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    const withdrawing = mock.method(ReplyRun.prototype, "withdrawRefusedAsync", () => Promise.resolve());

    await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat).finally(() => withdrawing.mock.restore());
    const published = ModeGatePathsTests.statusesOf(host, card);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const answer = await asked;
    const saved = await host.approvals.findAsync(card.id);
    const next = await host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"),
      new AbortController().signal);
    const cards = await host.approvals.listAsync(new ChatIdParams(chat.id));
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(ApprovalRefusal.ModeChanged, saved?.refusal);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(PermissionAnswer.Denied, next);
    Assert.areEqual(`${ApprovalStatus.Denied} ${ApprovalStatus.Denied}`, `${decided.status} ${saved?.status ?? ""}`);
    Assert.areEqual(0, cards.length);
    Assert.areEqual(ApprovalStatus.Denied, published.join(","));
  }

  @TestMethod
  public async savesAnAllowedToolsAskAsDeniedWhenPlanFirstIsTurnedOnWhileTheDecisionIsSaved(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const asked = host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"),
      new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    const find = host.approvals.findAsync.bind(host.approvals);
    const changes: Promise<void>[] = [];
    const finding = mock.method(host.approvals, "findAsync", (...args: Parameters<typeof find>) => {
      if (!Object.isUndefined(args[1]) && changes.length === 0)
        changes.push(ModeGatePathsTests.turnPlanFirstOnAsync(host, chat));
      return find(...args);
    });

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)).finally(() => finding.mock.restore());
    const answer = await asked;
    await Promise.all(changes);
    const saved = await host.approvals.findAsync(card.id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(1, changes.length);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(`${ApprovalStatus.Denied} ${ApprovalStatus.Denied}`, `${decided.status} ${saved?.status ?? ""}`);
  }

  @TestMethod
  public async givesBackTheRefusalOfAnAllowedToolsAskWhoseCardIsWithdrawnBeforeItsDecisionIsSaved(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const asked = host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"),
      new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    const published = ModeGatePathsTests.statusesOf(host, card);
    const withdrawn = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const changes: Promise<void>[] = [];
    const update = host.approvals.updateAsync.bind(host.approvals);
    const updating = mock.method(host.approvals, "updateAsync", async (...args: Parameters<typeof update>) => {
      withdrawn.resolve();
      await released.promise;
      await update(...args);
    });
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync");
    const find = host.approvals.findAsync.bind(host.approvals);
    const finding = mock.method(host.approvals, "findAsync", (...args: Parameters<typeof find>) => {
      if (Object.isUndefined(args[1]))
        return find(...args);
      finding.mock.restore();
      host.engine.modeChanged(null, chat.id);
      granting.mock.mockImplementationOnce(async function (this: ReplyRun, path: ModeGatePath): Promise<ModeGateVerdict> {
        changes.push(ModeGatePathsTests.turnPlanFirstOnAsync(host, chat));
        await withdrawn.promise;
        return await this.grantVerdictAsync(path);
      });
      return find(...args);
    });

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)).finally(() => {
      finding.mock.restore();
      granting.mock.restore();
      released.resolve();
    });
    const answer = await asked;
    await Promise.all(changes);
    updating.mock.restore();
    const saved = await host.approvals.findAsync(card.id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(1, changes.length);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(JSON.stringify([ApprovalStatus.Denied, ApprovalStatus.Denied, [ApprovalStatus.Denied]]),
      JSON.stringify([decided.status, saved?.status, published]));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAnAllowWhenOnlyTheChatsModelChangesWhileItIsSaved(afterSave: boolean): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, work, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const asked = host.engine.askPermissionAsync("session-1", "browser", ModeGatePathsTests.toolAsk("browser.click", "browser", "browser_click"),
      new AbortController().signal);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    const published = ModeGatePathsTests.statusesOf(host, card);
    const changes: Promise<unknown>[] = [];
    const change = (): void => {
      if (changes.length === 0)
        changes.push(host.answeredByAsync(chat.id, new RequestedSettings("fake", "fake-small", null, null, "edit"), work.id));
    };
    const find = host.approvals.findAsync.bind(host.approvals);
    const update = host.approvals.updateAsync.bind(host.approvals);
    const finding = mock.method(host.approvals, "findAsync", (...args: Parameters<typeof find>) => {
      if (!afterSave && !Object.isUndefined(args[1]))
        change();
      return find(...args);
    });
    const updating = mock.method(host.approvals, "updateAsync", async (...args: Parameters<typeof update>) => {
      await update(...args);
      if (afterSave)
        change();
    });

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId)).finally(() => {
      finding.mock.restore();
      updating.mock.restore();
    });
    const answer = await asked;
    await Promise.all(changes);
    const saved = await host.approvals.findAsync(card.id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(1, changes.length);
    Assert.areEqual(PermissionAnswer.AllowedOnce, answer);
    Assert.areEqual(JSON.stringify([ApprovalStatus.Approved, ApprovalStatus.Approved, [ApprovalStatus.Approved]]),
      JSON.stringify([decided.status, saved?.status, published]));
  }

  @TestMethod
  public async withdrawsASendsWaitingCardOfAReplyWithoutAToolSessionOnceItsChatTurnsPlanFirstOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const other = await host.createChatAsync();
    const sending = Assert.throwsAsync(() => host.engine.sendAsync(ModeGatePathsTests.from(host, other.id)), ServiceException);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);

    await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat);
    const withdrawn = await host.approvals.findAsync(card.id);
    const refused = await sending;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(ApprovalStatus.Denied, withdrawn?.status);
    Assert.areEqual(Resources.sendNotAllowed, refused.info.message);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(other.id, null))).length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async sendsNothingForASendsCardOnceItsChatTurnsPlanFirstOnWhileItWaits(withdraws: boolean): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    host.allowsSends = false;
    const { chat, reply } = await ModeGatePathsTests.holdOwnAsync(host);
    const other = await host.createChatAsync();
    const sending = Assert.throwsAsync(() => host.engine.sendAsync(ModeGatePathsTests.from(host, other.id)), ServiceException);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);
    const published = ModeGatePathsTests.statusesOf(host, card);
    const withdrawing = withdraws ? null : mock.method(ReplyRun.prototype, "withdrawRefusedAsync", () => Promise.resolve());

    await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat).finally(() => withdrawing?.mock.restore());
    if (!withdraws)
      await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const refused = await sending;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.sendNotAllowed, refused.info.message);
    Assert.areEqual(`${ApprovalStatus.Denied} ${ApprovalStatus.Denied}`, `${(await host.approvals.findAsync(card.id))?.status ?? ""} ${published.join(",")}`);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(other.id, null))).length);
  }

  @TestMethod
  public async refusesARetryOfAToolsAskAllowedBeforeItsTeammatesModeWasLoweredWithoutACard(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await ModeGatePathsTests.holdAsync(host, chat, bob);
    const ask = (): Promise<PermissionAnswer> => host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal);

    const first = ask();
    await host.until("the card", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const card = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const allowed = await first;
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const retried = await ask();
    await host.engine.waitForIdle();

    Assert.areEqual(`${PermissionAnswer.AllowedOnce} ${PermissionAnswer.Denied}`, `${allowed} ${retried}`);
    Assert.areEqual(1, host.listener.count(EventName.ApprovalCreated));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async deniesAToolsAskAndStopsTheReplyOnceTheTeammatesOwnProviderKindIsGone(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob, work } = await ModeGatePathsTests.arrangeAsync(host);
    await ModeGatePathsTests.holdAsync(host, chat, bob);
    const find = host.providers.findAsync.bind(host.providers);
    const finding = mock.method(host.providers, "findAsync", (...args: Parameters<typeof find>) => args[0] === work.id ? Promise.resolve(null) : find(...args));

    const answer = await host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal)
      .finally(() => finding.mock.restore());
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
    Assert.isTrue((await ModeGatePathsTests.textsAsync(host, chat)).some(t => t.startsWith(Resources.formatTurnStopped(""))));
  }

  @TestMethod
  public async deniesAnAllowedAskWhoseTeammatesModeIsLoweredWhileItsReplyIsMarkedRunningAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const held = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<void>();
    const update = host.messages.updateAsync.bind(host.messages);
    const updating = mock.method(host.messages, "updateAsync", async (...args: Parameters<typeof update>) => {
      if (args[0].id === pending.messageId && args[0].status === MessageStatus.Running) {
        reached.resolve();
        await held.promise;
      }
      await update(...args);
    });

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await reached.promise;
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    held.resolve();
    await host.engine.waitForIdle();
    updating.mock.restore();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    const saved = await host.approvals.findAsync(pending.id);
    Assert.areEqual(ApprovalRefusal.ModeChanged, saved?.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${saved?.status ?? ""} ${saved?.decision ?? ""}`);
    Assert.isTrue(texts.includes("decided no"));
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async passesTheAnswersOfAQuestionFromATeammateWhoseOwnModeOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    host.adapter.questionAsk = new QuestionAsk("req-q", "AskUserQuestion", [new ApprovalQuestion("platform", "Platform", "Which platform?",
      [new QuestionOption("Desktop app", "The window"), new QuestionOption("Web", "A browser")], false, false, false)]);

    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, Resources.answerOptionId,
      [new QuestionAnswer("platform", ["Web"], null)]));
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(Resources.answerOptionId, decided.decision);
    Assert.isTrue(texts.some(t => t.startsWith("answered [") && t.includes("Web")), texts.join("|"));
  }

  @TestMethod
  public async marksAReplyRunningAgainWhenItsOnlyCardIsCancelledAndTheProviderGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host, "read");
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => held.promise;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob tidy the notes", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    const reply = sent.replies[0];
    Assert.isDefined(reply);

    const asked = host.adapter.lastListener?.onApprovalRequested(ModeGatePathsTests.ask(false)).catch(() => "withdrawn");
    await host.until("the card", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const card = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(card);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(card.id, "yes"));
    const answer = await asked;
    const status = (await host.messages.findAsync(reply.id))?.status;
    held.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(ApprovalStatus.Cancelled, decided.status);
    Assert.areEqual("withdrawn", answer);
    Assert.areEqual(MessageStatus.Running, status);
  }

  @TestMethod
  public async savesAnAllowedAskAsDeniedWhenTheTeammatesModeChangesWhileTheDecisionIsSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const saving = ModeGatePathsTests.lowerAtTheSave(host, chat, bob, false);

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes")).finally(() => saving.mock.restore());
    await host.engine.waitForIdle();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${decided.status} ${decided.decision ?? ""}`);
    Assert.areEqual(ApprovalStatus.Denied, (await host.approvals.findAsync(pending.id))?.status);
    Assert.isFalse(texts.includes("decided yes"));
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async overwritesAnAllowedAskAsCancelledWhenTheTeammatesModeChangesRightAfterItIsSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(false);
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    const update = host.approvals.updateAsync.bind(host.approvals);
    const statuses: ApprovalStatus[] = [];
    const updating = mock.method(host.approvals, "updateAsync", (...args: Parameters<typeof update>) => {
      statuses.push(args[0].status);
      return update(...args);
    });
    const saving = ModeGatePathsTests.lowerAtTheSave(host, chat, bob, true);

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes")).finally(() => saving.mock.restore());
    await host.engine.waitForIdle();
    updating.mock.restore();
    const texts = await ModeGatePathsTests.textsAsync(host, chat);

    Assert.areEqual(ApprovalRefusal.ModeChanged, (await host.approvals.findAsync(pending.id))?.refusal);
    Assert.areEqual(`${ApprovalStatus.Approved},${ApprovalStatus.Cancelled}`, statuses.slice(0, 2).join());
    Assert.areEqual(ApprovalStatus.Cancelled, decided.status);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(pending.id))?.status);
    Assert.isFalse(texts.includes("decided yes"));
    Assert.isTrue(texts.includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)));
  }

  @TestMethod
  public async refusesASendToAnotherChatFromATeammateWhoseOwnModeOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob, other } = await ModeGatePathsTests.arrangeSendAsync(host, "read");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);

    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(ModeGatePathsTests.from(host, other.id)), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Unauthorized} ${Resources.formatGrantReadOnly("Bob", "Fake provider")}`, `${refused.info.name} ${refused.info.message}`);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(other.id, null))).length);
  }

  @TestMethod
  public async refusesASendWhoseTeammatesModeChangesBetweenItsCheckAndItsSave(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob, other } = await ModeGatePathsTests.arrangeSendAsync(host, "edit");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const checking = mock.method(ReplyRun.prototype, "requireSendAsync", (): Promise<string> => {
      host.engine.modeChanged(bob.id, chat.id);
      return Promise.resolve("0:0");
    });

    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(ModeGatePathsTests.from(host, other.id)), ServiceException)
      .finally(() => checking.mock.restore());
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.sendNotAllowed, refused.info.message);
  }

  @TestMethod
  public async bindsASendToNoModeOnceItsReplyEndedAndNeverSendsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob, other } = await ModeGatePathsTests.arrangeSendAsync(host, "edit");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const params = ModeGatePathsTests.from(host, other.id);
    const running = await host.engine.describeSendAsync(params);
    const list = host.teammates.listAsync.bind(host.teammates);
    const listing = mock.method(host.teammates, "listAsync", async (transaction?: SqlTransaction) => {
      listing.mock.restore();
      await host.engine.cancelAsync(new MessageIdParams(reply));
      await host.engine.waitForIdle();
      return await list(transaction);
    });

    const ended = await host.engine.describeSendAsync(params).finally(() => listing.mock.restore());

    Assert.isTrue(!Object.isNull(running) && !Object.isNull(ended) && running.binding !== ended.binding);
    await Assert.throwsAsync(() => host.engine.sendAllowedAsync(params, ended?.binding ?? null), ServiceException);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(other.id, null))).length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async refusesABackgroundCommandInAModeThatAsksForNothingWhenTheGateRefusesIt(stops: boolean): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", function (this: ReplyRun): Promise<ModeGateVerdict> {
      return Promise.resolve(new ModeGateVerdict("The gate refuses it.", stops, this.modeGeneration));
    });

    const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(ModeGatePathsTests.commandOf(host)), ServiceException)
      .finally(() => granting.mock.restore());
    await host.engine.cancelAsync(new MessageIdParams(reply)).catch(() => null);
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Unauthorized} The gate refuses it.`, `${refused.info.name} ${refused.info.message}`);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([host.commandCards.length, host.commands.started.length]));
    Assert.areEqual(stops, (await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped("The gate refuses it.")));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async withdrawsABackgroundCommandsWaitingCardAndStartsNothingOnceTheChatPlansFirstOrTheModeTurnsReadOnly(plans: boolean): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    host.allowsCommands = false;
    const { chat, work, bob } = await ModeGatePathsTests.arrangeAsync(host);
    const reply = plans ? await ModeGatePathsTests.holdOwnReplyAsync(host, chat, work) : await ModeGatePathsTests.holdAsync(host, chat, bob);
    const starting = Assert.throwsAsync(() => host.engine.startCommandAsync(ModeGatePathsTests.commandOf(host)), ServiceException);
    const card = await ModeGatePathsTests.onlyCardAsync(host, chat);

    if (plans)
      await ModeGatePathsTests.turnPlanFirstOnAsync(host, chat);
    else
      await host.dispatcher.dispatch(new Request("lower", MethodName.ChatSetMemberMode, new ChatMemberModeParams(chat.id, bob.id, "read").toJson()));
    const refused = await starting;
    const withdrawn = await host.approvals.findAsync(card.id);
    await host.engine.cancelAsync(new MessageIdParams(reply)).catch(() => null);
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.commandStartAction, card.nativeKind);
    Assert.areEqual(plans ? `${ApprovalStatus.Denied} ${Resources.denyOptionId}` : `${ApprovalStatus.Cancelled} `, `${withdrawn?.status ?? ""} ${withdrawn?.decision ?? ""}`);
    Assert.areEqual(ErrorCode.Unauthorized, refused.info.name);
    Assert.areEqual(0, host.commands.started.length);
  }

  @TestMethod
  public async startsNoBackgroundCommandWhenTheTeammatesModeIsLoweredAfterItsModeWasRead(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    let checked = false;
    let lowered = false;
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", async function (this: ReplyRun, path: ModeGatePath): Promise<ModeGateVerdict> {
      granting.mock.restore();
      const verdict = await this.grantVerdictAsync(path);
      checked = true;
      return verdict;
    });
    const find = host.messages.findAsync.bind(host.messages);
    const finding = mock.method(host.messages, "findAsync", async (...args: Parameters<typeof find>) => {
      const found = await find(...args);
      if (checked && !lowered && args[0] === reply) {
        lowered = true;
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
        host.engine.modeChanged(bob.id, chat.id);
      }
      return found;
    });

    const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(ModeGatePathsTests.commandOf(host)), ServiceException).finally(() => {
      granting.mock.restore();
      finding.mock.restore();
    });
    await host.engine.cancelAsync(new MessageIdParams(reply)).catch(() => null);
    await host.engine.waitForIdle();

    Assert.isTrue(lowered);
    Assert.areEqual(ErrorCode.Unauthorized, refused.info.name);
    Assert.areEqual(0, host.commands.started.length);
  }

  @TestMethod
  public async refusesABackgroundCommandWithoutACardOncePlanFirstIsTurnedOnDuringTheReply(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.unrestrictedModes = ["edit"];
    host.adapter.planMode = "read";
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(ModeGatePathsTests.commandOf(host)), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Unauthorized} ${Resources.commandReadOnly}`, `${refused.info.name} ${refused.info.message}`);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([host.commandCards.length, host.commands.started.length]));
  }

  private static commandOf(host: CoreHost): CommandStartParams {
    const token = SenderEnvironment.read(host.adapter.requests.at(-1)?.environment ?? {});
    Assert.isNotNull(token);
    return new CommandStartParams(token, "npm test", "Test");
  }

  private static get changed(): string {
    return Resources.formatModeCeilingChanged("Bob", "Fake provider");
  }

  private static async startAndFollowAWakeAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run it in the background", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    wake?.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();
  }

  private static async allowAnAskAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.approvalAsk = ModeGatePathsTests.ask(true);
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
  }

  private static async moveATurnAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = new FakeProviderAdapter("other");
    other.modeIds = ["write", "look"];
    other.editsUnaskedModes = ["write"];
    other.readOnlyModes = ["look"];
    host.registry.register(other);
    const { chat, bob, work } = await ModeGatePathsTests.arrangeAsync(host);
    const spare = await host.createProviderAsync("other", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-small", "low")] }));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ModeGatePathsTests.hour).toISOString()));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob one", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
  }

  private static async askAndSendAsync(): Promise<void> {
    await using host = await ModeGatePathsTests.toolsHostAsync();
    const { chat, bob, other } = await ModeGatePathsTests.arrangeSendAsync(host, "read");
    const reply = await ModeGatePathsTests.holdAsync(host, chat, bob);
    await host.engine.askPermissionAsync("session-1", "notes", ModeGatePathsTests.notes, new AbortController().signal).catch(() => PermissionAnswer.Denied);
    await host.engine.sendAsync(ModeGatePathsTests.from(host, other.id)).catch(() => null);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();
  }

  private static lowerAfterTheCheck(host: CoreHost, chat: Chat, bob: Teammate): ReturnType<typeof mock.method> {
    const granting = mock.method(ReplyRun.prototype, "grantVerdictAsync", async function (this: ReplyRun): Promise<ModeGateVerdict> {
      granting.mock.restore();
      const generation = this.modeGeneration;
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
      host.engine.modeChanged(bob.id, chat.id);
      return new ModeGateVerdict(null, false, generation);
    });
    return granting;
  }

  private static lowerAtTheSave(host: CoreHost, chat: Chat, bob: Teammate, after: boolean): ReturnType<typeof mock.method> {
    const lowerAsync = async (): Promise<void> => {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
      host.engine.modeChanged(bob.id, chat.id);
    };
    if (!after) {
      const judging = mock.method(ReplyRun.prototype, "decisionVerdictAsync", async function (this: ReplyRun, approval: Approval): Promise<ModeGateVerdict> {
        judging.mock.restore();
        const verdict = await this.decisionVerdictAsync(approval);
        await lowerAsync();
        return verdict;
      });
      return judging;
    }
    const connection = host.context.database.connection;
    const save = connection.runInTransactionAsync.bind(connection);
    const find = host.approvals.findAsync.bind(host.approvals);
    const deciding = new Set<unknown>();
    const finding = mock.method(host.approvals, "findAsync", (...args: Parameters<typeof find>) => {
      deciding.add(args[1]);
      return find(...args);
    });
    const saving = mock.method(connection, "runInTransactionAsync", async (...args: Parameters<typeof save>): Promise<unknown> => {
      const [work, ...rest] = args;
      let decides = false;
      const saved = await save(async transaction => {
        const result = await work(transaction);
        decides = deciding.has(transaction);
        return result;
      }, ...rest);
      if (decides) {
        saving.mock.restore();
        finding.mock.restore();
        await lowerAsync();
      }
      return saved;
    });
    return saving;
  }

  private static async steerAsync(lowers: boolean = false, late: boolean = false): Promise<{ steers: readonly string[]; texts: readonly string[] }> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = (_request, signal) => {
      signal.addEventListener("abort", () => held.resolve(), { once: true });
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t.text);
        return Promise.resolve(true);
      });
      return held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob tidy the notes", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    if (lowers)
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    const granting = late ? ModeGatePathsTests.lowerAfterTheCheck(host, chat, bob) : null;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Bob also this", null, null, [], [bob.id]),
      MessageDelivery.Steer));
    await host.until("the steer or the stop", async () => steers.length === 1
      || (await ModeGatePathsTests.textsAsync(host, chat)).includes(Resources.formatTurnStopped(ModeGatePathsTests.changed)), host.runs())
      .finally(() => granting?.mock.restore());
    held.resolve();
    await host.engine.waitForIdle();
    return { steers, texts: await ModeGatePathsTests.textsAsync(host, chat) };
  }

  private static toolAsk(action: string, module: string, tool: string | null): PermissionAsk {
    const served = Object.isNull(tool) ? null : { tool, input: {} };
    return new PermissionAsk(action, "Change it", new PermissionPayload(module, "s1", PermissionRisk.High, [], served).toJson(), false);
  }

  private static async holdOwnAsync(host: CoreHost): Promise<HeldReply> {
    const { chat, work } = await ModeGatePathsTests.arrangeAsync(host);
    return new HeldReply(chat, work, await ModeGatePathsTests.holdOwnReplyAsync(host, chat, work));
  }

  private static async holdOwnReplyAsync(host: CoreHost, chat: Chat, work: Provider): Promise<string> {
    host.adapter.modeIds = ["edit", "read", "plan"];
    host.adapter.readOnlyModes = ["read", "plan"];
    host.adapter.planMode = "plan";
    host.adapter.returnsToPlan = true;
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "tidy the notes", null, null),
      new RequestedSettings("fake", null, null, null, "edit"), work.id));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    const reply = sent.replies[0];
    Assert.isDefined(reply);
    await host.until("the reply's saved session",
      async () => !Object.isNullOrUndefined((await host.messages.findAsync(reply.id))?.provenance?.nativeSessionId), host.runs());
    return reply.id;
  }

  private static async onlyCardAsync(host: CoreHost, chat: Chat): Promise<Approval> {
    await host.until("the card", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const card = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(card);
    return card;
  }

  private static statusesOf(host: CoreHost, card: Approval): ApprovalStatus[] {
    const statuses: ApprovalStatus[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name !== EventName.ApprovalUpdated)
          return;
        const approval = Approval.fromJson(event.payload);
        if (approval.id === card.id)
          statuses.push(approval.status);
      }
    });
    return statuses;
  }

  private static async turnPlanFirstOnAsync(host: CoreHost, chat: Chat): Promise<void> {
    host.engine.modeChanged(null, chat.id);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.engine.modeChanged(null, chat.id);
    await host.engine.planFirstAsync(chat.id);
  }

  private static toolsHostAsync(): Promise<CoreHost> {
    return CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions());
  }

  private static async holdAsync(host: CoreHost, chat: Chat, bob: Teammate): Promise<string> {
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob tidy the notes", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    const reply = sent.replies[0];
    Assert.isDefined(reply);
    return reply.id;
  }

  private static async arrangeSendAsync(host: CoreHost, mode: string): Promise<{ chat: Chat; bob: Teammate; other: Chat }> {
    const project = await host.openProjectAsync();
    const { bob } = await ModeGatePathsTests.arrangeAsync(host, mode);
    const chat = await host.createChatAsync(project);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    return { chat, bob, other: await host.createChatAsync(project, "Bugs") };
  }

  private static from(host: CoreHost, targetId: string): MessageSendParams {
    return new MessageSendParams(targetId, "What changed?", null, null, [], [], null, SenderEnvironment.read(host.adapter.requests.at(-1)?.environment ?? {}));
  }

  private static async pushAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob keep going", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    await host.dispatcher.dispatch(new Request("lower", MethodName.ChatSetMemberMode, new ChatMemberModeParams(chat.id, bob.id, "read").toJson()));
    await host.engine.waitForIdle();
  }

  private static async arrangeAsync(host: CoreHost, mode: string = "edit"): Promise<{ chat: Chat; bob: Teammate; work: Provider }> {
    host.adapter.modeIds = ["edit", "read"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.readOnlyModes = ["read"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low", null,
      mode));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    return { chat, bob, work };
  }

  private static async leaveAPlanAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangePlanAsync(host);
    const plan = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(plan.id, "yes"));
    await host.engine.waitForIdle();
  }

  private static async leaveAHelpersPlanAsync(host: CoreHost, chat: Chat, bob: Teammate, beforeLeaving: () => Promise<void>): Promise<string> {
    const plan = host.adapter.approvalAsk;
    Assert.isNotNull(plan);
    host.adapter.approvalAsk = null;
    let left = "";
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix the tests", "Fix them."));
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
        return;
      }
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      const chosen = await listener.onApprovalRequested(plan);
      await beforeLeaving();
      const leaves = await listener.onPlanLeavingAsync?.() ?? null;
      if (leaves === true)
        listener.onPlanLeft?.();
      left = `${chosen} ${String(leaves)}`;
    };
    const pending = await ModeGatePathsTests.pendingAsync(host, chat, bob);
    await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "yes"));
    await host.engine.waitForIdle();
    return left;
  }

  private static async arrangePlanAsync(host: CoreHost): Promise<{ chat: Chat; bob: Teammate }> {
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.modeIds = ["edit", "read", "plan"];
    host.adapter.readOnlyModes = ["read", "plan"];
    host.adapter.planMode = "plan";
    host.adapter.planExitKind = "ExitPlan";
    host.adapter.approvalAsk = new ApprovalAsk("Plan", ApprovalKind.Tool, "ExitPlan", "Plan", null, [
      new ApprovalOption("yes", "Approve", ApprovalOutcome.Approved, ApprovalScope.Once), new ApprovalOption("no", "Keep planning", ApprovalOutcome.Denied,
        ApprovalScope.Once)]);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    return { chat, bob };
  }

  private static async nextPendingAsync(host: CoreHost, chat: Chat, decided: Approval): Promise<Approval> {
    const next = async (): Promise<Approval | undefined> =>
      (await host.approvals.listAsync(new ChatIdParams(chat.id))).find(t => t.id !== decided.id && t.status === ApprovalStatus.Pending);
    await host.until("the next approval", async () => !Object.isUndefined(await next()), host.runs());
    const pending = await next();
    Assert.isDefined(pending);
    return pending;
  }

  private static async pendingAsync(host: CoreHost, chat: Chat, bob: Teammate): Promise<Approval> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run the tests", null, null, [], [bob.id]));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const pending = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isDefined(pending);
    return pending;
  }

  private static ask(denies: boolean): ApprovalAsk {
    const allow = new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);
    const deny = new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
    return new ApprovalAsk("Run tests", ApprovalKind.Command, "command", "Run tests", null, denies ? [allow, deny] : [allow]);
  }

  private static async repliesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => !Object.isNull(t.teammateId));
  }

  private static async textsAsync(host: CoreHost, chat: Chat): Promise<readonly string[]> {
    return (await ModeGatePathsTests.repliesAsync(host, chat)).flatMap(t => t.details.map(d => d.text));
  }
}
