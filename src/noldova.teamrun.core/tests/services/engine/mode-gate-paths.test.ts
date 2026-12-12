/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ModeGate, ModeGatePath, Resources, TurnOutcome, TurnResult, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import { type Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, type Chat, ChatIdParams,
  ChatMemberModeParams, ChatMemberParams, ChatPlanFirstParams, Harness, type Message, MessageListParams, MessageSendParams, MessageStatus, MethodName,
  ObservedSettings, type Provider, Request, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ModeGatePathsTests {
  private static readonly hour: number = 3_600_000;
  private static readonly routes: Readonly<Record<ModeGatePath, string | null>> = {
    [ModeGatePath.TurnStart]: null,
    [ModeGatePath.PlanFirstToggle]: "waits for PR #1076, issue #1120",
    [ModeGatePath.PlanExit]: "waits for PR #1076, issue #1118",
    [ModeGatePath.Wake]: "waits for the wake policy PR, issues #1121, #1122, #1123",
    [ModeGatePath.WakeFollow]: null,
    [ModeGatePath.ApprovalDecision]: null,
    [ModeGatePath.MovedTurn]: null,
    [ModeGatePath.SubAgent]: "waits for PR #1076, issue #23",
    [ModeGatePath.Push]: null
  };

  @TestMethod
  public async passesEveryRoutedPathThroughTheModeGateAndNamesThePullRequestThatRoutesEachOtherOne(): Promise<void> {
    const passing = mock.method(ModeGate.prototype, "passAsync");
    try {
      await ModeGatePathsTests.startAndFollowAWakeAsync();
      await ModeGatePathsTests.allowAnAskAsync();
      await ModeGatePathsTests.moveATurnAsync();
      await ModeGatePathsTests.pushAsync();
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

  private static async pushAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await ModeGatePathsTests.arrangeAsync(host);
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob keep going", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    await host.dispatcher.dispatch(new Request("lower", MethodName.ChatSetMemberMode, new ChatMemberModeParams(chat.id, bob.id, "read").toJson()));
    await host.engine.waitForIdle();
  }

  private static async arrangeAsync(host: CoreHost): Promise<{ chat: Chat; bob: Teammate; work: Provider }> {
    host.adapter.modeIds = ["edit", "read"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.readOnlyModes = ["read"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low", null,
      "edit"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    return { chat, bob, work };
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
