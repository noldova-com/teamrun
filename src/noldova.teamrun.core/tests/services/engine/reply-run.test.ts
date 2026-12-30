/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, parse, relative } from "node:path";
import { mock } from "node:test";

import { CaptureOutcome } from "@noldova/checkpoints.protocol";
import { ServiceException } from "@noldova/teamrun.services";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ActiveRun, ApprovalAsk, ChatAccountConsent, ChatEngine, HandoverNote, type ITurnListener, KnownDrives, ModeGate, ModeGateCeiling, type ModeGateItem,
  ModeGatePath, MovableCommand, MoveNote, PermissionAnswer, PermissionAsk, QuestionAsk,
  ReplyCheckpoints, ReplyRun, ReplyWork, Resources, SharedMcpFailure, SharedMcpFailureKind, SteerOutcome, TaskEnd, TaskStart, ToolCallPermission, ToolCallRecord, TurnDetail,
  TurnOutcome, TurnRequest, TurnResult, TurnRetry, TurnStart, TurnSteer, TurnWake, WakeTurn, WorkFolder } from "@noldova/teamrun.core";
import { Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, BackgroundTaskStatus,
  ContextUsage, ChatCreateParams, ChatIdParams, ChatMemberParams, ChatPlanFirstParams, ChatRewindParams, DetailEventPayload, DetailKind, ErrorCode, EventName, FileChangeReader, Harness,
  Message, MessageAuthor, MessageDetail, MessageIdParams, MessagePageParams, MessageSendParams, MessageStatus, ObservedSettings, PictureSize,
  PlanWindow, PlanWindowName, Provenance, type Provider, QuestionAnswer, QuestionOption, ReplyAction, ReplyPanel, ReplyPlan, ReplyRetryingPayload, ReplyUsage,
  RequestedSettings, Resources as ProtocolResources, SenderEnvironment, ShownSize, SteerHold,
  SharedMcpProviderSetParams, SharedMcpSecretSetParams, SharedMcpServerDefinition, SharedMcpTransport,
  SubAgent, SubAgentStartParams, SubAgentStatus, SubAgentWaitParams, type Teammate, TeammateCreateParams, WrittenImageReader } from "@noldova/teamrun.protocol";

import { AfterStatusMessages } from "../../fixtures/after-status-messages.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingApprovals } from "../../fixtures/failing-approvals.fixture.js";
import { FailingMessages } from "../../fixtures/failing-messages.fixture.js";
import { HeldFlush } from "../../fixtures/held-flush.fixture.js";
import { HeldMessages } from "../../fixtures/held-messages.fixture.js";
import { HeldRun } from "../../fixtures/held-run.fixture.js";
import { FakePreparedUpdates } from "../../fixtures/fake-prepared-updates.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { FollowedReply } from "../../fixtures/followed-reply.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { RecordedClicks } from "../../fixtures/recorded-clicks.fixture.js";
import { ScriptedLaunchGate } from "../../fixtures/scripted-launch-gate.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { ToolCall } from "../../fixtures/tool-call.fixture.js";

type ProviderShape = "claude" | "codex" | "acp" | "pi";
type NoteToolShape = "acp-move" | "acp-delete" | "codex-mcp" | "claude-mcp" | "pi-mcp";

class StartedAsk {
  public readonly asked: Promise<string>;

  public constructor(asked: Promise<string>) {
    this.asked = asked;
  }
}

@TestClass
export class ReplyRunTests {
  private static readonly requested: RequestedSettings = new RequestedSettings("fake", null, null);
  private static readonly provenance: Provenance = new Provenance(null, ReplyRunTests.requested, new ObservedSettings(null, null, null, null), null,
    false);
  private static readonly png: string = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
  private static readonly cart: { url: string; title: string } = { url: "https://shop.test/cart", title: "Cart" };
  private static readonly paid: { url: string; title: string } = { url: "https://shop.test/paid", title: "Paid" };
  private static readonly MISSING: string = "ENOENT";
  private static readonly unrestricted: number = 3;

  @TestMethod
  public async ignoresAProvidersTitleWithNoChatTitlesToTakeIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("titled-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    await host.messages.insertAsync(reply);
    await new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path).onTitleAsync("The agent's title");
    Assert.areEqual(chat.title, (await host.chats.findAsync(chat.id))?.title);
  }

  @TestMethod
  @TestData("given up", "made.txt")
  @TestData("over before the refusal came", "made.txt")
  @TestData("cancelled", "")
  public async comparesAgainAFolderAnUpdateRefusedOnceTheUpdateIsOverUnlessThePersonStopsTheReply(end: string, files: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message(
      "updated-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []
    );
    await host.messages.insertAsync(reply);
    host.adapter.writeFiles = { "made.txt": "one\n" };
    const work = new ReplyWork(reply, null, null, reply, 0);
    const updates = new FakePreparedUpdates();
    const refused = Promise.withResolvers<void>();
    updates.isUpdating = end !== "over before the refusal came";
    host.checkpoints.compareGate = refused.promise;
    const run = new ReplyRun(
      reply, ReplyRunTests.provenance, work.run, host.messages, host.approvals, host.events, host.directory.path, null, null, null, null, null,
      new ReplyCheckpoints(host.checkpoints), new WorkFolder(project.id, project.rootPath));
    run.followUpdates(updates, work);

    const ended = run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.until("the comparison", () => host.checkpoints.compares.length === 1);
    if (!updates.isUpdating)
      updates.giveUp();
    refused.reject(new Error("No program can start."));
    await updates.waited;
    host.checkpoints.compareGate = null;
    if (end === "cancelled")
      work.run.cancel();
    else
      updates.giveUp();
    await ended;

    const changes = (await host.messages.findAsync(reply.id))?.details.filter(t => t.kind === DetailKind.FileChange) ?? [];
    Assert.areEqual(files, changes.map(t => t.text.replace(Resources.formatWorkingTreeChanges(""), "")).join());
    Assert.areEqual(files.length > 0 ? 2 : 1, host.checkpoints.compares.length);
  }

  @TestMethod
  public async letsEveryReminderThroughWithNothingThatKeepsTheCancelledOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("reminded-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);

    Assert.isFalse(await run.refusesReminderAsync(["Check the runs"]));
  }

  @TestMethod
  public async showsTheAccountARunningReplyMovedToOnceItsRunStartsAndRepeatsNothingWithoutAMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const moved = new Provenance("spare", ReplyRunTests.requested, new ObservedSettings(null, null, null, null), null, false);
    const seen: string[] = [];
    for (const provenance of [moved, ReplyRunTests.provenance]) {
      const id = `reply-${provenance.providerId}`;
      const active = new ActiveRun(id);
      const reply = new Message(id, chat.id, seen.length, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, [])
        .withStart(active.startOnce("t1"));
      await host.messages.insertAsync(reply);

      await new ReplyRun(reply, provenance, active, host.messages, host.approvals, host.events, host.directory.path).answerAsync("Nothing to do.");

      const updates = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload)).filter(t => t.id === id);
      seen.push(updates.map(t => `${t.status} ${t.provenance?.providerId} ${t.details.length}`).join(","));
    }

    Assert.areEqual("Running spare 0,Completed spare 1|Completed null 1", seen.join("|"));
  }

  @TestMethod
  public async readsWhereTheDrivesLeadBeforeItsProvidersTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("drives-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    await host.messages.insertAsync(reply);
    const turns: number[] = [];
    const refresh = mock.method(KnownDrives.shared, "refreshAsync", () => {
      turns.push(host.adapter.requests.length);
      return Promise.resolve();
    });
    try {
      await new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path)
        .executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    }
    finally {
      refresh.mock.restore();
    }

    Assert.areEqual(0, turns[0]);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async endsATurnItsModeGateRefusesRightBeforeTheProviderAsCancelledWithTheRefusalAndNoRequest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("refused-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const asked: string[] = [];
    run.guardMode(new ModeGate(() => host.adapter, async item => {
      asked.push(`${item.path} ${(await host.messages.findAsync(reply.id))?.status ?? "gone"}`);
      return new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, true, null, null);
    }));

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    const saved = await host.messages.findAsync(reply.id);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.isFalse(run.isDispatched);
    Assert.areEqual(`${ModeGatePath.TurnStart} ${MessageStatus.Running}`, asked.join(","));
    Assert.areEqual(MessageStatus.Cancelled, saved?.status);
    Assert.areEqual(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"),
      saved?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async endsAWakeItsModeGateRefusesBeforeItResumesAndStopsTheWakeEvenIfItsProviderListensLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("refused-wake", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const wake = new WakeTurn({}, false, () => false, "edit");
    await wake.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm test", null, "c1"));
    const gated: string[] = [];
    run.guardMode(new ModeGate(() => host.adapter, item => {
      gated.push(`${item.path} ${item.mode ?? "none"}`);
      return Promise.resolve(new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, true, null, null));
    }));
    const stopped: string[] = [];

    await run.followAsync(wake, host.adapter);
    wake.onInterrupt(() => stopped.push("stopped"));
    const saved = await host.messages.findAsync(reply.id);

    Assert.areEqual(`${ModeGatePath.WakeFollow} edit`, gated.join(","));
    Assert.areEqual("stopped", stopped.join(","));
    Assert.areEqual(MessageStatus.Cancelled, saved?.status);
    Assert.areEqual(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"), saved?.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async checksTheGateAgainWhenTheModeChangesRightAfterAPassAndBeforeTheTurnUsesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("settled-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const ceilings = [new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, false, "fake", null), new ModeGateCeiling("Bob", 0, false, null, null)];
    let read = 0;
    const gate = new ModeGate(() => host.adapter, () => Promise.resolve(ceilings[Math.min(read++, 1)] ?? null));
    const verdict = gate.verdictAsync.bind(gate);
    gate.verdictAsync = async (item: ModeGateItem) => {
      const passed = await verdict(item);
      if (read === 1)
        gate.changed(null, chat.id);
      return passed;
    };
    run.guardMode(gate);

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    Assert.areEqual(2, read);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(reply.id))?.status);
  }

  @TestMethod
  public async passesNoRefusalForAPathBeforeTheRunIsGated(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("ungated", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);

    const ungated = await run.modeRefusalAsync(ModeGatePath.Push);
    const before = `${(await run.grantVerdictAsync(ModeGatePath.Send)).refusal ?? "none"} ${run.modeGeneration || "empty"}`;
    run.guardMode(new ModeGate(() => host.adapter, () => Promise.resolve(new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, true, null, null))));

    Assert.isNull(ungated);
    Assert.areEqual("none empty", before);
    Assert.isNull(await run.modeRefusalAsync(ModeGatePath.Push));
    Assert.isNull((await run.grantVerdictAsync(ModeGatePath.Grant)).refusal);
    Assert.areEqual("", run.modeGeneration);
    Assert.areEqual("ungated", run.messageId);
  }

  @TestMethod
  public async deniesAnAllowedAskAndStopsTheTurnWhenItsGateRefusesTheRunAsTheDecisionReachesTheProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { run, active, executed, approval } = await ReplyRunTests.decidedAsync(host, ReplyRunTests.ask("Leave plan"),
      new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, true, "fake", null));
    await executed;
    const saved = await host.approvals.findAsync(approval.id);
    const texts = (await host.messages.findAsync(approval.messageId))?.details.map(t => t.text) ?? [];

    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${saved?.status ?? ""} ${saved?.decision ?? ""}`);
    Assert.areEqual(ApprovalRefusal.ModeChanged, saved?.refusal);
    Assert.isTrue(active.isCancelled);
    Assert.isTrue(texts.some(t => t.includes(Resources.formatPlanFirstTurnedOn("Bob", "Fake provider"))));
    await Assert.throwsAsync(() => run.requireSendAsync("other"), ServiceException);
  }

  @TestMethod
  public async waitsForTheDiskWithEverySaveButWhatItsProviderStreams(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const holding = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => {
      holding.resolve();
      return Promise.resolve();
    };
    const streamed = mock.method(host.messages, "updateStreamedAsync");
    const waited = mock.method(host.messages, "updateAsync");
    const { active, listener, executed } = await ReplyRunTests.hold(host);
    await holding.promise;
    const before = waited.mock.callCount();
    const started = streamed.mock.callCount();

    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Hello", null, "t1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Hello there", null, "t1"));
    await listener.onUsageAsync(new ReplyUsage(5, 10, null, null));
    await listener.onObservedAsync(new ObservedSettings("fake-model", null, null, null));
    const meanwhile = waited.mock.callCount() - before;
    await ReplyRunTests.askAsync(host, listener);
    active.cancel();
    await executed;
    streamed.mock.restore();
    waited.mock.restore();

    Assert.areEqual(0, meanwhile);
    Assert.areEqual(Array(4).fill(MessageStatus.Running).join(), streamed.mock.calls.slice(started).map(t => t.arguments[0].status).join());
    Assert.isTrue(waited.mock.calls.some(t => t.arguments[0].status === MessageStatus.AwaitingApproval));
    Assert.areEqual(MessageStatus.Cancelled, waited.mock.calls.at(-1)?.arguments[0].status);
  }

  @TestMethod
  public async showsTheStepsStreamedWhileAStatusWaitsForTheDiskAndNeverThatStatusBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.detailTexts = [];
    const { active, listener, executed } = await ReplyRunTests.hold(host);
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Hello", null, "t1"));
    using flush = new HeldFlush(host.messages, t => t.status === MessageStatus.AwaitingApproval);

    const { asked } = ReplyRunTests.startAsk(listener);
    await flush.reached.promise;
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Hello there", null, "t1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "More", null, "t2"));
    await listener.onUsageAsync(new ReplyUsage(5, 10, null, null));
    const meanwhile = ReplyRunTests.lastShown(host);
    const created = host.listener.next(EventName.ApprovalCreated);
    flush.release();
    await created;
    const after = ReplyRunTests.lastShown(host);
    active.cancel();
    await executed;
    await Assert.throwsAsync(() => asked, ServiceException);

    Assert.areEqual(MessageStatus.Running, meanwhile.status);
    Assert.areEqual(MessageStatus.AwaitingApproval, after.status);
    Assert.areEqual("Hello there|More", after.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async showsAStepOfTeamRunsOwnOnlyOnceItIsOnTheDiskAndThenAsItsNewestAndInItsPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.detailTexts = [];
    const { reply, active, run, executed } = await ReplyRunTests.hold(host);
    using flush = new HeldFlush(host.messages, t => t.details.some(u => u.text === "TeamRun's"));

    const recorded = run.recordDetailAsync(new TurnDetail(DetailKind.Note, "TeamRun's", null, "own"));
    await flush.reached.promise;
    await run.onDetailAsync(new TurnDetail(DetailKind.Text, "Streamed", null, "t1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "TeamRun's, changed", null, "own"));
    const meanwhile = ReplyRunTests.shownSteps(host, reply.id);
    flush.release();
    await recorded;
    const after = ReplyRunTests.shownSteps(host, reply.id);
    await run.onUsageAsync(new ReplyUsage(5, 10, null, null));
    const whole = ReplyRunTests.lastShown(host);
    active.cancel();
    await executed;

    Assert.areEqual("Streamed", meanwhile);
    Assert.areEqual("Streamed|TeamRun's, changed", after);
    Assert.areEqual("TeamRun's, changed|Streamed", whole.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async showsAStepsStreamedResultAfterTheRecordOfItsToolCallThatWaitedForTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.detailTexts = [];
    const { active, run, executed } = await ReplyRunTests.hold(host);
    const call = { servedTool: "browser_console", servedInput: {} };
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Console", call, "k1"));
    using flush = new HeldFlush(host.messages, t => JSON.stringify(t.details).includes(ReplyRunTests.cart.url));

    run.noteToolCall(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.cart }));
    await flush.reached.promise;
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Console, read", call, "k1"));
    const meanwhile = host.listener.count(EventName.DetailUpdated);
    flush.release();
    await host.until("the record's step", () => host.listener.count(EventName.DetailUpdated) > meanwhile);
    const shown = host.listener.events.findLast(t => t.name === EventName.DetailUpdated);
    active.cancel();
    await executed;

    Assert.areEqual(1, meanwhile);
    Assert.isDefined(shown);
    Assert.areEqual("Console, read", DetailEventPayload.fromJson(shown.payload).detail.text);
  }

  @TestMethod
  public async showsAHelpersStepThatCameWhileTheReplysEndWaitedForTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore",
      new SubAgent("a1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "a1")];
    using flush = new HeldFlush(host.messages, t => t.status === MessageStatus.Completed);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await flush.reached.promise;

    await ReplyRunTests.listenerOf(host).onDetailAsync(new TurnDetail(DetailKind.Reasoning, "From the helper", null, "h1", "a1"));
    flush.release();
    await host.engine.waitForIdle();
    const ended = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .find(t => t.status === MessageStatus.Completed);

    Assert.isTrue(ended?.details.some(t => t.text === "From the helper") === true, ended?.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async savesAFailedReplysErrorAndItsStatusTogether(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "The provider stopped.";
    const saves = mock.method(host.messages, "updateAsync");

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    saves.mock.restore();
    const withError = saves.mock.calls.map(t => t.arguments[0]).filter(t => t.details.some(u => u.kind === DetailKind.Error));

    Assert.isTrue(withError.length > 0);
    Assert.isTrue(withError.every(t => t.status === MessageStatus.Failed), withError.map(t => t.status).join());
  }

  private static async startMovableAsync(host: CoreHost): Promise<ReplyRun> {
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    run.onCommandMovable(new MovableCommand("call-1", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolCallId: "call-1", status: "in_progress" }, "item-1"));
    return run;
  }

  private static changesIn(host: CoreHost): readonly JsonValue[] {
    return host.listener.events.filter(t => t.name === EventName.DetailUpdated).map(t => DetailEventPayload.fromJson(t.payload).detail.payload);
  }

  private static startAsk(listener: ITurnListener): StartedAsk {
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("late"));
    void asked.catch(() => undefined);
    return new StartedAsk(asked);
  }

  private static lastShown(host: CoreHost): Message {
    const event = host.listener.events.findLast(t => t.name === EventName.MessageUpdated);
    Assert.isDefined(event);
    return Message.fromJson(event.payload);
  }

  private static shownSteps(host: CoreHost, messageId: string): string {
    return host.listener.events.filter(t => t.name === EventName.DetailAppended || t.name === EventName.DetailUpdated)
      .map(t => DetailEventPayload.fromJson(t.payload)).filter(t => t.messageId === messageId).map(t => t.detail.text).join("|");
  }

  @TestMethod
  public async waitsForTheDiskWithAStepOfTeamRunsOwnThatAProviderWouldStream(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("own-steps", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const saves: string[] = [];
    const update = host.messages.updateAsync.bind(host.messages);
    const updateStreamed = host.messages.updateStreamedAsync.bind(host.messages);
    host.messages.updateAsync = async (message, transaction) => {
      saves.push(`waits ${message.details.at(-1)?.text ?? ""}`);
      await update(message, transaction);
    };
    host.messages.updateStreamedAsync = async message => {
      saves.push(`streams ${message.details.at(-1)?.text ?? ""}`);
      await updateStreamed(message);
    };

    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "provider", null, "n1"));
    await run.recordDetailAsync(new TurnDetail(DetailKind.Note, "started", null, "n2"));
    await run.recordDetailAsync(new TurnDetail(DetailKind.Note, "stopped", null, "n2"));

    Assert.areEqual("streams provider,waits started,waits stopped", saves.join());
  }

  @TestMethod
  public async deniesAnAllowedAskWhoseTurnIsStoppedBeforeTheDecisionReachesTheProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const held = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<void>();
    const update = host.messages.updateAsync.bind(host.messages);
    let awaiting = false;
    const updating = mock.method(host.messages, "updateAsync", async (...args: Parameters<typeof update>) => {
      awaiting ||= args[0].status === MessageStatus.AwaitingApproval;
      if (awaiting && args[0].status === MessageStatus.Running) {
        reached.resolve();
        await held.promise;
      }
      await update(...args);
    });
    const { active, executed, approval } = await ReplyRunTests.decidedAsync(host, ReplyRunTests.ask("Stop"),
      new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, false, "fake", null));

    await reached.promise;
    active.cancel();
    held.resolve();
    await executed.catch(() => undefined);
    updating.mock.restore();
    const saved = await host.approvals.findAsync(approval.id);

    Assert.areEqual(ApprovalRefusal.Stopped, saved?.refusal);
    Assert.areEqual(`${ApprovalStatus.Denied} no`, `${saved?.status ?? ""} ${saved?.decision ?? ""}`);
    Assert.isFalse((await host.messages.findAsync(approval.messageId))?.details.some(t => t.text === "decided yes") ?? true);
  }

  @TestMethod
  public async cancelsAnAllowedAskWithNoDenialAndKeepsTheTurnWhenTheTeammatesModeOnlyReadsAsTheDecisionReachesTheProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const only = new ApprovalAsk("only", ApprovalKind.Command, "command", "Only allow", null,
      [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    host.adapter.modeIds = ["read"];
    host.adapter.readOnlyModes = ["read"];
    const { executed, approval } = await ReplyRunTests.decidedAsync(host, only, new ModeGateCeiling("Bob", 0, false, "fake", null));
    await executed.catch(() => undefined);
    const saved = await host.approvals.findAsync(approval.id);

    const texts = (await host.messages.findAsync(approval.messageId))?.details.map(t => t.text) ?? [];

    Assert.areEqual(ApprovalStatus.Cancelled, saved?.status);
    Assert.isFalse(texts.includes("decided yes"));
    Assert.isFalse(texts.some(t => t.startsWith(Resources.formatTurnStopped(""))));
  }

  @TestMethod
  public async preservesNamedAuthorshipWhenReplacingStreamedDetails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const requested = new RequestedSettings("fake", null, null);
    const provenance = new Provenance(null, requested, new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("named-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending,
      [], provenance, "t", null, null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    host.adapter.streamedTexts = ["part", "complete"];
    const run = new ReplyRun(reply, provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", requested, null));
    const saved = await host.messages.findAsync(reply.id);
    Assert.areEqual(MessageStatus.Completed, saved?.status);
    Assert.areEqual("alice", saved?.teammateId);
    Assert.areEqual("Alice", saved?.teammateName);
    Assert.isTrue(saved?.details.some(t => t.text === "complete") ?? false);
    Assert.isFalse(saved?.details.some(t => t.text === "part") ?? true);
  }

  @TestMethod
  public async answersNoDecisionWhenItsPermissionAskCantBeSavedAndDeniedToTheCallerWhoWantsAnAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("asking-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [], ReplyRunTests.provenance, "t", "t",
      null, []);
    await host.messages.insertAsync(reply);
    const approvals = new FailingApprovals(host.context, new RangeError("The disk is full."));
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, approvals, host.events, host.directory.path);
    const ask = new PermissionAsk("notes.deleteItem", "Delete the note", { module: "notes", subject: null, risk: "Low", details: [] }, false);

    const decided = await run.decideAsync(ask, new AbortController().signal);
    const answered = await run.onPermissionRequested(ask, new AbortController().signal);
    const stopped = new AbortController();
    stopped.abort();
    const aborted = await run.decideAsync(ask, stopped.signal);

    Assert.isNull(decided);
    Assert.areEqual(PermissionAnswer.Denied, answered);
    Assert.isNull(aborted);
  }

  @TestMethod
  public async endsAStoppedReplyCancelledWhenTheNoteItsFailureWritesFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("stopped-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    const full = new RangeError("The disk is full.");
    const messages = new FailingMessages(host.context, message => message.details.some(t => t.text === Resources.uncomparedWorkingTree), full);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, messages, host.approvals, host.events, host.directory.path);
    host.adapter.steps = [new TurnDetail(DetailKind.Command, "> ls", null, "c1"), (): void => {
      active.cancel();
      throw new TypeError("The turn broke.");
    }];

    const thrown = await Assert.throwsAsync(() => run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null)),
      RangeError);

    Assert.areEqual(full, thrown);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(reply.id))?.status);
  }

  @TestMethod
  public async notesTheUncomparedFolderOfAFailedWakeReplyThatRanACommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("woken-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const messages = new FailingMessages(host.context, message => message.details.some(t => t.text === "> npm run build"), new RangeError("The disk is full."));
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), messages, host.approvals, host.events, host.directory.path);
    const wake = new WakeTurn({});
    await wake.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm test", null, "c1"));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm run build", null, "c2"));

    await run.followAsync(wake, host.adapter);
    const woken = await host.messages.findAsync(reply.id);

    Assert.areEqual(MessageStatus.Failed, woken?.status);
    Assert.areEqual(Resources.uncomparedWorkingTree, woken?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async keepsTheHandoverAMovedTurnWasSentInItsSustainNoteAndNoneWithoutOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const payloads: string[] = [];
    for (const handover of [new HandoverNote("The chat so far", ["Messages 1 to 2 whole"], null), new HandoverNote("The chat so far", ["Left out: message 1"], "Codex reads it"),
      null]) {
      const reply = new Message(`moved-${payloads.length}`, chat.id, payloads.length, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t",
        null, null, []);
      await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
      await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null), [],
        new MoveNote("Moved", "A new session", null, null), handover);
      payloads.push(JSON.stringify((await host.messages.findAsync(reply.id))?.details.find(t => t.text === "Moved")?.payload));
    }

    Assert.areEqual([
      JSON.stringify({ source: Resources.sustainSource, [Resources.sustainSessionField]: "A new session",
        [Resources.sustainHandoverField]: "The chat so far", [Resources.sustainCarriedField]: ["Messages 1 to 2 whole"] }),
      JSON.stringify({ source: Resources.sustainSource, [Resources.sustainSessionField]: "A new session",
        [Resources.sustainHandoverField]: "The chat so far", [Resources.sustainCarriedField]: ["Left out: message 1"], [Resources.sustainReadsField]: "Codex reads it" }),
      JSON.stringify({ source: Resources.sustainSource, [Resources.sustainSessionField]: "A new session" })].join("|"), payloads.join("|"));
  }

  @TestMethod
  public async notesEachSharedServerFailureOnceAndOnlyWhileTheReplyRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("shared-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const failure = new SharedMcpFailure("p-codex", "Work", "docs", SharedMcpFailureKind.Connection);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    host.adapter.afterDetails = async () => {
      await run.onSharedServerFailedAsync(failure);
      await run.onSharedServerFailedAsync(failure);
    };

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await run.onSharedServerFailedAsync(new SharedMcpFailure("p-codex", "Work", "search", SharedMcpFailureKind.SignIn));

    Assert.areEqual(JSON.stringify([Resources.formatSharedMcpServerFailed(failure)]),
      JSON.stringify((await host.messages.findAsync(reply.id))?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  public async announcesThinkingUntilThinkingTextOrAnotherDetailAndStoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.thinkingBeforeDetails = 3;
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Reasoning, "Planning", null, null)];
    host.adapter.thinkingAfterDetails = 2;
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const replyId = Listed.at(sent.replies, 0).id;
    const names = host.listener.names().filter(t => t === EventName.ReplyThinking || t === EventName.DetailAppended);
    Assert.areEqual([EventName.ReplyThinking, EventName.DetailAppended, EventName.DetailAppended, EventName.ReplyThinking].join(","), names.join(","));
    const payloads = host.listener.events.filter(t => t.name === EventName.ReplyThinking).map(t => MessageIdParams.fromJson(t.payload).messageId);
    Assert.areEqual([replyId, replyId].join(","), payloads.join(","));
    const before = JSON.stringify((await host.messages.findAsync(replyId))?.toJson());
    host.adapter.lastListener?.onThinking();
    Assert.areEqual(2, host.listener.count(EventName.ReplyThinking));
    Assert.areEqual(before, JSON.stringify((await host.messages.findAsync(replyId))?.toJson()));
  }

  @TestMethod
  public async announcesACompactionsStartAndEndWhileItsReplyRunsAndNothingOnceItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.compacts = true;
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const replyId = sent.replies[0]?.id;
    const compactions = (): string => host.listener.events.filter(t => t.name === EventName.ReplyCompactionStarted || t.name === EventName.ReplyCompactionEnded)
      .map(t => `${t.name}:${String(MessageIdParams.fromJson(t.payload).messageId === replyId)}`).join(",");
    const during = compactions();
    host.adapter.lastListener?.onCompacting(true);

    Assert.areEqual(`${EventName.ReplyCompactionStarted}:true,${EventName.ReplyCompactionEnded}:true`, during);
    Assert.areEqual(during, compactions());
  }

  @TestMethod
  public async announcesARetryWithItsAttemptAndReasonAndItsEndWhileItsReplyRunsAndNothingOnceItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.retries = true;
    const provider = await host.providerOfAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    const replyId = String(sent.replies[0]?.id);
    const retries = (): string => JSON.stringify(host.listener.events.filter(t => t.name === EventName.ReplyRetrying || t.name === EventName.ReplyRetryEnded)
      .map(t => [t.name, t.payload]));
    const during = retries();
    host.adapter.lastListener?.onRetrying?.(new TurnRetry(3, 10, "Overloaded"));

    Assert.areEqual(JSON.stringify([[EventName.ReplyRetrying, new ReplyRetryingPayload(replyId, 2, 10, "HTTP 429: rate limit").toJson()],
      [EventName.ReplyRetryEnded, new MessageIdParams(replyId).toJson()]]), during);
    Assert.areEqual(during, retries());
  }

  @TestMethod
  public async putsTheActionAFailedTurnOffersOnItsErrorDetail(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Grok doesn't offer the model grok-4.7.";
    const plain = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "plain", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.action = ReplyAction.ChooseModel;
    const offered = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "offered", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const errorAsync = async (id: string): Promise<string> => JSON.stringify((await host.messages.findAsync(id))?.details.find(t => t.kind === DetailKind.Error)?.payload);

    Assert.areEqual("null", await errorAsync(Listed.at(plain.replies, 0).id));
    Assert.areEqual(JSON.stringify({ action: ReplyAction.ChooseModel }), await errorAsync(Listed.at(offered.replies, 0).id));
    Assert.areEqual(MessageStatus.Failed, (await host.messages.findAsync(Listed.at(offered.replies, 0).id))?.status);
  }

  @TestMethod
  public async showsAReachedStepLimitsOwnWordsAloneAndOffersNoNewSessionWhenTheNextReplyReachesItToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Claude Code stopped after 400 steps.";
    host.adapter.action = ReplyAction.RaiseStepLimit;
    const errors: string[] = [];
    for (const text of ["one", "two"]) {
      const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null), ReplyRunTests.requested, provider));
      await host.engine.waitForIdle();
      const error = (await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.details.find(t => t.kind === DetailKind.Error);
      errors.push(`${error?.text}|${JSON.stringify(error?.payload)}`);
    }

    const said = `Claude Code stopped after 400 steps.|${JSON.stringify({ action: ReplyAction.RaiseStepLimit })}`;
    Assert.areEqual([said, said].join("\n"), errors.join("\n"));
  }

  @TestMethod
  public async offersANewSessionOnlyWhenATurnFailsAgainInTheSessionTheTeammatesLastReplyFailedInHoweverManyMessagesCameBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Internal error";
    host.adapter.code = -32603;
    let session: string | null | undefined = null;
    const send = async (text: string): Promise<string> => {
      const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null), ReplyRunTests.requested, provider));
      await host.engine.waitForIdle();
      const reply = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
      session = reply?.provenance?.nativeSessionId;
      const error = reply?.details.find(t => t.kind === DetailKind.Error);
      return `${error?.text}|${JSON.stringify(error?.payload)}`;
    };

    const first = await send("one");
    for (let i = 0; i < 25; i++)
      await host.messages.insertAsync(new Message(`between-${i}`, chat.id, await host.messages.nextSequenceAsync(chat.id), MessageAuthor.User, null,
        MessageStatus.Completed, [], null, "t", null, "t", []));
    const again = await send("two");
    const failedIn = String(session);
    host.adapter.code = null;
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.error = null;
    await send("three");
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Internal error";
    const afterAnAnswer = await send("four");

    Assert.areEqual(`${Resources.formatTurnFailed("Internal error")}|null`, first);
    const offered = JSON.stringify({ action: ReplyAction.NewSession, nativeSessionId: failedIn });
    Assert.areEqual(`${Resources.formatTurnFailedAgain("Internal error")}|${offered}`, again);
    const coded = Resources.formatReplyFailed("fake", provider, Resources.formatTurnKindCoded(Resources.failedTurnKind, -32603));
    Assert.areEqual(2, host.log.lines.filter(t => t === coded).length);
    Assert.isTrue(host.log.lines.includes(Resources.formatReplyFailed("fake", provider, Resources.failedTurnKind)));
    Assert.areEqual(`${Resources.formatTurnFailed("Internal error")}|null`, afterAnAnswer);
  }

  @TestMethod
  public async marksAFailedTurnsErrorUsedUpWithItsResetOnlyWhileItsOwnProvidersPlanIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    const at = (offset: number): string => new Date(host.timer.now() + offset).toISOString();
    const reset = at(3_600_000);
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "You've hit your limit.";
    host.planUsage.record("fake", "other", [new PlanWindow(PlanWindowName.FiveHour, 100, reset)], at(0));
    host.planUsage.record("fake", provider, [new PlanWindow(PlanWindowName.FiveHour, 42, reset)], at(0));
    const send = async (text: string): Promise<string> => {
      const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null), ReplyRunTests.requested, provider));
      await host.engine.waitForIdle();
      return JSON.stringify((await host.messages.findAsync(sent.replies[0]?.id ?? String.empty))?.details.find(t => t.kind === DetailKind.Error)?.payload);
    };

    const open = await send("open");
    host.adapter.afterDetails = () => host.adapter.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 100, reset)], at(1));
    const timed = await send("timed");
    host.adapter.action = ReplyAction.ChooseModel;
    host.adapter.afterDetails = () => host.adapter.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Weekly, 100, null)], at(2));
    const untimed = await send("untimed");
    host.adapter.action = null;
    host.adapter.afterDetails = null;
    const project = await host.openProjectAsync();
    const reply = new Message("placeless-reply", (await host.createChatAsync(project)).id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [],
      ReplyRunTests.provenance, "t", null, null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    await new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path)
      .executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    Assert.areEqual("null", open);
    Assert.areEqual(JSON.stringify({ usedUp: true, usedUpUntil: reset }), timed);
    Assert.areEqual(JSON.stringify({ action: ReplyAction.ChooseModel, usedUp: true, usedUpUntil: null }), untimed);
    Assert.areEqual("null", JSON.stringify((await host.messages.findAsync(reply.id))?.details.find(t => t.kind === DetailKind.Error)?.payload));
  }

  @TestMethod
  public async putsAPlanReadingThatLandsAfterAFailedTurnOnItsErrorAndItsLaterResetButNoReadingThatIsntUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const at = (offset: number): string => new Date(host.timer.now() + offset).toISOString();
    const reset = at(3_600_000);
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Quota exceeded.";
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = sent.replies[0]?.id ?? String.empty;
    const errorAsync = async (): Promise<string> => JSON.stringify((await host.messages.findAsync(id))?.details.find(t => t.kind === DetailKind.Error)?.payload);
    const updates = (): string[] => host.listener.events.filter(t => t.name === EventName.DetailUpdated).map(t => JSON.stringify(t.payload));
    const listener = host.adapter.lastListener;
    const before = [await errorAsync(), updates().length];

    await listener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Quota, 100, null)], at(1));
    const assumed = [await errorAsync(), updates().length];
    await listener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Quota, 100, reset)], at(2));
    const read = [await errorAsync(), updates().length];
    await listener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Quota, 100, reset)], at(3));
    const again = updates().length;
    await listener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.Quota, 40, reset)], at(4));

    Assert.areEqual(JSON.stringify(["null", 0]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([JSON.stringify({ usedUp: true, usedUpUntil: null }), 1]), JSON.stringify(assumed));
    Assert.areEqual(JSON.stringify([JSON.stringify({ usedUp: true, usedUpUntil: reset }), 2]), JSON.stringify(read));
    Assert.areEqual(2, again);
    Assert.areEqual(JSON.stringify({ usedUp: true, usedUpUntil: reset }), await errorAsync());
    Assert.isTrue(updates()[1]?.includes(reset) ?? false);
  }

  @TestMethod
  public async keepsAFailuresPlanReadingThatLandsWhileASubAgentsStepReadsTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Quota exceeded.";
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("t1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "a1")];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = sent.replies[0]?.id ?? String.empty;
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const find = host.messages.findAsync.bind(host.messages);
    await ReplyRunTests.changeElsewhereAsync(host, id);
    let landed = false;
    host.messages.findAsync = async (messageId, transaction) => {
      const found = await find(messageId, transaction);
      if (!landed && messageId === id) {
        landed = true;
        await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.Quota, 100, null)], new Date(host.timer.now()).toISOString());
      }
      return found;
    };

    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> ls", null, "c1", "a1"));
    const reply = await find(id);

    Assert.isTrue(landed);
    Assert.areEqual(JSON.stringify({ usedUp: true, usedUpUntil: null }), JSON.stringify(reply?.details.find(t => t.kind === DetailKind.Error)?.payload));
    Assert.isTrue(reply?.details.some(t => t.text === "> ls") ?? false);
  }

  @TestMethod
  public async watchesOnlyItsFirstStartThatNamesASession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("watched-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const gate = new ScriptedLaunchGate(true);

    await run.onStartedAsync(new TurnStart("unwatched", false));
    run.guardLaunch(gate);
    await run.onStartedAsync(new TurnStart(null, false));
    await run.onStartedAsync(new TurnStart("first", false));
    await run.onStartedAsync(new TurnStart("second", true));

    Assert.areEqual(JSON.stringify(["first"]), JSON.stringify(gate.started));
  }

  @TestMethod
  public async stopsWithItsNoteWhenItsGateDoesntConfirmItsStartAndClosesNothingOnAProviderThatCantCloseSessions(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("unconfirmed");
    const chat = await host.createChatAsync(project);
    const reply = new Message("unconfirmed-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    run.guardLaunch(new ScriptedLaunchGate(true, [], false));

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "start", ReplyRunTests.requested, null));

    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName)]),
      JSON.stringify([stored?.status, stored?.details.findLast(t => t.kind === DetailKind.Note)?.text]));
  }

  @TestMethod
  @TestData(TurnOutcome.Completed, null)
  @TestData(TurnOutcome.Failed, "Fixture failed")
  public async endsAsStoppedWithItsNoteOnceWhenItsStartIsntConfirmedHoweverItsProviderEndsTheTurn(outcome: TurnOutcome, error: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("unconfirmed-ended");
    const chat = await host.createChatAsync(project);
    const reply = new Message("unconfirmed-ended-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    run.guardLaunch(new ScriptedLaunchGate(true, [], false));
    host.adapter.runTurn = async (_request, listener) => {
      await listener.onStartedAsync(new TurnStart("session-1", false));
      return new TurnResult(outcome, "session-1", ReplyRunTests.provenance.observed, error);
    };

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "start", ReplyRunTests.requested, null));

    const stored = await host.messages.findAsync(reply.id);
    const note = Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName);
    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, 1, 0]), JSON.stringify([stored?.status, stored?.details.filter(t => t.text === note).length,
      stored?.details.filter(t => t.kind === DetailKind.Error).length]));
  }

  @TestMethod
  public async asksItsGateAgainAfterEveryWaitOfItsStartAndStartsNoTurnWhenTheGateRestrictsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const restricted = await ReplyRunTests.gatedAsync(host, "restricted", [false, true]);
    const allowed = await ReplyRunTests.gatedAsync(host, "allowed", [false, false]);

    Assert.areEqual(JSON.stringify(new GatedStart(0, 0, MessageStatus.Completed, true, true)), JSON.stringify(restricted));
    Assert.areEqual(JSON.stringify(new GatedStart(1, 0, MessageStatus.Completed, false, false)), JSON.stringify(allowed));
  }

  @TestMethod
  public async ignoresCallbacksAfterCompletion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const before = JSON.stringify((await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.toJson());
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await listener.onStartedAsync(new TurnStart("late", false));
    await listener.onObservedAsync(new ObservedSettings("fake", "late", null, null));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "late", null, null));
    await listener.onUsageAsync(new ReplyUsage(1, 1, 1, null));
    const ask = new ApprovalAsk("late", ApprovalKind.Command, "command", "late", null, [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    await Assert.throwsAsync(() => listener.onApprovalRequested(ask), ServiceException);
    Assert.areEqual(before, JSON.stringify((await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.toJson()));
  }

  @TestMethod
  public async keepsTheUsageAndPlanUseItsProviderReports(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const context = new ContextUsage(86000, 200000, 167000);
    host.adapter.afterDetails = async () => {
      const listener = ReplyRunTests.listenerOf(host);
      await listener.onUsageAsync(new ReplyUsage(1200, null, null, context));
      await listener.onUsageAsync(new ReplyUsage(null, 340, 0.5, null));
      await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 42, "2026-10-22T05:00:00.000Z")], "2026-10-22T04:00:00.000Z");
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const published = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .filter(t => t.id === id && !Object.isNullOrUndefined(t.provenance?.usage));

    Assert.areEqual(JSON.stringify({ inputTokens: 1200, outputTokens: 340, costUsd: 0.5, context: context.toJson(), cacheReadTokens: null, cacheWriteTokens: null, reasoningTokens: null }),
      JSON.stringify((await host.messages.findAsync(id))?.provenance?.usage?.toJson()));
    Assert.areEqual("1200/null,1200/340", published.slice(0, 2).map(t => `${t.provenance?.usage?.inputTokens}/${t.provenance?.usage?.outputTokens}`).join(","));
    Assert.areEqual(`fake/${(await host.providerOfAsync()).id}/FiveHour:42/2026-10-22T04:00:00.000Z`,
      host.planUsage.list().map(t => `${t.kind}/${t.providerId ?? "-"}/${t.windows.map(w => `${w.name}:${w.usedPercent}`).join()}/${t.readAt}`).join(";"));
  }

  @TestMethod
  public async keepsNoPlanUseWithoutAPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { active, listener, executed } = await ReplyRunTests.hold(host);

    await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.Weekly, 1, null)], "2026-10-22T04:00:00.000Z");
    active.cancel();
    await executed;

    Assert.areEqual(0, host.planUsage.list().length);
  }

  @TestMethod
  public async takesACheckpointOnlyWithTheModuleAndAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    const checkpoints = new ReplyCheckpoints(host.checkpoints);
    const work = new WorkFolder(project.id, project.rootPath);
    const runs = [[null, work], [checkpoints, null], [checkpoints, work]] as const;
    const ids: string[] = [];

    for (const [index, [module, folder]] of runs.entries()) {
      const reply = new Message(`reply-${index}`, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Pending,
        [], ReplyRunTests.provenance, "t", null, null, [], "alice", "Alice");
      await host.messages.insertAsync(reply);
      ids.push(reply.id);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path,
        null, null, null, null, null, module, folder);
      await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    }

    Assert.areEqual(1, host.checkpoints.captures.length);
    Assert.areEqual("null,null,set", (await Promise.all(ids.map(t => host.messages.findCheckpointAsync(t)))).map(t => Object.isNull(t) ? "null" : "set").join(","));
    Assert.areEqual(1, host.checkpoints.compares.length);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(ids, 2)))?.status);
  }

  @TestMethod
  public async startsItsTurnWithoutACheckpointAndSaysSoWhenTheCaptureOutlivesItsDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    host.checkpoints.holds = "capture";
    host.checkpoints.isAbortIgnored = true;
    const late = await ReplyRunTests.checkpointRunAsync(host, chat.id, "late", 0, new ReplyCheckpoints(host.checkpoints, host.timer),
      new WorkFolder(project.id, project.rootPath));
    const running = late.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.until("the capture", () => host.checkpoints.captures.length === 1);

    host.timer.advance(Resources.checkpointDeadline);
    await running;

    const stored = await host.messages.findAsync("late");
    Assert.isNotNull(stored);
    Assert.areEqual(`${MessageStatus.Completed} 1`, `${stored.status} ${host.adapter.requests.length}`);
    Assert.isTrue(stored.details.some(t => t.text === Resources.formatCheckpointNotTakenNote(Resources.checkpointFailedReason)));
    Assert.areEqual([`${EventName.ReplyCheckpointStarted}:late`, `${EventName.ReplyCheckpointEnded}:late`].join(","), ReplyRunTests.checkpointEvents(host).join(","));
  }

  @TestMethod
  @TestData("ends", null)
  @TestData("ends", "The capture failed.")
  @TestData("is stopped", null)
  @TestData("is stopped", "The capture failed.")
  public async leavesAReplyAsItWasWhenItsCheckpointStillRunsOnceTheReplyEndsOrIsStopped(way: "ends" | "is stopped", failure: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    host.checkpoints.holds = "capture";
    host.checkpoints.isAbortIgnored = true;
    const { run, active } = await ReplyRunTests.checkpointRunAsync(host, chat.id, "left", 0, new ReplyCheckpoints(host.checkpoints, host.timer),
      new WorkFolder(project.id, project.rootPath));
    const running = run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.until("the capture", () => host.checkpoints.captures.length === 1);
    if (way === "ends")
      host.timer.advance(Resources.checkpointDeadline);
    else
      active.cancel();
    await running;
    const before = await ReplyRunTests.messageAsync(host, "left");
    const told = ReplyRunTests.checkpointEvents(host).length;

    host.checkpoints.settleHeldCaptures(Object.isNull(failure) ? null : new Error(failure));
    await new Promise<void>(resolve => setImmediate(resolve));

    Assert.areEqual(way === "ends" ? MessageStatus.Completed : MessageStatus.Cancelled, before.status);
    Assert.areEqual(way === "ends" ? 1 : 0, host.adapter.requests.length);
    Assert.areEqual(JSON.stringify(before.toJson()), JSON.stringify((await ReplyRunTests.messageAsync(host, "left")).toJson()));
    Assert.isNull(await host.messages.findCheckpointAsync("left"));
    Assert.areEqual(0, host.checkpoints.compares.length);
    Assert.areEqual(told, ReplyRunTests.checkpointEvents(host).length);
  }

  @TestMethod
  public async endsAndMarksPartialTheEvidenceOfAReplyWhoseCompareOutlivesItsDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    host.checkpoints.holds = "compare";
    host.checkpoints.isAbortIgnored = true;
    const late = await ReplyRunTests.checkpointRunAsync(host, chat.id, "late", 0, new ReplyCheckpoints(host.checkpoints, host.timer),
      new WorkFolder(project.id, project.rootPath));
    const running = late.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.until("the compare", () => host.checkpoints.compares.length === 1);

    host.timer.advance(Resources.checkpointDeadline);
    await running;

    const stored = await host.messages.findAsync("late");
    Assert.isNotNull(stored);
    Assert.areEqual(`${MessageStatus.Completed} 1`, `${stored.status} ${host.checkpoints.compares.length}`);
    Assert.isTrue(stored.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async abortsTheCompareOfAReplyStoppedAfterItsTurnReturnedWhileItsLastToolCallsAreStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    const reply = new Message("stopped-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    const messages = new HeldMessages(host.context, message => JSON.stringify(message.details).includes(ReplyRunTests.cart.url));
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, messages, host.approvals, host.events, host.directory.path,
      null, null, null, null, null, new ReplyCheckpoints(host.checkpoints), new WorkFolder(project.id, project.rootPath));
    host.adapter.steps = [new TurnDetail(DetailKind.Note, "Console", { servedTool: "browser_console", servedInput: {} }, "k1"),
      (): void => run.noteToolCall(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.cart }))];
    const afterTurn = active.afterTurn.bind(active);
    let turnEnded = false;
    active.afterTurn = (): AbortSignal => {
      turnEnded = true;
      ChangeSignal.notify();
      return afterTurn();
    };
    const executed = run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await messages.reached.promise;
    await host.until("the turn's end", () => turnEnded);

    active.cancel();
    messages.released.resolve();
    await executed;

    const stored = await host.messages.findAsync(reply.id);
    Assert.isTrue(host.checkpoints.signals.at(-1)?.aborted ?? false);
    Assert.areEqual(MessageStatus.Cancelled, stored?.status);
    Assert.isTrue(stored?.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence) ?? false);
  }

  @TestMethod
  public async announcesItsCheckpointAndItsEndOnlyWhenItTakesOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    const work = new WorkFolder(project.id, project.rootPath);
    const without = await ReplyRunTests.checkpointRunAsync(host, chat.id, "without", 0, null, work);
    await without.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    const before = ReplyRunTests.checkpointEvents(host);

    const taking = await ReplyRunTests.checkpointRunAsync(host, chat.id, "taking", 1, new ReplyCheckpoints(host.checkpoints), work);
    await taking.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    Assert.areEqual("", before.join(","));
    Assert.areEqual([`${EventName.ReplyCheckpointStarted}:taking`, `${EventName.ReplyCheckpointEnded}:taking`].join(","), ReplyRunTests.checkpointEvents(host).join(","));
    Assert.areEqual([2, 1].join(","), [host.adapter.requests.length, host.checkpoints.captures.length].join(","));
  }

  @TestMethod
  public async announcesItsCheckpointsEndWhenTheCheckpointFailsOrIsNotTaken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    const work = new WorkFolder(project.id, project.rootPath);
    host.checkpoints.captureError = new Error("The store is locked.");
    const failing = await ReplyRunTests.checkpointRunAsync(host, chat.id, "failing", 0, new ReplyCheckpoints(host.checkpoints), work);
    await failing.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    host.checkpoints.captureError = null;
    host.checkpoints.captureOutcome = CaptureOutcome.LowDiskSpace;
    const untaken = await ReplyRunTests.checkpointRunAsync(host, chat.id, "untaken", 1, new ReplyCheckpoints(host.checkpoints), work);
    await untaken.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    Assert.areEqual([`${EventName.ReplyCheckpointStarted}:failing`, `${EventName.ReplyCheckpointEnded}:failing`, `${EventName.ReplyCheckpointStarted}:untaken`,
      `${EventName.ReplyCheckpointEnded}:untaken`].join(","), ReplyRunTests.checkpointEvents(host).join(","));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Completed].join(","),
      (await Promise.all(["failing", "untaken"].map(t => host.messages.findAsync(t)))).map(t => t?.status).join(","));
  }

  @TestMethod
  public async announcesItsCheckpointsEndWhenItIsStoppedDuringTheCheckpoint(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.createChatAsync(project);
    host.checkpoints.holds = "capture";
    const stopped = await ReplyRunTests.checkpointRunAsync(host, chat.id, "stopped", 0, new ReplyCheckpoints(host.checkpoints),
      new WorkFolder(project.id, project.rootPath));
    const executed = stopped.run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.until("the checkpoint", () => host.checkpoints.captures.length === 1);
    const during = ReplyRunTests.checkpointEvents(host);

    stopped.active.cancel();
    await executed;

    Assert.areEqual(`${EventName.ReplyCheckpointStarted}:stopped`, during.join(","));
    Assert.areEqual([`${EventName.ReplyCheckpointStarted}:stopped`, `${EventName.ReplyCheckpointEnded}:stopped`].join(","), ReplyRunTests.checkpointEvents(host).join(","));
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async withdrawsTheApprovalItsProviderAbortsAndKeepsTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const controller = new AbortController();
    const withdrawn = listener.onApprovalRequested(ReplyRunTests.ask("first"), controller.signal);
    const kept = listener.onApprovalRequested(ReplyRunTests.ask("second"));
    const first = await ReplyRunTests.pendingAsync(host, reply.id, "first");
    const second = await ReplyRunTests.pendingAsync(host, reply.id, "second");

    controller.abort();

    const failure = await Assert.throwsAsync(() => withdrawn, ServiceException);
    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.areEqual(first.id, failure.info.arguments[0]);
    const saved = await host.approvals.findAsync(first.id);
    Assert.areEqual(ApprovalStatus.Cancelled, saved?.status);
    Assert.areEqual(ApprovalRefusal.Withdrawn, saved?.refusal);
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(second.id))?.status);
    Assert.areEqual([first.id].join(","), ReplyRunTests.updatedApprovals(host).join(","));
    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(reply.id))?.status);
    Assert.isTrue(active.decide(new ApprovalDecideParams(second.id, "yes")));
    Assert.areEqual("yes", await kept);
    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(reply.id))?.status);
    active.cancel();
    await executed;
  }

  @TestMethod
  public async runsOnOnceItsOnlyApprovalIsWithdrawn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const controller = new AbortController();
    const created = host.listener.next(EventName.ApprovalCreated);
    const withdrawn = listener.onApprovalRequested(ReplyRunTests.ask("only"), controller.signal);
    await created;
    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(reply.id))?.status);

    controller.abort();

    await Assert.throwsAsync(() => withdrawn, ServiceException);
    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(reply.id))?.status);
    Assert.isFalse(active.isAwaitingDecision);
    active.cancel();
    await executed;
  }

  @TestMethod
  public async keepsAReplyCompletedWhenItsApprovalIsDecidedRightAfterTheCompletionWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let asked: Promise<string> = Promise.resolve("not asked");
    const reply = await ReplyRunTests.completeAsync(host, async ({ active, replyId }) => {
      Assert.isTrue(active.decide(new ApprovalDecideParams((await host.approvals.listPendingAsync(replyId))[0]?.id ?? "", "yes")));
      Assert.areEqual("yes", await asked);
    }, async listener => {
      ({ asked } = await ReplyRunTests.askAsync(host, listener));
    });

    Assert.areEqual(MessageStatus.Completed, reply.stored?.status);
    Assert.isFalse(Object.isNullOrUndefined(reply.stored?.endedAt));
    Assert.areEqual(MessageStatus.Completed, reply.statuses.at(-1));
  }

  @TestMethod
  public async keepsAReplyCompletedWhenItsApprovalIsWithdrawnRightAfterTheCompletionWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const controller = new AbortController();
    let asked: Promise<string> = Promise.resolve("not asked");
    const reply = await ReplyRunTests.completeAsync(host, async () => {
      controller.abort();
      await Assert.throwsAsync(() => asked, ServiceException);
    }, async listener => {
      ({ asked } = await ReplyRunTests.askAsync(host, listener, controller.signal));
    });

    Assert.areEqual(MessageStatus.Completed, reply.stored?.status);
    Assert.isFalse(Object.isNullOrUndefined(reply.stored?.endedAt));
    Assert.areEqual(MessageStatus.Completed, reply.statuses.at(-1));
  }

  @TestMethod
  public async keepsAReplyCompletedWhenItsTurnAsksRightAfterTheCompletionWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let asked: Promise<string> = Promise.resolve("not asked");
    const reply = await ReplyRunTests.completeAsync(host, async ({ listener }) => {
      ({ asked } = await ReplyRunTests.askAsync(host, listener));
    });

    await Assert.throwsAsync(() => asked, ServiceException);
    Assert.areEqual(MessageStatus.Completed, reply.stored?.status);
    Assert.isFalse(Object.isNullOrUndefined(reply.stored?.endedAt));
    Assert.areEqual(MessageStatus.Completed, reply.statuses.at(-1));
  }

  @TestMethod
  public async asksNothingWhenTheRequestWasWithdrawnBeforeItArrived(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const controller = new AbortController();
    controller.abort(new RangeError("withdrawn"));

    await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("late"), controller.signal), RangeError);

    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    Assert.areEqual(0, host.listener.count(EventName.ApprovalCreated));
    active.cancel();
    await executed;
  }

  @TestMethod
  public async keepsADecisionMadeJustBeforeItsRequestIsWithdrawn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const controller = new AbortController();
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("decided"), controller.signal);
    const approval = Listed.at(await host.approvals.listPendingAsync(reply.id), 0);

    Assert.isTrue(active.decide(new ApprovalDecideParams(approval.id, "yes")));
    controller.abort();

    Assert.areEqual("yes", await asked);
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(approval.id))?.status);
    Assert.areEqual(0, ReplyRunTests.updatedApprovals(host).length);
    active.cancel();
    await executed;
  }

  @TestMethod
  public async asksTheQuestionsAsAQuestionApprovalAndGivesTheTurnTheAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const asked = listener.onQuestionsAsked(ReplyRunTests.questions());
    const approval = Listed.at(await host.approvals.listPendingAsync(reply.id), 0);
    const answers = [new QuestionAnswer("platform", ["Desktop app"], null), new QuestionAnswer("token", [], "s3cret")];

    Assert.areEqual(ApprovalKind.Question, approval.kind);
    Assert.areEqual("AskUserQuestion", approval.nativeKind);
    Assert.areEqual("Which platform?", approval.summary);
    Assert.areEqual(JSON.stringify(Resources.questionOptions.map(t => t.toJson())), JSON.stringify(approval.options.map(t => t.toJson())));
    Assert.areEqual("platform,token", approval.questions.map(t => t.id).join(","));
    Assert.isNull(approval.payload);
    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(reply.id))?.status);
    Assert.areEqual(1, host.listener.count(EventName.ApprovalCreated));
    Assert.isTrue(active.decide(new ApprovalDecideParams(approval.id, Resources.answerOptionId, answers)));
    Assert.areEqual(JSON.stringify(answers.map(t => t.toJson())), JSON.stringify((await asked)?.map(t => t.toJson())));
    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(reply.id))?.status);
    active.cancel();
    await executed;
  }

  @TestMethod
  public async namesTheSubAgentThatAsksInTheQuestionApprovalsPayload(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const created = host.listener.next(EventName.ApprovalCreated);
    const asked = listener.onQuestionsAsked(ReplyRunTests.questions("Explore the parser"));
    void asked.catch(() => undefined);
    await created;
    const approval = Listed.at(await host.approvals.listPendingAsync(reply.id), 0);
    const createdEvent = host.listener.events.find(t => t.name === EventName.ApprovalCreated);
    Assert.isDefined(createdEvent);

    Assert.areEqual(JSON.stringify({ subAgent: "Explore the parser" }), JSON.stringify(approval.payload));
    Assert.areEqual(JSON.stringify({ subAgent: "Explore the parser" }), JSON.stringify(Approval.fromJson(createdEvent.payload).payload));
    active.cancel();
    await executed;
  }

  @TestMethod
  public async givesTheTurnNoAnswersWhenTheQuestionsAreSkipped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const asked = listener.onQuestionsAsked(ReplyRunTests.questions());

    Assert.isTrue(active.decide(new ApprovalDecideParams(Listed.at(await host.approvals.listPendingAsync(reply.id), 0).id, Resources.skipOptionId)));
    Assert.isNull(await asked);
    active.cancel();
    await executed;
  }

  @TestMethod
  public async postsQuestionsWithoutHoldingTheTurnOnlyWhileItsRunIsOpenAndCancelsThemWhenTheReplyStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const postAsync = (id: string, questions: readonly ApprovalQuestion[]): Promise<void> => listener.onQuestionsPostedAsync(new QuestionAsk(id, "request_user_input_async", questions));

    await postAsync("msg-1", ReplyRunTests.questions().questions);
    const posted = await host.approvals.listPendingAsync(reply.id);
    active.cancel();
    await executed;
    await postAsync("msg-2", ReplyRunTests.questions().questions);

    Assert.areEqual("msg-1", posted.map(t => ReplyRun.replyToOf(t)).join(","));
    Assert.areEqual("Which platform?", posted.map(t => t.summary).join(","));
    Assert.areEqual(1, host.listener.count(EventName.ApprovalCreated));
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.listAsync(new ChatIdParams(reply.chatId))).map(t => t.status).join(","));
    Assert.isNull(ReplyRun.replyToOf(new Approval("apr-1", reply.id, ApprovalKind.Tool, "Bash", "Run", { replyTo: "msg-1" }, Resources.questionOptions, ApprovalStatus.Pending, null, "t", null)));
    Assert.isNull(ReplyRun.replyToOf(new Approval("apr-2", reply.id, ApprovalKind.Question, "AskUserQuestion", "Ask", null, Resources.questionOptions,
      ApprovalStatus.Pending, null, "t", null, ReplyRunTests.questions().questions)));
  }

  @TestMethod
  public async withdrawsTheQuestionsItsProviderAbortsAndAsksNoneAlreadyWithdrawn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const controller = new AbortController();
    const withdrawn = listener.onQuestionsAsked(ReplyRunTests.questions(), controller.signal);
    const approval = Listed.at(await host.approvals.listPendingAsync(reply.id), 0);

    controller.abort();

    Assert.areEqual(approval.id, (await Assert.throwsAsync(() => withdrawn, ServiceException)).info.arguments[0]);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(approval.id))?.status);
    Assert.areEqual("platform,token", (await host.approvals.findAsync(approval.id))?.questions.map(t => t.id).join(","));
    await Assert.throwsAsync(() => listener.onQuestionsAsked(ReplyRunTests.questions(), controller.signal), Error);
    Assert.areEqual(1, host.listener.count(EventName.ApprovalCreated));
    active.cancel();
    await executed;
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("acp")
  @TestData("pi")
  public async listsNoChangesForAReplyThatOnlyReadWhileAFileChangedOnDisk(shape: ProviderShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "read.txt": "one\n", "pulled.txt": "before\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.steps = [...ReplyRunTests.tool(shape, "read").steps, () => ReplyRunTests.changeOutside(folder, { "pulled.txt": "after\n" })];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.isUndefined(ReplyRunTests.ownChanges(reply));
    Assert.areEqual(join(folder, "pulled.txt"), ReplyRunTests.outsideFiles(reply).join());
    Assert.isTrue(reply.details.some(t => t.text === Resources.formatOutsideChanges(["pulled.txt"])));
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("acp")
  @TestData("pi")
  public async listsTheFileAReplysToolEditedButNotOneThatChangedOutsideMeanwhile(shape: ProviderShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "own.txt": "one\n", "other.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.tool(shape, "edit");
    host.adapter.steps = [open, () => writeFileSync(join(folder, "own.txt"), "two\n"), close,
      () => ReplyRunTests.changeOutside(folder, { "other.txt": "two\n" })];

    const reply = await ReplyRunTests.send(host, chat.id);
    const own = ReplyRunTests.ownChanges(reply);

    Assert.areEqual(Resources.formatWorkingTreeChanges("own.txt"), own?.text);
    Assert.areEqual(join(folder, "own.txt"), ReplyRunTests.pathsOf(own, Resources.filesField).join());
    Assert.areEqual(join(folder, "other.txt"), ReplyRunTests.outsideFiles(reply).join());
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("acp")
  @TestData("pi")
  public async listsNoChangesWhenTheBranchMovesOutsideDuringAReply(shape: ProviderShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "kept.txt": "one\n", "gone.txt": "one\n" });
    ReplyRunTests.git(folder, "init", "-q");
    ReplyRunTests.git(folder, "add", "-A");
    ReplyRunTests.git(folder, "commit", "-q", "-m", "one");
    ReplyRunTests.git(folder, "checkout", "-q", "-b", "next");
    writeFileSync(join(folder, "kept.txt"), "two\n");
    writeFileSync(join(folder, "added.txt"), "new\n");
    ReplyRunTests.git(folder, "rm", "-q", "gone.txt");
    ReplyRunTests.git(folder, "add", "-A");
    ReplyRunTests.git(folder, "commit", "-q", "-m", "two");
    ReplyRunTests.git(folder, "checkout", "-q", "-");
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const readings: Record<string, JsonValue> = {};
    host.adapter.steps = [() => {
      readings["beforeTool"] = Date.now();
    }, ...ReplyRunTests.tool(shape, "status").steps, () => {
      readings["afterTool"] = Date.now();
      ReplyRunTests.git(folder, "checkout", "-q", "next");
      readings["folderBeforeLater"] = ReplyRunTests.stampOf(folder);
      readings["goneBeforeLater"] = ReplyRunTests.outcomeOf(join(folder, "gone.txt"));
      ReplyRunTests.later([folder, join(folder, "kept.txt"), join(folder, "added.txt")]);
      readings["folderAfterLater"] = ReplyRunTests.stampOf(folder);
      readings["goneAfterLater"] = ReplyRunTests.outcomeOf(join(folder, "gone.txt"));
    }];

    const reply = await ReplyRunTests.send(host, chat.id);
    const own = ReplyRunTests.ownChanges(reply);

    Assert.isUndefined(own, ReplyRunTests.readingsOf(readings, folder, [...ReplyRunTests.pathsOf(own, Resources.filesField),
      ...ReplyRunTests.outsideFiles(reply)]));
    Assert.areEqual(["added.txt", "gone.txt", "kept.txt"].map(t => join(folder, t)).join(), [...ReplyRunTests.outsideFiles(reply)].sort().join());
  }

  @TestMethod
  @TestData("acp-move")
  @TestData("acp-delete")
  @TestData("codex-mcp")
  @TestData("claude-mcp")
  @TestData("pi-mcp")
  public async listsTheFilesAToolStepReportedAsANoteChanged(shape: NoteToolShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "kept.txt": "one\n", "deleted.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.noteTool(shape);
    host.adapter.steps = [open, () => {
      writeFileSync(join(folder, "written.txt"), "new\n");
      rmSync(join(folder, "deleted.txt"));
    }, close];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(["deleted.txt", "written.txt"].map(t => join(folder, t)).join(),
      [...ReplyRunTests.pathsOf(ReplyRunTests.ownChanges(reply), Resources.filesField)].sort().join());
    Assert.areEqual(0, ReplyRunTests.outsideFiles(reply).length);
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("acp")
  @TestData("pi")
  public async listsBothNamesOfAFileAReplysToolMovedAndReportedThoughItKeepsItsOldModifiedTime(shape: ProviderShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "old.txt": "one\n" });
    const old = new Date(Date.now() - 24 * 60 * 60 * 1_000);
    utimesSync(join(folder, "old.txt"), old, old);
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.tool(shape, "mv", { writes: ["old.txt", "new.txt"], unnamedWrites: [] });
    host.adapter.steps = [open, () => renameSync(join(folder, "old.txt"), join(folder, "new.txt")), close];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(["new.txt", "old.txt"].map(t => join(folder, t)).join(),
      [...ReplyRunTests.pathsOf(ReplyRunTests.ownChanges(reply), Resources.filesField)].sort().join());
    Assert.areEqual(0, ReplyRunTests.outsideFiles(reply).length);
  }

  @TestMethod
  public async listsAndMarksEachFileWhoseNamesDifferOnlyInCaseWhereTheFolderKeepsThemApart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "Notes.md": "kept\n" });
    const isOneName = existsSync(join(folder, "notes.md"));
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const outputs = ["cart.ts", "Build.log"];
    const { open, close } = ReplyRunTests.tool("claude", "build", { writes: outputs, unnamedWrites: [], outputWrites: outputs });
    host.adapter.steps = [
      new TurnDetail(DetailKind.FileChange, "Edit", { files: [join(folder, "Cart.ts")], status: "completed" }, "edit"), open,
      () => ReplyRunTests.folder(folder, { "Cart.ts": "one\n", "cart.ts": "two\n", "Build.log": "one\n", "build.log": "two\n" }), close
    ];

    const payload = ReplyRunTests.ownChanges(await ReplyRunTests.send(host, chat.id))?.payload;
    const listed = ReplyRunTests.isJsonObject(payload) ? payload["changes"] : null;
    const changes = Array.isArray(listed) ? listed.filter(t => ReplyRunTests.isJsonObject(t)) : [];

    Assert.areEqual((isOneName ? ["Build.log:true"] : ["Build.log:true", "build.log:false", "cart.ts:true"]).join(),
      changes.map(t => `${relative(folder, String(t["path"]))}:${t[ProtocolResources.commandOutputField] === true}`).toSorted().join());
  }

  @TestMethod
  public async showsOnlyTheImageAReplysCommandWroteInAFolderOfOlderImagesWhenItsTurnHasNoCheckpointAndSaysItCantTellTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("chat");
    const folder = ReplyRunTests.folder(project.rootPath, { "shots/old.png": "earlier reply" });
    const old = new Date(Date.now() - 3 * 60 * 60 * 1_000);
    utimesSync(join(folder, "shots", "old.png"), old, old);
    const chat = await host.createChatAsync(project);
    host.checkpoints.captureError = new Error("The folder couldn't be read.");
    const listing = ["old.png", "new.png", "gone.png"].map(t => join(folder, "shots", t)).join("\n");
    host.adapter.steps = [
      new TurnDetail(DetailKind.Command, "Write", { tool: "Write", input: { file_path: join(folder, "shots", "drawn.png"), content: "x" }, toolUseId: "use-write" },
        "claude-write"),
      () => writeFileSync(join(folder, "shots", "drawn.png"), "x"),
      new TurnDetail(DetailKind.Command, "Bash", { tool: "Bash", input: { command: "cp ~/shot.png shots/new.png && ls shots" }, toolUseId: "use-cp",
        writes: ["shots/new.png"], unnamedWrites: [] }, "claude-cp"),
      () => writeFileSync(join(folder, "shots", "new.png"), "this reply"),
      new TurnDetail(DetailKind.Note, listing, { toolUseId: "use-cp", isError: false }, "claude-cp-result")
    ];

    const reply = await ReplyRunTests.send(host, chat.id);
    const reader = new WrittenImageReader();

    Assert.areEqual(`${["drawn.png", "new.png"].map(t => join(folder, "shots", t)).join(",")}|${["old.png", "gone.png"].map(t => join(folder, "shots", t)).join(",")}`,
      `${reader.pathsOf(reply, folder).join(",")}|${reader.unconfirmedPathsOf(reply, folder).join(",")}`);
    Assert.isTrue(reply.details.some(t => t.text === Resources.formatCheckpointNotTakenNote(Resources.checkpointFailedReason)));
  }

  @TestMethod
  @TestData(".DS_Store", true)
  @TestData(".DS_Store", false)
  @TestData("Thumbs.db", true)
  @TestData("Thumbs.db", false)
  @TestData("desktop.ini", true)
  @TestData("desktop.ini", false)
  @TestData("Desktop.ini", false)
  public async saysNothingOfAFileManagersFileThatChangedWhileNoToolRan(name: string, isRepository: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "sub/kept.txt": "one\n" });
    if (isRepository)
      ReplyRunTests.git(folder, "init", "-q");
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.tool("codex", "look");
    host.adapter.steps = [open, close, () => ReplyRunTests.changeOutside(folder, { [name]: "new", [join("sub", name)]: "new" })];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.isUndefined(ReplyRunTests.ownChanges(reply));
    Assert.areEqual(0, ReplyRunTests.outsideFiles(reply).length);
    Assert.isFalse(reply.details.some(t => ReplyRunTests.isJsonObject(t.payload) && t.payload["source"] === Resources.workingTreeSource));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async leavesTheFileManagersFilesOutOfTheNoteAndItsCountAndKeepsThoseThatChangedDuringATool(isRepository: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "own.txt": "one\n", ".DS_Store": "old", "sub/desktop.ini": "old" });
    if (isRepository)
      ReplyRunTests.git(folder, "init", "-q");
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.tool("codex", "edit");
    host.adapter.steps = [open, () => {
      writeFileSync(join(folder, "own.txt"), "two\n");
      writeFileSync(join(folder, "desktop.ini"), "new");
      rmSync(join(folder, "sub", "desktop.ini"));
    }, close, () => ReplyRunTests.changeOutside(folder, { ".DS_Store": "new", "Thumbs.db": "new",
      ...Object.fromEntries(["1.txt", "2.txt", "3.txt", "4.txt", "5.txt", "6.txt"].map(t => [t, "new\n"])) })];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual([join(folder, "desktop.ini"), join(folder, "own.txt"), join(folder, "sub", "desktop.ini")].join(),
      ReplyRunTests.pathsOf(ReplyRunTests.ownChanges(reply), Resources.filesField).toSorted().join());
    Assert.areEqual(6, ReplyRunTests.outsideFiles(reply).length);
    Assert.isTrue(reply.details.some(t => t.text === "Changed while this reply ran, but not by its tools: 1.txt, 2.txt, 3.txt, 4.txt, 5.txt and 1 more"));
  }

  @TestMethod
  public async namesTheFirstFiveOutsideChangesAndCountsTheRest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "keep.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const names = ["1.txt", "2.txt", "3.txt", "4.txt", "5.txt", "6.txt", "7.txt"];
    host.adapter.steps = [() => ReplyRunTests.changeOutside(folder, Object.fromEntries(names.map(t => [t, "new\n"])))];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(names.length, ReplyRunTests.outsideFiles(reply).length);
    Assert.isTrue(reply.details.some(t => t.text === "Changed while this reply ran, but not by its tools: 1.txt, 2.txt, 3.txt, 4.txt, 5.txt and 2 more"));
  }

  @TestMethod
  public async listsTheFilesAReplysBackgroundTaskWroteWhileItRan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "built.txt": "one\n", "other.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.steps = [
      () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("watch", "npm run watch", () => Promise.resolve(), null, false)),
      () => writeFileSync(join(folder, "built.txt"), "two\n"),
      () => host.adapter.lastListener?.onTaskEndedAsync(new TaskEnd("watch", BackgroundTaskStatus.Completed, 0)),
      () => ReplyRunTests.changeOutside(folder, { "other.txt": "two\n" })
    ];

    const reply = await ReplyRunTests.send(host, chat.id);

    Assert.areEqual(join(folder, "built.txt"), ReplyRunTests.pathsOf(ReplyRunTests.ownChanges(reply), Resources.filesField).join());
    Assert.areEqual(join(folder, "other.txt"), ReplyRunTests.outsideFiles(reply).join());
  }

  @TestMethod
  public async rewindsOnlyTheFileAReplysToolEditedLeavingFilesChangedOutsideItWhileItRanAndAfter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ReplyRunTests.folder(join(host.directory.path, "repo"), { "own.txt": "one\n", "pulled.txt": "before\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const { open, close } = ReplyRunTests.tool("codex", "edit");
    host.adapter.steps = [open, () => writeFileSync(join(folder, "own.txt"), "two\n"), close,
      () => ReplyRunTests.changeOutside(folder, { "pulled.txt": "after\n" })];
    const reply = await ReplyRunTests.send(host, chat.id);
    writeFileSync(join(folder, "later.txt"), "later\n");

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, String(reply.inReplyTo), true));

    Assert.areEqual(join(folder, "pulled.txt"), ReplyRunTests.outsideFiles(reply).join());
    Assert.areEqual(1, result.restoredFiles);
    Assert.areEqual("one\n", readFileSync(join(folder, "own.txt"), "utf8"));
    Assert.areEqual("after\n", readFileSync(join(folder, "pulled.txt"), "utf8"));
    Assert.isTrue(existsSync(join(folder, "later.txt")));
  }

  private static async gatedAsync(host: CoreHost, name: string, looks: readonly boolean[]): Promise<GatedStart> {
    const project = await host.openProjectAsync(name);
    const chat = await host.createChatAsync(project);
    const reply = new Message(`${name}-reply`, chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const gate = new ScriptedLaunchGate(false, looks);
    run.guardLaunch(gate);
    const before = host.adapter.requests.length;

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, name, ReplyRunTests.requested, null));

    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    return new GatedStart(host.adapter.requests.length - before, gate.looksLeft, stored.status,
      stored.details.some(t => t.text === Resources.planFirstBeforeLaunch), run.isRefused);
  }

  private static questions(subAgent: string | null = null): QuestionAsk {
    return new QuestionAsk("req-q", "AskUserQuestion", [
      new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Desktop app", "The window"), new QuestionOption("Web", "A browser")],
        false, false, false),
      new ApprovalQuestion("token", "Token", "Which token?", [], false, true, true)
    ], subAgent);
  }

  private static async completeAsync(host: CoreHost, after: (turn: { listener: ITurnListener; active: ActiveRun; replyId: string }) => Promise<void>,
    during: (listener: ITurnListener) => Promise<void> = (): Promise<void> => Promise.resolve()): Promise<{ stored: Message | null; statuses: readonly MessageStatus[] }> {
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("raced-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    let listener: ITurnListener | null = null;
    const messages = new AfterStatusMessages(host.context, MessageStatus.Completed, async () => {
      if (!Object.isNull(listener))
        await after({ listener, active, replyId: reply.id });
    });
    host.adapter.holdTurn = async (): Promise<void> => {
      listener = host.adapter.lastListener;
      if (!Object.isNull(listener))
        await during(listener);
    };
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, messages, host.approvals, host.events, host.directory.path);

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    return { stored: await host.messages.findAsync(reply.id), statuses: messages.statuses };
  }

  private static async askAsync(host: CoreHost, listener: ITurnListener, signal?: AbortSignal): Promise<{ asked: Promise<string> }> {
    const created = host.listener.next(EventName.ApprovalCreated);
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("late"), signal);
    void asked.catch(() => undefined);
    await created;
    return { asked };
  }

  private static async hold(host: CoreHost): Promise<HeldRun> {
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("held-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    host.adapter.holdUntilAbort = true;
    const active = new ActiveRun(reply.id);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, host.messages, host.approvals, host.events, host.directory.path);
    const executed = run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await host.adapter.requested(1);

    return new HeldRun(reply, active, run, ReplyRunTests.listenerOf(host), executed);
  }

  @TestMethod
  public async wakesNothingForATurnWithNoWayToWakeItsReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { active, listener, executed } = await ReplyRunTests.hold(host);

    const woken = await listener.onWakeAsync(new TurnWake("task-1", "npm start"));
    active.cancel();
    await executed;

    Assert.isNull(woken);
  }

  @TestMethod
  public async refusesAnApprovalItCouldNotStoreWithThatFailureAndWaitsForNoDecision(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    const insert = host.approvals.insertAsync.bind(host.approvals);
    const refused = new Error("disk full");
    host.approvals.insertAsync = () => Promise.reject(refused);

    const failure = await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("unstored")), Error);
    const awaiting = active.isAwaitingDecision;
    host.approvals.insertAsync = insert;
    active.cancel();
    await executed;

    Assert.isTrue(failure === refused);
    Assert.isFalse(awaiting);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
  }

  @TestMethod
  public async logsAWaitingMessageItsSteerableTurnCouldNotSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("steered-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    const sending = Promise.withResolvers<void>();
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path, null,
      host.log, null, null, null, null, null, undefined, null, () => sending.promise);

    run.onSteerable(() => Promise.resolve(true));
    sending.reject(new Error("queue gone"));
    await sending.promise.catch(() => undefined);

    Assert.isTrue(run.isSteerable);
    Assert.isTrue(host.log.lines.includes(Resources.formatWaitingMessageNotSent(chat.id, "Error")));
  }

  @TestMethod
  public async movesACommandItsProviderOfferedOnceAndNotesWhoMovedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const moves: string[] = [];
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run build", { toolUseId: "tu2" }, "item-2"));
    run.onCommandMovable(new MovableCommand("tu1", () => {
      moves.push("tu1");
      return Promise.resolve(true);
    }));
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(true)));
    run.onCommandSettled("tu2");
    run.onCommandSettled("unknown");

    await run.moveCommandAsync(0, null);
    const again = await Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    const settled = await Assert.throwsAsync(() => run.moveCommandAsync(1, null), ServiceException);
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual("tu1", moves.join(","));
    Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${again.info.name} ${settled.info.name}`);
    Assert.areEqual(Resources.formatCommandNotMovable(reply.id, 0), again.message);
    Assert.areEqual(JSON.stringify([{ toolUseId: "tu1" }, { toolUseId: "tu2" }]), JSON.stringify(stored?.details.slice(0, 2).map(t => t.payload)));
    Assert.areEqual(JSON.stringify({ kind: DetailKind.Note, text: "You moved the command to the background.",
      payload: { source: "commandMoved", movedToolUseId: "tu1", byName: null } }),
      JSON.stringify({ kind: stored?.details[2]?.kind, text: stored?.details[2]?.text, payload: stored?.details[2]?.payload }));
  }

  @TestMethod
  @TestData({ toolCallId: "call-1", status: "completed" })
  @TestData({ toolCallId: "call-1", isError: false })
  public async changesACommandsStepOnceWhenItsResultComesBeforeItIsSettled(ended: JsonObject): Promise<void> {
    await using host = await CoreHost.createAsync();
    const run = await ReplyRunTests.startMovableAsync(host);
    const before = host.listener.count(EventName.DetailUpdated);

    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", ended, "item-1"));
    run.onCommandSettled("call-1");
    await run.endStoppedAsync();

    Assert.areEqual(1, host.listener.count(EventName.DetailUpdated) - before);
    Assert.areEqual(JSON.stringify([ended]), JSON.stringify(ReplyRunTests.changesIn(host).slice(before)));
    Assert.areEqual(JSON.stringify(ended), JSON.stringify((await host.messages.findAsync("moving-reply"))?.details[0]?.payload));
  }

  @TestMethod
  public async takesTheMarkOffACommandAtOnceWhenItIsSettledWithoutAResult(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const run = await ReplyRunTests.startMovableAsync(host);
    const before = host.listener.count(EventName.DetailUpdated);

    run.onCommandSettled("call-1");
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Next", null, null));
    await run.endStoppedAsync();

    Assert.areEqual(JSON.stringify([{ toolCallId: "call-1", status: "in_progress" }]), JSON.stringify(ReplyRunTests.changesIn(host).slice(before)));
  }

  @TestMethod
  public async movesAnAgentClientProtocolStepsCommandByItsToolCallIdAndMarksItOnlyWhileItIsOffered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    run.onCommandMovable(new MovableCommand("call-1", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolCallId: "call-1" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run build", { toolCallId: "call-2" }, "item-2"));
    run.onCommandMovable(new MovableCommand("call-2", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run lint", { toolCallId: 3 }, "item-3"));

    await run.moveCommandAsync(0, null);
    const unknown = await Assert.throwsAsync(() => run.moveCommandAsync(2, null), ServiceException);
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(Resources.formatCommandNotMovable(reply.id, 2), unknown.message);
    Assert.areEqual(JSON.stringify([{ toolCallId: "call-1" }, { toolCallId: "call-2", movable: true }, { toolCallId: 3 }]),
      JSON.stringify(stored?.details.slice(0, 3).map(t => t.payload)));
    Assert.areEqual(JSON.stringify({ source: "commandMoved", movedToolUseId: "call-1", byName: null }), JSON.stringify(stored?.details[3]?.payload));
  }

  @TestMethod
  public async movesACommandWhosePayloadNamesNoCallByItsItemAndKeepsTheMarkOffTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    run.onCommandMovable(new MovableCommand("item-1", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { command: "npm test" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run build", { command: "npm run build" }, "item-2"));
    run.onCommandMovable(new MovableCommand("item-2", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run lint", { command: "npm run lint" }, null));

    await run.moveCommandAsync(0, null);
    const unknown = await Assert.throwsAsync(() => run.moveCommandAsync(2, null), ServiceException);
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(Resources.formatCommandNotMovable(reply.id, 2), unknown.message);
    Assert.areEqual(JSON.stringify([{ command: "npm test" }, { command: "npm run build", movable: true }, { command: "npm run lint" }]),
      JSON.stringify(stored?.details.slice(0, 3).map(t => t.payload)));
    Assert.areEqual(JSON.stringify({ source: "commandMoved", movedToolUseId: "item-1", byName: null }), JSON.stringify(stored?.details[3]?.payload));
  }

  @TestMethod
  public async takesACommandsOfferBeforeItMovesSoASecondMoveAtTheSameTimeIsRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
    const held = Promise.withResolvers<boolean>();
    const moves: string[] = [];
    run.onCommandMovable(new MovableCommand("tu1", () => {
      moves.push("tu1");
      return held.promise;
    }));

    const first = run.moveCommandAsync(0, null);
    const second = Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    const third = Assert.throwsAsync(() => run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync), ServiceException);
    held.resolve(true);
    await first;
    const refusals = [await second, await third];
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual("tu1", moves.join(","));
    Assert.areEqual(`${Resources.formatCommandNotMovable(reply.id, 0)} ${Resources.formatNoMovableCommand(reply.id)}`, refusals.map(t => t.message).join(" "));
    Assert.areEqual(1, stored?.details.filter(t => t.kind === DetailKind.Note).length);
  }

  @TestMethod
  public async offersACommandAgainWhenItsMoveFailsAndRefusesOneThatHadAlreadyEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run lint", { toolUseId: "tu2" }, "item-2"));
    let tries = 0;
    run.onCommandMovable(new MovableCommand("tu1", () => ++tries === 1 ? Promise.reject(new Error("tasks are off")) : Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(false)));

    const failed = await Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    await run.moveCommandAsync(0, null);
    const ended = await Assert.throwsAsync(() => run.moveCommandAsync(1, null), ServiceException);
    const gone = await Assert.throwsAsync(() => run.moveCommandAsync(1, null), ServiceException);

    Assert.areEqual(`${ErrorCode.ProviderError} ${Resources.formatCommandMoveFailed("tasks are off")}`, `${failed.info.name} ${failed.message}`);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatCommandEnded(reply.id, 1)}`, `${ended.info.name} ${ended.message}`);
    Assert.areEqual(Resources.formatCommandNotMovable(reply.id, 1), gone.message);
  }

  @TestMethod
  public async movesEveryOfferedCommandForATeammateAndReportsWhatMovedWhatHadEndedAndWhatFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", null, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run lint", { toolUseId: 7 }, "item-2"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Tests passed", { toolUseId: "tu3" }, "item-3"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run build\n  --watch", { toolUseId: "tu6" }, "item-4"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, " ", { toolUseId: "tu7" }, "item-5"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e", { toolUseId: "tu9" }, "item-6"));
    const none = await Assert.throwsAsync(() => run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync), ServiceException);
    run.onCommandMovable(new MovableCommand("tu3", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu4", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu6", () => Promise.resolve(false)));
    run.onCommandMovable(new MovableCommand("tu7", () => Promise.reject(new Error("tasks are off"))));
    run.onCommandMovable(new MovableCommand("tu8", () => Promise.reject("gone")));
    run.onCommandMovable(new MovableCommand("tu9", () => Promise.resolve(true)));

    const refusals = [
      await Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException),
      await Assert.throwsAsync(() => run.moveCommandAsync(1, null), ServiceException),
      await Assert.throwsAsync(() => run.moveCommandAsync(2, null), ServiceException),
      await Assert.throwsAsync(() => run.moveCommandAsync(9, null), ServiceException)
    ];
    const first = await run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    run.onCommandSettled("tu7");
    const second = await run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    run.onCommandSettled("tu8");
    const nothing = await Assert.throwsAsync(() => run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync), ServiceException);
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatNoMovableCommand(reply.id)}`, `${none.info.name} ${none.message}`);
    Assert.isTrue(refusals.every(t => t.info.name === ErrorCode.Conflict));
    Assert.areEqual(Resources.formatCommandNotMovable(reply.id, 9), refusals[3]?.message);
    Assert.areEqual(JSON.stringify({ moved: ["tu3", "tu4", "npm run e2e"], ended: ["npm run build"], failed: ["tu7: tasks are off", "tu8: gone"],
      skipped: [], unrecorded: [], interrupted: false }), JSON.stringify(first.toJson()));
    Assert.areEqual(JSON.stringify({ moved: [], ended: [], failed: ["tu8: gone"], skipped: [], unrecorded: [], interrupted: false }),
      JSON.stringify(second.toJson()));
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatNoMovableCommand(reply.id)}`, `${nothing.info.name} ${nothing.message}`);
    Assert.areEqual(JSON.stringify(Array.from({ length: 3 }, () => "Lead moved the command to the background.")),
      JSON.stringify(stored?.details.slice(6).map(t => t.text)));
    Assert.isFalse(stored?.details.some(t => JSON.stringify(t.payload).includes("movable")) ?? true);
  }

  @TestMethod
  public async marksACommandStepMovableOnlyWhileItsProviderOffersTheMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("marked-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const messages = new FailingMessages(host.context, message => message.details.some(t => t.text === "npm run lint"
      && JSON.stringify(t.payload).includes("movable")), new RangeError("The disk is full."));
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), messages, host.approvals, host.events, host.directory.path, null,
      host.log);
    run.onCommandMovable(new MovableCommand("tu1", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu3", () => Promise.resolve(true)));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { servedTool: "Bash", servedInput: {}, toolUseId: "tu1" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run build", { toolUseId: "tu2" }, "item-2"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Build output", { toolUseId: "tu3" }, "item-3"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run lint", { toolUseId: "tu4" }, "item-4"));
    run.noteToolCall(new ToolCallRecord("Bash", {}, { exitCode: 0 }));
    run.onCommandSettled("tu2");
    run.onCommandMovable(new MovableCommand("tu4", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu5", () => Promise.resolve(true)));
    await run.endStoppedAsync();
    run.onCommandSettled("tu1");
    const stored = await host.messages.findAsync(reply.id);
    const marks = stored?.details.map(t => JSON.stringify(t.payload).includes("\"movable\":true"));

    Assert.areEqual(JSON.stringify([true, false, false, true]), JSON.stringify(marks));
    Assert.isTrue(JSON.stringify(stored?.details[0]?.payload).includes("\"exitCode\":0"));
    Assert.isTrue(host.log.lines.includes(Resources.formatMovableMarkNotKept(chat.id, "RangeError")));
  }

  @TestMethod
  public async takesNoMoveAfterItEndsAndNotesAMoveThatEndsAfterItOnTheStoredReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    const lost = new Message("lost-reply", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    const gone = new Message("gone-reply", chat.id, 2, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    await host.messages.insertAsync(lost);
    await host.messages.insertAsync(gone);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const lostRun = new ReplyRun(lost, ReplyRunTests.provenance, new ActiveRun(lost.id), host.messages, host.approvals, host.events, host.directory.path);
    const goneRun = new ReplyRun(gone, ReplyRunTests.provenance, new ActiveRun(gone.id), host.messages, host.approvals, host.events, host.directory.path);
    const held = Promise.withResolvers<boolean>();
    run.onCommandMovable(new MovableCommand("tu1", () => held.promise));
    lostRun.onCommandMovable(new MovableCommand("tu9", () => held.promise));
    goneRun.onCommandMovable(new MovableCommand("tu8", () => held.promise));

    const moving = run.moveCommandsAsync(null, ReplyRunTests.allowedAsync);
    const losing = lostRun.moveCommandsAsync(null, ReplyRunTests.allowedAsync);
    const going = goneRun.moveCommandsAsync(null, ReplyRunTests.allowedAsync);
    await run.endStoppedAsync();
    await lostRun.endStoppedAsync();
    await goneRun.endStoppedAsync();
    const append = host.messages.appendEndedAsync.bind(host.messages);
    host.messages.appendEndedAsync = async (message, detail) => {
      if (message.id === lost.id)
        return null;
      if (message.id === gone.id)
        await host.chats.removeFromAsync(chat.id, gone.sequence);
      return append(message, detail);
    };
    const seen = host.listener.events.length;
    const logged = (await host.context.database.changeFeed.readAfterAsync(0, Number.MAX_SAFE_INTEGER)).at(-1)?.sequence ?? 0;
    held.resolve(true);
    const results = [await moving, await losing, await going];
    const changes = await host.context.database.changeFeed.readAfterAsync(logged, Number.MAX_SAFE_INTEGER);
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(true)));
    const late = await Assert.throwsAsync(() => run.moveCommandsAsync(null, ReplyRunTests.allowedAsync), ServiceException);
    const refused = await Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(JSON.stringify([[["tu1"], []], [["tu9"], ["tu9"]], [["tu8"], ["tu8"]]]), JSON.stringify(results.map(t => [t.moved, t.unrecorded])));
    Assert.areEqual(JSON.stringify([reply.id]), JSON.stringify(host.listener.events.slice(seen).filter(t => t.name === EventName.DetailAppended)
      .map(t => DetailEventPayload.fromJson(t.payload).messageId)));
    Assert.areEqual(JSON.stringify([`Message ${gone.id}`, `Message ${reply.id}`]),
      JSON.stringify(changes.map(t => `${t.entity} ${t.entityId}`).toSorted()));
    Assert.isNull(await host.messages.findAsync(gone.id));
    Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${late.info.name} ${refused.info.name}`);
    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, Resources.formatCommandMoved(null)]),
      JSON.stringify([stored?.status, stored?.details.map(t => t.text).join()]));
    Assert.areEqual(0, (await host.messages.findAsync(lost.id))?.details.length);
  }

  @TestMethod
  public async keepsThePictureSizesSavedRightBeforeALateNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const held = Promise.withResolvers<boolean>();
    run.onCommandMovable(new MovableCommand("tu1", () => held.promise));
    const moving = run.moveCommandsAsync(null, ReplyRunTests.allowedAsync);
    await run.endStoppedAsync();
    const sizes = [new PictureSize("/work/sun.png", new ShownSize(120, 60))];
    const append = host.messages.appendEndedAsync.bind(host.messages);
    host.messages.appendEndedAsync = async (message, detail) => {
      Assert.isTrue(await host.messages.addPictureSizesAsync(message.id, sizes));
      return append(message, detail);
    };

    held.resolve(true);
    const moved = await moving;

    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual(JSON.stringify([["tu1"], []]), JSON.stringify([moved.moved, moved.unrecorded]));
    Assert.areEqual(Resources.formatCommandMoved(null), String(stored?.details.at(-1)?.text));
    Assert.areEqual(JSON.stringify(sizes), JSON.stringify(stored?.pictureSizes));
  }

  @TestMethod
  public async reportsACommandThatWentToTheBackgroundWithAnotherAsSkipped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run dev", null, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", null, "item-2"));
    run.onCommandMovable(new MovableCommand("item-1", async () => {
      await run.onTaskStartedAsync(new TaskStart("item-2", "npm test", () => Promise.resolve()));
      run.onCommandSettled("item-2");
      return true;
    }));
    run.onCommandMovable(new MovableCommand("item-2", () => Promise.resolve(true)));

    const result = await run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);

    Assert.areEqual(JSON.stringify({ moved: ["npm run dev"], ended: [], failed: [], skipped: ["npm test"], unrecorded: [], interrupted: false }),
      JSON.stringify(result.toJson()));
  }

  @TestMethod
  public async reportsACommandAnotherCallerTookAsSkippedAndOneThatEndedAsEndedWhileTheBatchWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const names = ["npm test", "npm run build", "npm run lint", "npm run e2e", "npm run dev"];
    for (const [index, name] of names.entries())
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, name, { toolUseId: `tu${index + 1}` }, `item-${index + 1}`));
    const held = Promise.withResolvers<boolean>();
    const clickedHeld = Promise.withResolvers<boolean>();
    const moves: string[] = [];
    run.onCommandMovable(new MovableCommand("tu1", () => held.promise));
    for (const id of ["tu2", "tu3", "tu5"])
      run.onCommandMovable(new MovableCommand(id, () => {
        moves.push(id);
        return Promise.resolve(true);
      }));
    run.onCommandMovable(new MovableCommand("tu4", () => clickedHeld.promise));

    const batch = run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    const clicked = run.moveCommandAsync(3, null);
    await run.moveCommandAsync(4, null);
    run.onCommandSettled("tu2");
    held.resolve(true);
    const result = await batch;
    clickedHeld.resolve(true);
    await clicked;
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(JSON.stringify({ moved: ["npm test", "npm run lint"], ended: ["npm run build"], failed: [], skipped: ["npm run dev", "npm run e2e"],
      unrecorded: [], interrupted: false }), JSON.stringify(result.toJson()));
    Assert.areEqual("tu5,tu3", moves.join(","));
    Assert.areEqual(JSON.stringify([null, "Lead", "Lead", null]),
      JSON.stringify(stored?.details.slice(5).map(t => JsonReader.fromValue(t.payload).readNullableString("byName"))));
  }

  @TestMethod
  public async stopsABatchWhoseReplyIsStoppedOrWhoseCallerLosesTheRightMidwayKeepingWhatMovedAndRefusesItBeforeAnyMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const results: string[] = [];
    const refusals: string[] = [];
    for (const [index, way] of ["stopped", "lost", "lostAtOnce", "stoppedAtOnce"].entries()) {
      const reply = new Message(`${way}-reply`, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
        null, []);
      await host.messages.insertAsync(reply);
      const active = new ActiveRun(reply.id);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, active, host.messages, host.approvals, host.events, host.directory.path);
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e", { toolUseId: "tu2" }, "item-2"));
      const held = Promise.withResolvers<boolean>();
      const moves: string[] = [];
      run.onCommandMovable(new MovableCommand("tu1", () => {
        moves.push("tu1");
        return held.promise;
      }));
      run.onCommandMovable(new MovableCommand("tu2", () => {
        moves.push("tu2");
        return Promise.resolve(true);
      }));
      let checks = 0;
      const batch = run.moveCommandsAsync("Lead", () => {
        checks++;
        if (way === "stoppedAtOnce")
          active.cancel();
        return way === "lostAtOnce" || (way === "lost" && checks === 2)
          ? Promise.reject(new ServiceException(ErrorCode.Unauthorized, "The sender's turn has ended.", []))
          : Promise.resolve();
      });
      if (way === "stopped") {
        await host.until("the first move starts", () => moves.length === 1);
        active.cancel();
        refusals.push((await Assert.throwsAsync(() => run.moveCommandAsync(1, null), ServiceException)).message);
      }
      held.resolve(true);
      try {
        results.push(`${way} ${JSON.stringify((await batch).toJson())} ${moves.join(",")}`);
      }
      catch (error) {
        results.push(`${way} ${error instanceof ServiceException ? error.info.name : String(error)} ${moves.join(",")}`);
      }
      await run.endStoppedAsync();
    }

    const interrupted = JSON.stringify({ moved: ["npm test"], ended: [], failed: [], skipped: [], unrecorded: [], interrupted: true });
    Assert.areEqual([`stopped ${interrupted} tu1`, `lost ${interrupted} tu1`, `lostAtOnce ${ErrorCode.Unauthorized} `,
      `stoppedAtOnce ${ErrorCode.Conflict} `].join("\n"), results.join("\n"));
    Assert.areEqual(Resources.formatCommandNotMovable("stopped-reply", 1), refusals.join());
  }

  @TestMethod
  public async offersNoCommandAgainWhoseMoveFailsAfterItsProviderSettledIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
    const held = Promise.withResolvers<boolean>();
    run.onCommandMovable(new MovableCommand("tu1", () => held.promise));

    const moving = Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    run.onCommandSettled("tu1");
    held.reject(new Error("the task already ended"));
    const failed = await moving;
    const again = await Assert.throwsAsync(() => run.moveCommandAsync(0, null), ServiceException);
    const batch = await Assert.throwsAsync(() => run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync), ServiceException);
    await run.endStoppedAsync();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(`${ErrorCode.ProviderError} ${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${failed.info.name} ${again.info.name} ${batch.info.name}`);
    Assert.isFalse(JSON.stringify(stored?.details).includes("movable"));
  }

  @TestMethod
  public async keepsATasksEndNoteThatIsStillBeingSavedWhenItsReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("noting-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onTaskStartedAsync(new TaskStart("server", "npm run dev", () => Promise.resolve()));
    const update = host.messages.updateFoundAsync.bind(host.messages);
    const reached = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();
    host.messages.updateFoundAsync = async (message, transaction) => {
      reached.resolve();
      await held.promise;
      return await update(message, transaction);
    };

    const noting = run.onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Ended, null, "The model changed."));
    await reached.promise;
    const ending = run.endStoppedAsync();
    held.resolve();
    await noting;
    await ending;
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(MessageStatus.Cancelled, stored?.status);
    Assert.areEqual(DetailKind.Note, stored?.details.map(t => t.kind).join());
  }

  @TestMethod
  public async leavesNoMoveNoteOrEventWhenTheRunningReplyIsRemovedBeforeTheNoteSaves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const update = host.messages.updateFoundAsync.bind(host.messages);
    host.messages.updateFoundAsync = async (message, transaction) => {
      if (Object.isUndefined(transaction) && message.details.at(-1)?.kind === DetailKind.Note)
        await host.chats.removeFromAsync(message.chatId, message.sequence);
      return await update(message, transaction);
    };

    for (const mover of ["manager", "person"]) {
      const chat = await host.createChatAsync();
      const reply = new Message(mover, chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
      await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path,
        null, host.log);
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
      run.onCommandMovable(new MovableCommand("tu1", () => Promise.resolve(true)));
      const seen = host.listener.events.length;

      if (mover === "manager") {
        const result = await run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
        Assert.areEqual(JSON.stringify([["npm test"], ["npm test"]]), JSON.stringify([result.moved, result.unrecorded]));
      } else {
        const moved = await run.moveCommandAsync(0, null);
        Assert.areEqual(JSON.stringify([DetailKind.Command]), JSON.stringify(moved.details.map(t => t.kind)));
      }
      Assert.isNull(await host.messages.findAsync(reply.id));
      Assert.isFalse(host.listener.events.slice(seen).some(t => t.name === EventName.DetailAppended));
      Assert.isTrue(host.log.lines.includes(Resources.formatCommandMoveNotRecorded(chat.id, "ServiceException")));
    }
  }

  @TestMethod
  public async keepsAMoveTheProviderTookWhenItsNoteCantBeSavedDuringOrAfterTheReplyAndLogsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("moving-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    const unlogged = new Message("unlogged-reply", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t",
      null, null, []);
    await host.messages.insertAsync(reply);
    await host.messages.insertAsync(unlogged);
    const update = host.messages.updateFoundAsync.bind(host.messages);
    const failed = new Set<string>();
    host.messages.updateFoundAsync = async (message, transaction) => {
      const last = message.details.at(-1);
      const key = `${message.id} ${JSON.stringify(last?.payload ?? null)}`;
      if (!Object.isUndefined(last) && last.text.endsWith("moved the command to the background.") && !failed.has(key)) {
        failed.add(key);
        throw new RangeError("The disk is full.");
      }
      return await update(message, transaction);
    };
    host.messages.appendEndedAsync = () => Promise.reject(new RangeError("The disk is full."));
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path,
      null, host.log);
    for (const [index, name] of ["npm test", "npm run e2e", "npm run dev", "npm run lint"].entries())
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, name, { toolUseId: `tu${index + 1}` }, `item-${index + 1}`));
    const held = Promise.withResolvers<boolean>();
    run.onCommandMovable(new MovableCommand("tu1", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu3", () => Promise.resolve(true)));

    await run.moveCommandAsync(0, null);
    const live = await run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    run.onCommandMovable(new MovableCommand("tu4", () => held.promise));
    const late = run.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    await run.endStoppedAsync();
    held.resolve(true);
    const after = await late;
    const quiet = new ReplyRun(unlogged, ReplyRunTests.provenance, new ActiveRun(unlogged.id), host.messages, host.approvals, host.events,
      host.directory.path);
    await quiet.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run watch", { toolUseId: "tu9" }, "item-9"));
    quiet.onCommandMovable(new MovableCommand("tu9", () => Promise.resolve(true)));
    const unloggedResult = await quiet.moveCommandsAsync("Lead", ReplyRunTests.allowedAsync);
    await quiet.endStoppedAsync();

    Assert.areEqual(JSON.stringify([["npm run e2e", "npm run dev"], ["npm run e2e", "npm run dev"], ["npm run lint"], ["npm run lint"], ["npm run watch"]]),
      JSON.stringify([live.moved, live.unrecorded, after.moved, after.unrecorded, unloggedResult.unrecorded]));
    Assert.areEqual(4, host.log.lines.filter(t => t === Resources.formatCommandMoveNotRecorded(chat.id, "RangeError")).length);
  }

  @TestMethod
  public async answersEachMoveOutcomeInEachStateTheCallerAndTheReplyReachWhileTheMoveWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const update = host.messages.updateFoundAsync.bind(host.messages);
    const unsaved = new Set<string>();
    host.messages.updateFoundAsync = async (message, transaction) => {
      if (unsaved.has(message.id) && ReplyRunTests.moveOf(message.details.at(-1)?.payload ?? null)?.startsWith("tu1") === true) {
        unsaved.delete(message.id);
        throw new RangeError("The disk is full.");
      }
      return await update(message, transaction);
    };
    const append = host.messages.appendEndedAsync.bind(host.messages);
    host.messages.appendEndedAsync = async (message, detail) => {
      if (unsaved.delete(message.id))
        throw new RangeError("The disk is full.");
      return await append(message, detail);
    };
    const lines: string[] = [];
    const expected: string[] = [];
    const a = "npm test";
    const b = "npm run e2e";
    const failure = Resources.formatCommandMoveFailure(a, "boom");
    const open = new Map<string, string>([
      ["moved", `${ReplyRunTests.moveResult([a, b], [], [], [], false)} Conflict tu1:Lead,tu2:Lead`],
      ["ended", `${ReplyRunTests.moveResult([b], [a], [], [], false)} Conflict tu2:Lead`],
      ["failed", `${ReplyRunTests.moveResult([b], [], [failure], [], false)} moved tu2:Lead,tu1:you`],
      ["settled", `${ReplyRunTests.moveResult([b], [], [failure], [], false)} Conflict tu2:Lead`],
      ["unsaved", `${ReplyRunTests.moveResult([a, b], [], [], [a], false)} Conflict tu2:Lead`]
    ]);
    const refused = new Map<string, string>([
      ["moved", `${ReplyRunTests.moveResult([a], [], [], [], true)} Conflict tu1:Lead`],
      ["ended", `${ReplyRunTests.moveResult([], [a], [], [], true)} Conflict `],
      ["failed", `${ReplyRunTests.moveResult([], [], [failure], [], true)} moved tu1:you`],
      ["settled", `${ReplyRunTests.moveResult([], [], [failure], [], true)} Conflict `],
      ["unsaved", `${ReplyRunTests.moveResult([a], [], [], [a], true)} Conflict `]
    ]);
    const closed = new Map<string, string>([
      ["moved", `${ReplyRunTests.moveResult([a], [], [], [], true)} Conflict tu1:Lead`],
      ["ended", `${ReplyRunTests.moveResult([], [a], [], [], true)} Conflict `],
      ["failed", `${ReplyRunTests.moveResult([], [], [failure], [], true)} Conflict `],
      ["settled", `${ReplyRunTests.moveResult([], [], [failure], [], true)} Conflict `],
      ["unsaved", `${ReplyRunTests.moveResult([a], [], [], [a], true)} Conflict `]
    ]);

    for (const caller of ["allowed", "refused"])
      for (const state of ["live", "stopping", "completed", "stopped"])
        for (const outcome of open.keys()) {
          lines.push(await ReplyRunTests.moveCaseAsync(host, chat.id, lines.length, caller, state, outcome, unsaved));
          const table = state !== "live" ? closed : caller === "allowed" ? open : refused;
          expected.push(`${caller} ${state} ${outcome} ${table.get(outcome) ?? "missing"}`);
        }

    Assert.areEqual(expected.join("\n"), lines.join("\n"));
    Assert.areEqual(8, host.log.lines.filter(t => t === Resources.formatCommandMoveNotRecorded(chat.id, "RangeError")).length);
  }

  @TestMethod
  public async writesTheReplyAfterAMoveNoteSavesAndWithoutItWhenItsSaveFailsWhateverArrivesMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const lines: string[] = [];
    for (const [index, way] of ["saved", "failed"].entries()) {
      const reply = new Message(`noting-${way}`, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t",
        null, null, []);
      await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path,
        null, host.log);
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e", { toolUseId: "tu2" }, "item-2"));
      const update = host.messages.updateAsync.bind(host.messages);
      const updateStreamed = host.messages.updateStreamedAsync.bind(host.messages);
      const reached = Promise.withResolvers<void>();
      const go = Promise.withResolvers<void>();
      const writes: string[] = [];
      const updateFound = host.messages.updateFoundAsync.bind(host.messages);
      let early = -1;
      host.messages.updateAsync = async (message, transaction) => {
        if (Object.isUndefined(transaction))
          writes.push(ReplyRunTests.stepsOf(message));
        await update(message, transaction);
      };
      host.messages.updateStreamedAsync = async message => {
        writes.push(ReplyRunTests.stepsOf(message));
        await updateStreamed(message);
      };
      host.messages.updateFoundAsync = async (message, transaction) => {
        if (!Object.isUndefined(transaction))
          return await updateFound(message, transaction);
        writes.push(ReplyRunTests.stepsOf(message));
        early = writes.length - 1;
        reached.resolve();
        await go.promise;
        if (way === "failed")
          throw new RangeError("disk full");
        return await updateFound(message, transaction);
      };
      run.onCommandMovable(new MovableCommand("tu1", () => Promise.resolve(true)));
      const seen = host.listener.events.length;

      const moving = run.moveCommandsAsync(null, ReplyRunTests.allowedAsync);
      await reached.promise;
      const building = run.onDetailAsync(new TurnDetail(DetailKind.Note, "Still building", null, "item-3"));
      const using = run.onUsageAsync(new ReplyUsage(1200, 340, null, null));
      const replacing = run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e -- --ci", { toolUseId: "tu2" }, "item-2"));
      await new Promise(resolve => setImmediate(resolve));
      const waited = writes.length - early - 1;
      go.resolve();
      const result = await moving;
      await Promise.all([building, using, replacing]);
      host.messages.updateAsync = update;
      host.messages.updateStreamedAsync = updateStreamed;
      host.messages.updateFoundAsync = updateFound;
      const stored = await host.messages.findAsync(reply.id);
      const published = host.listener.events.slice(seen).map(t => t.name === EventName.MessageUpdated
        ? `updated ${Message.fromJson(t.payload).details.map(d => d.sequence).join("")}`
        : `${t.name} ${DetailEventPayload.fromJson(t.payload).detail.sequence}`);
      lines.push(`${way}: written while the note's save is held ${waited}, moved ${result.moved.join()}, unrecorded ${result.unrecorded.join()}`,
        ...writes.map(t => `  wrote ${t}`), `  stored ${stored?.details.map(t => `${t.sequence} ${t.text}`).join(", ")}`,
        `  published ${published.join(", ")}`);
      await run.endStoppedAsync();
    }

    const noted = Resources.formatCommandMoved(null);
    Assert.areEqual([
      "saved: written while the note's save is held 0, moved npm test, unrecorded ",
      "  wrote npm test, npm run e2e",
      "  wrote npm test, npm run e2e, tu1:you",
      "  wrote npm test, npm run e2e, tu1:you",
      "  wrote npm test, npm run e2e -- --ci, tu1:you",
      "  wrote npm test, npm run e2e -- --ci, tu1:you",
      "  wrote npm test, npm run e2e -- --ci, tu1:you, Still building",
      `  stored 0 npm test, 1 npm run e2e -- --ci, 2 ${noted}, 3 Still building`,
      `  published ${EventName.DetailUpdated} 0, ${EventName.DetailAppended} 2, updated 012, ${EventName.DetailUpdated} 1, ${EventName.DetailUpdated} 0, `
        + `${EventName.DetailAppended} 3`,
      "failed: written while the note's save is held 0, moved npm test, unrecorded npm test",
      "  wrote npm test, npm run e2e",
      "  wrote npm test, npm run e2e, tu1:you",
      "  wrote npm test, npm run e2e",
      "  wrote npm test, npm run e2e -- --ci",
      "  wrote npm test, npm run e2e -- --ci",
      "  wrote npm test, npm run e2e -- --ci, Still building",
      "  stored 0 npm test, 1 npm run e2e -- --ci, 2 Still building",
      `  published ${EventName.DetailUpdated} 0, updated 01, ${EventName.DetailUpdated} 1, ${EventName.DetailUpdated} 0, ${EventName.DetailAppended} 2`
    ].join("\n"), lines.join("\n"));
  }

  @TestMethod
  public async savesTwoMoveNotesConfirmedTogetherOneAfterTheOtherWhetherTheFirstIsSavedOrNot(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const lines: string[] = [];
    for (const [index, way] of ["saved", "failed"].entries()) {
      const reply = new Message(`noting-both-${way}`, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance,
        "t", null, null, []);
      await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path,
        null, host.log);
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
      await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e", { toolUseId: "tu2" }, "item-2"));
      const update = host.messages.updateFoundAsync.bind(host.messages);
      const writes: string[] = [];
      host.messages.updateFoundAsync = async (message, transaction) => {
        if (!Object.isUndefined(transaction))
          return await update(message, transaction);
        writes.push(ReplyRunTests.stepsOf(message));
        if (writes.length === 1 && way === "failed")
          throw new RangeError("disk full");
        return await update(message, transaction);
      };
      const held = Promise.withResolvers<boolean>();
      run.onCommandMovable(new MovableCommand("tu1", () => held.promise));
      run.onCommandMovable(new MovableCommand("tu2", () => held.promise));
      const seen = host.listener.events.length;

      const first = run.moveCommandAsync(0, null);
      const second = run.moveCommandAsync(1, "Lead");
      held.resolve(true);
      const replies = [await first, await second];
      host.messages.updateFoundAsync = update;
      const stored = await host.messages.findAsync(reply.id);
      const appended = host.listener.events.slice(seen).filter(t => t.name === EventName.DetailAppended)
        .map(t => DetailEventPayload.fromJson(t.payload).detail).map(t => `${t.sequence} ${ReplyRunTests.moveOf(t.payload)}`);
      lines.push(`${way}: wrote ${writes.join(" | ")}`, `  stored ${ReplyRunTests.movesOf(stored)}`,
        `  answered ${ReplyRunTests.movesOf(replies[1] ?? null)}`,
        `  appended ${appended.join(", ")}`);
      await run.endStoppedAsync();
    }

    Assert.areEqual([
      "saved: wrote npm test, npm run e2e, tu1:you | npm test, npm run e2e, tu1:you, tu2:Lead",
      "  stored 0 npm test, 1 npm run e2e, 2 tu1:you, 3 tu2:Lead",
      "  answered 0 npm test, 1 npm run e2e, 2 tu1:you, 3 tu2:Lead",
      "  appended 2 tu1:you, 3 tu2:Lead",
      "failed: wrote npm test, npm run e2e, tu1:you | npm test, npm run e2e, tu2:Lead",
      "  stored 0 npm test, 1 npm run e2e, 2 tu2:Lead",
      "  answered 0 npm test, 1 npm run e2e, 2 tu2:Lead",
      "  appended 2 tu2:Lead"
    ].join("\n"), lines.join("\n"));
    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatCommandMoveNotRecorded(chat.id, "RangeError")).length);
  }

  private static async moveCaseAsync(host: CoreHost, chatId: string, index: number, caller: string, state: string, outcome: string,
    unsaved: Set<string>): Promise<string> {
    const reply = new Message(`case-${index}`, chatId, index, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t",
      null, null, []);
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, host.messages, host.approvals, host.events, host.directory.path, null, host.log);
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "item-1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Command, "npm run e2e", { toolUseId: "tu2" }, "item-2"));
    const held = Promise.withResolvers<boolean>();
    let tries = 0;
    run.onCommandMovable(new MovableCommand("tu1", () => ++tries === 1 ? held.promise : Promise.resolve(true)));
    run.onCommandMovable(new MovableCommand("tu2", () => Promise.resolve(true)));
    if (outcome === "unsaved")
      unsaved.add(reply.id);
    let checks = 0;
    const batch = run.moveCommandsAsync("Lead", () => ++checks > 1 && caller === "refused"
      ? Promise.reject(new ServiceException(ErrorCode.Unauthorized, "The sender's turn has ended.", []))
      : Promise.resolve());
    await host.until("the first move starts", () => tries === 1);
    if (state === "stopping" || state === "stopped")
      active.cancel();
    if (state === "completed")
      await run.answerAsync("Done");
    if (state === "stopped")
      await run.endStoppedAsync();
    if (outcome === "settled")
      run.onCommandSettled("tu1");
    if (outcome === "failed" || outcome === "settled")
      held.reject(new Error("boom"));
    else
      held.resolve(outcome !== "ended");
    const result = JSON.stringify((await batch).toJson());
    let again = "moved";
    try {
      await run.moveCommandAsync(0, null);
    }
    catch (error) {
      again = error instanceof ServiceException ? error.info.name : String(error);
    }
    if (state === "live" || state === "stopping")
      await run.endStoppedAsync();
    const stored = (await host.messages.findAsync(reply.id))?.details.map(t => ReplyRunTests.moveOf(t.payload)).filter(t => !Object.isNull(t)) ?? [];
    const published = host.listener.events.filter(t => t.name === EventName.DetailAppended).map(t => DetailEventPayload.fromJson(t.payload))
      .filter(t => t.messageId === reply.id).map(t => ReplyRunTests.moveOf(t.detail.payload)).filter(t => !Object.isNull(t));
    const events = published.join() === stored.join() ? "" : ` events=${published.join()}`;
    return `${caller} ${state} ${outcome} ${result} ${again} ${stored.join()}${events}`;
  }

  private static moveResult(moved: string[], ended: string[], failed: string[], unrecorded: string[], interrupted: boolean): string {
    return JSON.stringify({ moved, ended, failed, skipped: [], unrecorded, interrupted });
  }

  private static stepsOf(message: Message): string {
    return message.details.map(t => ReplyRunTests.moveOf(t.payload) ?? t.text).join(", ");
  }

  private static movesOf(message: Message | null): string | undefined {
    return message?.details.map(t => `${t.sequence} ${ReplyRunTests.moveOf(t.payload) ?? t.text}`).join(", ");
  }

  private static moveOf(payload: JsonValue): string | null {
    if (!JSON.stringify(payload).includes("\"movedToolUseId\""))
      return null;
    const reader = JsonReader.fromValue(payload);
    return `${reader.readString("movedToolUseId")}:${reader.readNullableString("byName") ?? "you"}`;
  }

  @TestMethod
  public async storesEveryToolCallRecordQueuedBeforeTheReplyEndsAndThenItsEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("recorded-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, [], "alice", "Alice");
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Console", { servedTool: "browser_console", servedInput: {} }, "k1"));
    await run.onDetailAsync(new TurnDetail(DetailKind.Note, "Screenshot", { servedTool: "browser_screenshot", servedInput: {} }, "s1"));
    const update = host.messages.updateAsync.bind(host.messages);
    const reached = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    let held = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (!held && JSON.stringify(message.details).includes(ReplyRunTests.cart.url)) {
        held = true;
        reached.resolve();
        await released.promise;
      }
      await update(message, transaction);
    };

    run.noteToolCall(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.cart }));
    run.noteToolCall(new ToolCallRecord("browser_screenshot", {}, { page: ReplyRunTests.paid }));
    await reached.promise;
    const answered = run.answerAsync("Answered");
    released.resolve();
    await answered;
    run.noteToolCall(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.paid }));
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(MessageStatus.Completed, stored?.status);
    Assert.areEqual(JSON.stringify([{ servedTool: "browser_console", servedInput: {}, page: ReplyRunTests.cart }, { servedTool: "browser_screenshot", servedInput: {}, page: ReplyRunTests.paid }]),
      JSON.stringify(stored?.details.filter(t => t.text !== "Answered").map(t => t.payload)));
    Assert.areEqual(1, stored?.details.filter(t => t.text === "Answered").length);
  }

  private static async decidedAsync(host: CoreHost, ask: ApprovalAsk, later: ModeGateCeiling):
    Promise<{ run: ReplyRun; active: ActiveRun; executed: Promise<void>; approval: Approval }> {
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("delivered-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, active, host.messages, host.approvals, host.events, host.directory.path);
    const ceilings: ModeGateCeiling[] = [new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, false, "fake", null)];
    run.guardMode(new ModeGate(() => host.adapter, () => Promise.resolve(ceilings[0] ?? later)));
    host.adapter.approvalAsk = ask;
    const created = host.listener.next(EventName.ApprovalCreated);
    const executed = run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    await created;
    const approval = await ReplyRunTests.pendingAsync(host, reply.id, ask.summary);
    ceilings.length = 0;
    active.decide(new ApprovalDecideParams(approval.id, "yes"));
    return { run, active, executed, approval };
  }

  @TestMethod
  public async storesWhetherARequestsSummaryHoldsAllOfItAsTheProviderRecordedIt(): Promise<void> {
    for (const isWhole of [true, false]) {
      await using host = await CoreHost.createAsync();
      const { summary, options } = ReplyRunTests.ask("npm test");
      const ask = new ApprovalAsk(summary, ApprovalKind.Command, "command", summary, null, options, isWhole);
      const { executed, approval } = await ReplyRunTests.decidedAsync(host, ask, new ModeGateCeiling("Bob", ReplyRunTests.unrestricted, false, "fake", null));
      await executed;

      Assert.areEqual(isWhole, approval.isSummaryWhole);
      Assert.areEqual(isWhole, (await host.approvals.findAsync(approval.id))?.isSummaryWhole);
    }
  }

  private static allowedAsync(): Promise<void> {
    return Promise.resolve();
  }

  private static ask(summary: string): ApprovalAsk {
    return new ApprovalAsk(summary, ApprovalKind.Command, "command", summary, null, [
      new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)
    ]);
  }

  @TestMethod
  public async nestsASubAgentsStepsUnderItAndFollowsItAfterTheReplyEndsUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (status: SubAgentStatus, id: string | null = "a1"): TurnDetail =>
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("t1", "Explore", "Explore", null, status, true).toJson(), id);
    host.adapter.extraDetails = [agent(SubAgentStatus.Running), new TurnDetail(DetailKind.Command, "> ls", null, "c1", "a1"),
      new TurnDetail(DetailKind.Note, "orphan", null, "n1", "unknown"), new TurnDetail(DetailKind.SubAgent, "Broken", { status: "Running" }, "a2"),
      agent(SubAgentStatus.Running, null)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const ended = await ReplyRunTests.messageAsync(host, id);
    await host.messages.updateAsync(ended.withDetail(new MessageDetail(ended.details.length, DetailKind.Note, "Stored after the end", null, "t")));

    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "late", null, null));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> cat a.ts", null, "c2", "a1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> broken", null, "c3", "a2"));
    await listener.onDetailAsync(agent(SubAgentStatus.Completed));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> after", null, "c4", "a1"));
    await listener.onDetailAsync(agent(SubAgentStatus.Running));
    const reply = await ReplyRunTests.messageAsync(host, id);

    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.areEqual(`Explore:null,> ls:0,orphan:null,Broken:null,Explore:null,Stored after the end:null,> cat a.ts:0`,
      reply.details.filter(t => t.kind !== DetailKind.Text).map(t => `${t.text}:${t.parentSequence}`).join());
    Assert.areEqual(SubAgentStatus.Completed, SubAgent.fromJson(Listed.at(reply.details, 0).payload).status);
  }

  @TestMethod
  public async neitherReadsNorWritesAnEndedReplyWholeForItsSubAgentsSteps(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = new SubAgent("t1", null, "Explore", null, SubAgentStatus.Running, true);
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore", agent.toJson(), "a1")];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> first", null, "c0", "a1"));
    const counts: string[] = [];
    {
      using trap = new StatementTrap(host.context.database.connection);
      for (let i = 1; i <= 20; i++) {
        await listener.onDetailAsync(new TurnDetail(DetailKind.Command, `> step ${i}`, null, `c${i}`, "a1"));
        await listener.onDetailAsync(new TurnDetail(DetailKind.Command, `> step ${i}`, { output: "done" }, `c${i}`, "a1"));
      }
      for (const text of [Resources.selectMessageById, Resources.updateMessage, Resources.joinOpenReplySteps, Resources.upsertOpenReplyStep])
        counts.push(String(trap.count(text)));
    }
    const reply = await ReplyRunTests.messageAsync(host, id);

    Assert.areEqual("0,0,0,40", counts.join());
    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.areEqual(["> first", ...Array.from({ length: 20 }, (_, i) => `> step ${i + 1}`)].join(),
      reply.details.filter(t => t.kind === DetailKind.Command).map(t => t.text).join());
  }

  @TestMethod
  @TestData("plan", "adds")
  @TestData("plan", "ends")
  @TestData("hand-off", "adds")
  @TestData("hand-off", "ends")
  public async keepsWhatIsSavedInAnEndedReplyRightBeforeItsSubAgentsStep(change: string, step: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await ReplyRunTests.planWithHelperAsync(host);
    const listener = ReplyRunTests.listenerOf(host);
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = async (message, held, isStreamed) => {
      host.messages.updateHeldAsync = update;
      if (change === "plan")
        await host.engine.approvePlanAsync(new MessageIdParams(id));
      else
        await ReplyRunTests.noteElsewhereAsync(host, id);
      return await update(message, held, isStreamed);
    };

    if (step === "ends")
      await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    else
      for (const payload of [null, { output: "done" }])
        await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> ls", payload, "c1", "a1"));
    const reply = await ReplyRunTests.messageAsync(host, id);
    const details = reply.details;

    Assert.areEqual(change === "plan", ReplyPlan.ofDetails(details)?.approved);
    Assert.areEqual(change === "plan" ? 0 : 1, details.filter(t => t.text === "Not started").length);
    Assert.areEqual(step === "ends" ? SubAgentStatus.Completed : SubAgentStatus.Running, ReplyRunTests.subAgentStatus(reply));
    Assert.areEqual(step === "ends" ? "" : JSON.stringify({ output: "done" }),
      details.filter(t => t.text === "> ls").map(t => JSON.stringify(t.payload)).join());
    Assert.areEqual(details.map((_, index) => index).join(), details.map(t => t.sequence).join());
  }

  @TestMethod
  @TestData("ends", false)
  @TestData("adds", false)
  @TestData("ends", true)
  @TestData("adds", true)
  public async keepsAndShowsASubAgentsStepSavedWhileThePlansApprovalIsSent(step: string, fails: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chatId, id } = await ReplyRunTests.planWithHelperAsync(host);
    const listener = ReplyRunTests.listenerOf(host);
    const read = host.context.instructionEdits.readTextsAsync.bind(host.context.instructionEdits);
    host.context.instructionEdits.readTextsAsync = async transaction => {
      host.context.instructionEdits.readTextsAsync = read;
      await listener.onDetailAsync(step === "ends" ? ReplyRunTests.helper(SubAgentStatus.Completed)
        : new TurnDetail(DetailKind.Command, "> ls", { output: "done" }, "c1", "a1"));
      if (fails)
        throw new RangeError("The disk is full.");
      return await read(transaction);
    };

    if (fails)
      await Assert.throwsAsync(() => host.engine.approvePlanAsync(new MessageIdParams(id)), RangeError);
    else
      await host.engine.approvePlanAsync(new MessageIdParams(id));
    const stored = await ReplyRunTests.messageAsync(host, id);
    const shown = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload)).findLast(t => t.id === id);
    Assert.isDefined(shown);

    for (const reply of fails && step === "ends" ? [stored] : [stored, shown]) {
      Assert.areEqual(!fails, ReplyPlan.ofDetails(reply.details)?.approved);
      Assert.areEqual(step === "ends" ? SubAgentStatus.Completed : SubAgentStatus.Running, ReplyRunTests.subAgentStatus(reply));
      Assert.areEqual(step === "ends" ? 0 : 1, reply.details.filter(t => t.text === "> ls").length);
      Assert.areEqual(reply.details.map((_, index) => index).join(), reply.details.map(t => t.sequence).join());
    }
    Assert.areEqual(fails, stored.awaitsPlanApproval(await host.chats.findAsync(chatId)));
    if (fails) {
      await host.engine.approvePlanAsync(new MessageIdParams(id));
      Assert.areEqual(true, ReplyPlan.ofDetails((await ReplyRunTests.messageAsync(host, id)).details)?.approved);
    }
    await host.engine.waitForIdle();
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsAPlansApprovalAsItsSendDidWhenTheReplyIsGoneByThen(fails: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await ReplyRunTests.planWithHelperAsync(host);
    const find = host.messages.findAsync.bind(host.messages);
    const read = host.context.instructionEdits.readTextsAsync.bind(host.context.instructionEdits);
    host.context.instructionEdits.readTextsAsync = async transaction => {
      host.context.instructionEdits.readTextsAsync = read;
      host.messages.findAsync = async (messageId, within) => messageId === id ? null : find(messageId, within);
      if (fails)
        throw new RangeError("The disk is full.");
      return await read(transaction);
    };
    const seen = host.listener.events.length;

    if (fails)
      Assert.areEqual("The disk is full.", (await Assert.throwsAsync(() => host.engine.approvePlanAsync(new MessageIdParams(id)), RangeError)).message);
    else
      Assert.areEqual(1, (await host.engine.approvePlanAsync(new MessageIdParams(id))).result?.replies.length);
    host.messages.findAsync = find;
    await host.engine.waitForIdle();

    Assert.isFalse(host.listener.events.slice(seen).some(t => t.name === EventName.MessageUpdated && Message.fromJson(t.payload).id === id));
  }

  @TestMethod
  public async stopsFollowingASubAgentWhoseReplyIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("t1", null, "Explore", null, SubAgentStatus.Running, true).toJson(), "a1")];
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const listener = ReplyRunTests.listenerOf(host);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    const appended = host.listener.count(EventName.DetailAppended);

    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> ls", null, "c1", "a1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "> cat", null, "c2", "a1"));

    Assert.areEqual(appended, host.listener.count(EventName.DetailAppended));
  }

  @TestMethod
  public async asksInAFinishedReplyWhileItsSubAgentsRunAndCancelsWhatStillWaitsOnceTheLastEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (id: string, status: SubAgentStatus): TurnDetail =>
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent(id, "Explore", "Explore", null, status, true).toJson(), id);
    host.adapter.extraDetails = [agent("a1", SubAgentStatus.Running), agent("a2", SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "hello", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const controller = new AbortController();

    const decided = listener.onApprovalRequested(ReplyRunTests.ask("decided"));
    const withdrawn = listener.onApprovalRequested(ReplyRunTests.ask("withdrawn"), controller.signal);
    const waiting = listener.onQuestionsAsked(ReplyRunTests.questions());
    const question = await ReplyRunTests.pendingAsync(host, id, "Which platform?");
    await host.engine.decideAsync(new ApprovalDecideParams((await ReplyRunTests.pendingAsync(host, id, "decided")).id, "yes"));
    Assert.areEqual("yes", await decided);
    const withdrawal = await ReplyRunTests.pendingAsync(host, id, "withdrawn");
    controller.abort();
    await Assert.throwsAsync(() => withdrawn, ServiceException);
    await listener.onDetailAsync(agent("a1", SubAgentStatus.Completed));
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(question.id))?.status);
    await listener.onDetailAsync(agent("a2", SubAgentStatus.Completed));

    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => waiting, ServiceException)).info.name);
    Assert.areEqual(JSON.stringify([ApprovalStatus.Cancelled, ApprovalStatus.Cancelled]),
      JSON.stringify((await Promise.all([question, withdrawal].map(t => host.approvals.findAsync(t.id)))).map(t => t?.status)));
    Assert.areEqual(3, host.listener.count(EventName.ApprovalCreated));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(id))?.status);
    Assert.isFalse(host.listener.events.some(t => t.name === EventName.MessageUpdated && Message.fromJson(t.payload).status === MessageStatus.AwaitingApproval));
    await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("after")), ServiceException);
    await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.skipOptionId)), ServiceException);
  }

  @TestMethod
  public async keepsAFinishedRepliesApprovalsOpenUntilTheTasksItsTurnStartedEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (status: SubAgentStatus): TurnDetail =>
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("a1", "Explore", "Explore", null, status, true).toJson(), "a1");
    const tasks = [["server"], ["server", "watch"]] as const;
    const asks: Promise<string>[] = [];
    const ids: string[] = [];

    for (const [index, started] of tasks.entries()) {
      host.adapter.extraDetails = index === 0 ? [] : [agent(SubAgentStatus.Running)];
      host.adapter.afterDetails = async () => {
        for (const task of started)
          await ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart(task, `npm ${task}`, () => Promise.resolve()));
        await ReplyRunTests.listenerOf(host).onTaskEndedAsync(new TaskEnd("watch", BackgroundTaskStatus.Completed));
      };
      const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, `run ${index}`, null, null),
        ReplyRunTests.requested, (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
      ids.push(Listed.at(sent.replies, 0).id);
      const listener = ReplyRunTests.listenerOf(host);
      const asked = listener.onApprovalRequested(ReplyRunTests.ask(`late ${index}`));
      void asked.catch(() => undefined);
      asks.push(asked);
      if (index === 1)
        await listener.onDetailAsync(agent(SubAgentStatus.Completed));
      Assert.areEqual(1, (await host.approvals.listPendingAsync(Listed.at(ids, index))).length);
      await listener.onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Completed));
    }

    await ReplyRunTests.listenerOf(host).onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Completed));
    for (const asked of asks)
      await Assert.throwsAsync(() => asked, ServiceException);
    Assert.areEqual("0,0", (await Promise.all(ids.map(t => host.approvals.listPendingAsync(t)))).map(t => t.length).join(","));
  }

  @TestMethod
  public async saysInTheReplyThatStartedATaskWhyTeamRunEndedItWhileTheReplyRunsAndAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = new Message("starting-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    for (const task of ["server", "watch", "tests", "build"])
      await run.onTaskStartedAsync(new TaskStart(task, `npm ${task}`, () => Promise.resolve(), null, true, task === "watch" ? "Watch the files" : null));

    await run.onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Ended, null, "The model changed."));
    await run.endStoppedAsync();
    const counts: string[] = [];
    using trap = new StatementTrap(host.context.database.connection);
    await Promise.all([run.onTaskEndedAsync(new TaskEnd("watch", BackgroundTaskStatus.Ended, null, "The effort changed.")),
      run.onTaskEndedAsync(new TaskEnd("tests", BackgroundTaskStatus.Ended, null, "The effort changed.")),
      run.onTaskEndedAsync(new TaskEnd("build", BackgroundTaskStatus.Ended)),
      run.onTaskEndedAsync(new TaskEnd("unknown", BackgroundTaskStatus.Ended, null, "The effort changed."))]);
    for (const text of [Resources.selectMessageById, Resources.updateMessage, Resources.joinOpenReplySteps, Resources.upsertOpenReplyStep])
      counts.push(String(trap.count(text)));
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual("0,0,0,2", counts.join());
    Assert.areEqual(JSON.stringify([Resources.formatTaskEndedNote(null, "npm server", "The model changed."),
      Resources.formatTaskEndedNote("Watch the files", "npm watch", "The effort changed."), Resources.formatTaskEndedNote(null, "npm tests", "The effort changed.")]
      .map(t => [DetailKind.Note, t, { source: Resources.taskEndedSource }])), JSON.stringify(stored?.details.map(t => [t.kind, t.text, t.payload])));
  }

  @TestMethod
  public async stopsWhatACommandLeftOnceItsReplyIsGoneAndLeavesItWhereNoTasksAreKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stopped: string[] = [];
    for (const [index, id] of ["kept", "gone"].entries()) {
      const reply = new Message(id, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
      if (id === "kept")
        await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(id), host.messages, host.approvals, host.events, host.directory.path);
      await run.onTaskStartedAsync(TaskStart.leftBy("c1", "npm start &", "2026-10-21T10:00:00.000Z", () => {
        stopped.push(id);
        return Promise.resolve();
      }));
    }

    Assert.areEqual("gone", stopped.join());
  }

  @TestMethod
  public async endsATaskWhoseNoteCantBeSavedAndLogsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.messages.updateFoundAsync = () => Promise.reject(new RangeError("The disk is full."));
    for (const [index, log] of [host.log, null].entries()) {
      const reply = new Message(`starting-reply-${index}`, chat.id, index, MessageAuthor.Provider, null, MessageStatus.Completed, [], ReplyRunTests.provenance, "t",
        "t", "t", []);
      await host.messages.insertAsync(reply);
      const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path, null, log);
      await run.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve()));

      await run.onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Ended, null, "The model changed."));
    }

    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatTaskEndNotRecorded(chat.id, "RangeError")).length);
  }

  @TestMethod
  public async cancelsTheApprovalsOfAStoppedReplyAlsoWhileItsSubAgentRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { reply, active, listener, executed } = await ReplyRunTests.hold(host);
    await listener.onDetailAsync(new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("a1", null, "Explore", null, SubAgentStatus.Running, true).toJson(), "a1"));
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("asked"));
    const pending = await ReplyRunTests.pendingAsync(host, reply.id, "asked");

    active.cancel();
    await executed;

    await Assert.throwsAsync(() => asked, ServiceException);
    Assert.areEqual(ApprovalRefusal.Stopped, (await host.approvals.findAsync(pending.id))?.refusal);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    Assert.isFalse(active.isOpen);
    await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("late")), ServiceException);
  }

  @TestMethod
  public async stopsTheSubAgentsOfAReplyWhoseTurnEndedWhileTheyRunWhenThatReplyIsCancelledWithoutListingOneWithNoStopOfItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (status: SubAgentStatus): TurnDetail =>
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("a1", "Explore", "Explore", null, status, true).toJson(), "a1");
    const stops: string[] = [];
    const stop = (id: string) => (): Promise<void> => {
      stops.push(id);
      return Promise.resolve();
    };
    host.adapter.extraDetails = [agent(SubAgentStatus.Running)];
    host.adapter.afterDetails = async () => {
      await ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart("a1", "Explore", stop("a1"), "a1", false));
      await ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart("server", "npm run dev", stop("server")));
    };
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("late"));
    void asked.catch(() => undefined);
    const listed = (await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.command);

    const first = host.engine.cancelAsync(new MessageIdParams(id));
    const second = host.engine.cancelAsync(new MessageIdParams(id));
    const cancelled = await first;
    await second;
    await listener.onTaskEndedAsync(new TaskEnd("a1", BackgroundTaskStatus.Stopped));
    await listener.onDetailAsync(agent(SubAgentStatus.Stopped));

    Assert.areEqual(MessageStatus.Completed, cancelled.status);
    Assert.areEqual("a1", stops.join());
    Assert.areEqual("npm run dev", listed.join());
    Assert.areEqual("npm run dev", (await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.command).join());
    await Assert.throwsAsync(() => asked, ServiceException);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(id)).length);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async describesABackgroundTaskByItsOwnDescriptionOrElseItsStepsTitleUnlessThatTitleRepeatsTheCommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const step = (id: string, command: string, title: string | null): TurnDetail =>
      new TurnDetail(DetailKind.Command, command, { command, toolUseId: id, ...(Object.isNull(title) ? {} : { title }) }, id);
    host.adapter.extraDetails = [step("dev", "npm run dev", "Start the dev server"), step("test", "npm test", "`npm test`"), step("lint", "npm run lint", null),
      step("fmt", "npm run fmt", " ")];
    host.adapter.afterDetails = async () => {
      const listener = ReplyRunTests.listenerOf(host);
      const starts = [["dev", "npm run dev"], ["test", "npm test"], ["lint", "npm run lint"], ["fmt", "npm run fmt"], ["e2e", "npm run e2e"]] as const;
      for (const [id, command] of starts)
        await listener.onTaskStartedAsync(new TaskStart(id, command, () => Promise.resolve()));
      await listener.onTaskStartedAsync(new TaskStart("watch", "npm run watch", () => Promise.resolve(), null, true, "Rebuild on change"));
    };

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const listed = await host.tasks.listAsync(new ChatIdParams(chat.id));

    Assert.areEqual("npm run watch:Rebuild on change,npm run e2e:null,npm run fmt:null,npm run lint:null,npm test:null,npm run dev:Start the dev server",
      listed.map(t => `${t.command}:${t.description}`).join());
  }

  @TestMethod
  public async showsStoppedOnASubAgentWithNoTaskWhenTheReplyWhoseTurnEndedIsCancelledSoTheReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore",
      new SubAgent("a1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "a1")];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const running = ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id));

    const cancelled = await host.engine.cancelAsync(new MessageIdParams(id));

    Assert.areEqual(SubAgentStatus.Running, running);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(cancelled));
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException)).info.name);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async stopsTheSubAgentsOfAReplyWhoseTurnEndedThoughItsApprovalsOrTheReplyCannotBeRead(failsApprovals: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stops: string[] = [];
    host.adapter.extraDetails = [new TurnDetail(DetailKind.SubAgent, "Explore",
      new SubAgent("a1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "a1")];
    host.adapter.afterDetails = () => ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart("a1", "Explore", () => {
      stops.push("a1");
      return Promise.resolve();
    }, "a1"));
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listPending = host.approvals.listPendingAsync.bind(host.approvals);
    const find = host.messages.findAsync.bind(host.messages);
    const fail = (): Promise<never> => Promise.reject(new RangeError("The disk is full."));

    if (failsApprovals)
      host.approvals.listPendingAsync = fail;
    else
      host.messages.findAsync = fail;
    const failure = await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), RangeError);
    const stopped = stops.join();
    host.approvals.listPendingAsync = listPending;
    host.messages.findAsync = find;
    const cancelled = await host.engine.cancelAsync(new MessageIdParams(id));

    Assert.areEqual("The disk is full.", failure.message);
    Assert.areEqual("a1", stopped);
    Assert.areEqual(id, cancelled.id);
  }

  @TestMethod
  @TestData("approvals", false, false, "")
  @TestData("approvals", false, true, "A stopped reply couldn't be ended cleanly: RangeError")
  @TestData("approvals", true, false, "")
  @TestData("reply", false, false, "")
  @TestData("reply", false, true, "A stopped reply couldn't be ended cleanly: RangeError")
  @TestData("save", false, false, "")
  @TestData("save", false, true, "A stopped reply couldn't be ended cleanly: RangeError")
  public async stopsASubAgentOnceWhoseTaskStartsDuringAStopOfItsReplyAndShowsItRunningUntilItsOwnEnd(held: string, fails: boolean, refuses: boolean,
    logged: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    if (held === "reply")
      await ReplyRunTests.changeElsewhereAsync(host, id);
    const stops: string[] = [];
    const passed: string[] = [];
    const release = Promise.withResolvers<void>();
    const holdAsync = async (place: string): Promise<void> => {
      if (passed.includes(place) || place !== "approvals" && !passed.includes("approvals"))
        return;
      passed.push(place);
      ChangeSignal.notify();
      if (place === held)
        await release.promise;
    };
    const listPending = host.approvals.listPendingAsync.bind(host.approvals);
    const find = host.messages.findAsync.bind(host.messages);
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.approvals.listPendingAsync = async (messageId, transaction) => {
      await holdAsync("approvals");
      return listPending(messageId, transaction);
    };
    host.messages.findAsync = async (messageId, transaction) => {
      await holdAsync("reply");
      return find(messageId, transaction);
    };
    host.messages.updateHeldAsync = async (message, before, isStreamed) => {
      await holdAsync("save");
      return await update(message, before, isStreamed);
    };

    const cancelling = Promise.allSettled([host.engine.cancelAsync(new MessageIdParams(id))]);
    let isOver = false;
    void cancelling.then(() => {
      isOver = true;
      ChangeSignal.notify();
    });
    try {
      await host.until("the held step or the stop's end", () => passed.includes(held) || isOver);
      Assert.isFalse(isOver);
      await listener.onTaskStartedAsync(new TaskStart("a1", "Explore", () => {
        stops.push("a1");
        return refuses ? Promise.reject(new RangeError("still busy")) : Promise.resolve();
      }, "a1"));
      if (fails)
        release.reject(new RangeError("The disk is full."));
    }
    finally {
      release.resolve();
      await cancelling;
      host.approvals.listPendingAsync = listPending;
      host.messages.findAsync = find;
      host.messages.updateHeldAsync = update;
    }
    const [cancelled] = await cancelling;
    const after = ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id));
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));

    Assert.areEqual(fails ? "rejected" : "fulfilled", cancelled.status);
    Assert.areEqual("a1", stops.join());
    Assert.areEqual(SubAgentStatus.Running, after);
    Assert.areEqual(SubAgentStatus.Completed, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
    Assert.areEqual(logged, host.log.lines.filter(t => t.startsWith("A stopped reply")).join("\n"));
  }

  @TestMethod
  @TestData("start", "", SubAgentStatus.Running)
  @TestData("end", "", SubAgentStatus.Completed)
  @TestData("start,finish", "", SubAgentStatus.Stopped)
  @TestData("start", "finish", SubAgentStatus.Stopped)
  @TestData("start,finish,end", "", SubAgentStatus.Completed)
  @TestData("start", "finish,end", SubAgentStatus.Completed)
  public async marksASubAgentByWhatIsTrueOnceItsStoppedMarkIsSaved(first: string, second: string, status: SubAgentStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const ends: Promise<void>[] = [];
    const steps = new Map<string, () => Promise<void>>([
      ["start", () => listener.onTaskStartedAsync(new TaskStart("t1", "Explore", () => Promise.resolve(), "a1"))],
      ["finish", () => {
        ends.push(listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped)));
        return Promise.resolve();
      }],
      ["end", () => {
        ends.push(listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed)));
        return Promise.resolve();
      }]
    ]);
    const during = [first, second];
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = async (message, held, isStreamed) => {
      for (const step of during.shift()?.split(",") ?? [])
        await steps.get(step)?.();
      return await update(message, held, isStreamed);
    };

    await host.engine.cancelAsync(new MessageIdParams(id));
    await Promise.all(ends);

    Assert.areEqual(status, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async showsASubAgentRunningAgainWhenItsTaskStartsAfterItsStoppedMark(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const stopped = ReplyRunTests.subAgentStatus(await host.engine.cancelAsync(new MessageIdParams(id)));

    await listener.onTaskStartedAsync(new TaskStart("t1", "Explore", () => Promise.reject(new RangeError("still busy")), "a1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "Not the helper's", null, null, "other"));
    await ReplyRunTests.shownAsync(host, id, SubAgentStatus.Running);
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));

    Assert.areEqual(SubAgentStatus.Stopped, stopped);
    Assert.areEqual(SubAgentStatus.Completed, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async logsWhenASubAgentCantBeShownRunningAgainAfterItsStoppedMarkAndKeepsItsRealEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    await host.engine.cancelAsync(new MessageIdParams(id));
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = () => Promise.reject(new RangeError("The disk is full."));

    await listener.onTaskStartedAsync(new TaskStart("t1", "Explore", () => Promise.resolve(), "a1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "Not the helper's", null, null, "other"));
    await host.until("the failed save's line", () => host.log.lines.some(t => t.startsWith("A stopped reply")));
    host.messages.updateHeldAsync = update;
    const unsaved = ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id));
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));

    Assert.areEqual("A stopped reply couldn't be ended cleanly: RangeError", host.log.lines.filter(t => t.startsWith("A stopped reply")).join("\n"));
    Assert.areEqual(SubAgentStatus.Stopped, unsaved);
    Assert.areEqual(SubAgentStatus.Completed, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async stopsASubAgentThatItsParentStartsWhileTheStopSavesTheParentsMark(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const child = new TurnDetail(DetailKind.SubAgent, "Read", new SubAgent("a2", "Explore", "Read", null, SubAgentStatus.Running, true).toJson(), "a2", "a1");
    const other = new TurnDetail(DetailKind.SubAgent, "Test", new SubAgent("a3", "Explore", "Test", null, SubAgentStatus.Running, true).toJson(), "a3");
    host.adapter.extraDetails = [other, ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const reported: Promise<void>[] = [];
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = async (message, held, isStreamed) => {
      if (reported.length === 0)
        reported.push(listener.onDetailAsync(child));
      return await update(message, held, isStreamed);
    };

    await host.engine.cancelAsync(new MessageIdParams(id));
    await Promise.all(reported);

    const statuses = (await ReplyRunTests.messageAsync(host, id)).details.filter(t => t.kind === DetailKind.SubAgent)
      .map(t => `${t.text}:${SubAgent.fromJson(t.payload).status}`);
    Assert.areEqual("Test:Stopped,Explore:Stopped,Read:Stopped", statuses.join());
  }

  @TestMethod
  @TestData(SubAgentStatus.Completed)
  @TestData(SubAgentStatus.Failed)
  public async keepsTheRealEndOfASubAgentThatComesAfterItsStoppedMarkReleasedTheReply(status: SubAgentStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id, listener } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    const stopped = ReplyRunTests.subAgentStatus(await host.engine.cancelAsync(new MessageIdParams(id)));

    await listener.onDetailAsync(ReplyRunTests.helper(status));
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Running));

    Assert.areEqual(SubAgentStatus.Stopped, stopped);
    Assert.areEqual(status, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException)).info.name);
  }

  @TestMethod
  public async opensAReleasedReplyAgainForASubAgentsNextTurnWhichAsksAndIsStoppedLikeAnyOther(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await host.until("the first release", () => !host.registry.uses.isUsed("fake"));

    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    await ReplyRunTests.shownAsync(host, id, SubAgentStatus.Running);
    const used = host.registry.uses.isUsed("fake");
    const asked = listener.onApprovalRequested(ReplyRunTests.ask("late"));
    await host.engine.decideAsync(new ApprovalDecideParams((await ReplyRunTests.pendingAsync(host, id, "late")).id, "yes"));
    const answer = await asked;
    await host.engine.cancelAsync(new MessageIdParams(id));
    const refused = await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("after the stop")), ServiceException);
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped));
    await host.until("the second release", () => !host.registry.uses.isUsed("fake"));

    Assert.isTrue(used);
    Assert.areEqual("yes", answer);
    Assert.areEqual("t1", stops.join());
    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  @TestData(2)
  @TestData(3)
  public async keepsAReplyThatOpensAgainBeforeItsReleaseIsFollowedStoppable(turns: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const watching = await host.createChatAsync();
    const asked = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(watching.id, "ask", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const { chatId, id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    host.adapter.extraDetails = [];
    await ReplyRunTests.watchAsync(host, watching.id, Listed.at(asked.replies, 0).id, chatId, id);
    const listPending = host.approvals.listPendingAsync.bind(host.approvals);
    const started: Promise<void>[] = [];
    const startAsync = async (): Promise<void> => {
      for (let turn = 0; turn < turns; turn += 1)
        await Promise.resolve();
      await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    };
    host.approvals.listPendingAsync = (messageId, transaction) => {
      if (started.length === 0)
        started.push(startAsync());
      return listPending(messageId, transaction);
    };

    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await Promise.all(started);
    host.approvals.listPendingAsync = listPending;
    await ReplyRunTests.shownAsync(host, id, SubAgentStatus.Running);
    await host.engine.cancelAsync(new MessageIdParams(id));
    const used = host.registry.uses.isUsed("fake");
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped));
    await host.until("the told watcher", async () => await ReplyRunTests.wakeStateAsync(host) === "Delivered");
    await host.engine.waitForIdle();
    await host.until("the release", () => !host.registry.uses.isUsed("fake"));

    Assert.areEqual(1, started.length);
    Assert.areEqual("t1", stops.join());
    Assert.isTrue(used);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async opensAReplyAgainWhileItsProviderUpdatesWithoutWaitingForTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await host.until("the first release", () => !host.registry.uses.isUsed("fake"));
    const hold = host.registry.uses.hold("fake");

    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Completed));
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await host.until("the second release", () => !host.registry.uses.isUsed("fake"));
    const held = host.registry.uses.isHeld("fake");
    hold[Symbol.dispose]();

    Assert.isTrue(held);
    Assert.areEqual(SubAgentStatus.Completed, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  @TestData(false, "")
  @TestData(true, "A stopped reply couldn't be ended cleanly: RangeError")
  public async stopsASubAgentsTurnThatStartsWhileTheEngineCloses(refuses: boolean, logged: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await host.engine.shutdown();

    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops, refuses));
    await host.until("the refused stop's line", () => !refuses || host.log.lines.some(t => t === logged));

    Assert.areEqual("t1", stops.join());
    Assert.isFalse(host.registry.uses.isUsed("fake"));
    Assert.areEqual(logged, host.log.lines.filter(t => t.startsWith("A stopped reply")).join());
  }

  @TestMethod
  public async stopsASubAgentsTurnThatStartsOnceItsTeammateLeftAndReleasesTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);
    const stops: string[] = [];
    await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Completed));
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));

    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    await host.until("the release", () => !host.registry.uses.isUsed("fake"));

    Assert.areEqual("t1", stops.join());
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async showsANestedSubAgentRunningWhileItsParentRefusesToStopAndStoppedOnceTheParentEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const child = new TurnDetail(DetailKind.SubAgent, "Read", new SubAgent("a2", "Explore", "Read", null, SubAgentStatus.Running, true).toJson(), "a2", "a1");
    const { id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running), child]);
    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops, true));

    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException);
    const refused = ReplyRunTests.subAgentStatuses(await ReplyRunTests.messageAsync(host, id));
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped));

    Assert.areEqual("Explore:Running,Read:Running", refused);
    Assert.areEqual("Explore:Stopped,Read:Stopped", ReplyRunTests.subAgentStatuses(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  @TestData("reply")
  @TestData("chat")
  @TestData("all")
  @TestData("next detail")
  public async savesASubAgentsLastRowWhichTheDiskRefusedWithTheNextStopOrDetail(cause: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chatId, id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    await host.engine.cancelAsync(new MessageIdParams(id));
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = () => Promise.reject(new RangeError("The disk is full."));
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped));
    await host.until("the release", () => !host.registry.uses.isUsed("fake"));
    const failed = await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), RangeError);
    host.messages.updateHeldAsync = update;
    const unsaved = ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id));

    if (cause === "reply")
      await host.engine.cancelAsync(new MessageIdParams(id));
    else if (cause === "chat")
      Assert.areEqual(id, (await host.engine.cancelChatAsync(new ChatIdParams(chatId))).map(t => t.reply.id).join());
    else if (cause === "all")
      await host.engine.stopAgentsAsync();
    else
      await listener.onDetailAsync(ReplyRunTests.helper(SubAgentStatus.Running));

    Assert.areEqual("The disk is full.", failed.message);
    Assert.areEqual(SubAgentStatus.Running, unsaved);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
    Assert.areEqual(1, host.log.lines.filter(t => t === "A stopped reply couldn't be ended cleanly: RangeError").length);
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException)).info.name);
  }

  @TestMethod
  public async addsANestedSubAgentsFirstRowWhichTheDiskRefusedWithTheNextStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const child = new TurnDetail(DetailKind.SubAgent, "Read", new SubAgent("a2", "Explore", "Read", null, SubAgentStatus.Running, true).toJson(), "a2", "a1");
    const { id, listener } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    const update = host.messages.updateHeldAsync.bind(host.messages);
    host.messages.updateHeldAsync = () => Promise.reject(new RangeError("The disk is full."));
    await Assert.throwsAsync(() => listener.onDetailAsync(child), RangeError);
    host.messages.updateHeldAsync = update;
    const unsaved = ReplyRunTests.subAgentStatuses(await ReplyRunTests.messageAsync(host, id));

    await host.engine.cancelAsync(new MessageIdParams(id));

    Assert.areEqual("Explore:Running", unsaved);
    Assert.areEqual("Explore:Stopped,Read:Stopped", ReplyRunTests.subAgentStatuses(await ReplyRunTests.messageAsync(host, id)));
  }

  @TestMethod
  public async forgetsASubAgentsUnsavedRowWithItsChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chatId, id, listener, stops } = await ReplyRunTests.followedAsync(host, [ReplyRunTests.helper(SubAgentStatus.Running)]);
    await listener.onTaskStartedAsync(ReplyRunTests.task("t1", "a1", stops));
    await host.engine.cancelAsync(new MessageIdParams(id));
    host.messages.updateHeldAsync = () => Promise.reject(new RangeError("The disk is full."));
    await listener.onTaskEndedAsync(new TaskEnd("t1", BackgroundTaskStatus.Stopped));

    await host.engine.forgetAsync([chatId]);

    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException)).info.name);
  }

  @TestMethod
  public async keepsAnAnswerThatArrivesWhileAStopCancelsAnotherQuestionOfTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running)];
    host.adapter.afterDetails = async () => {
      for (const question of ["msg-1", "msg-2"])
        await ReplyRunTests.listenerOf(host).onQuestionsPostedAsync(new QuestionAsk(question, "request_user_input_async", ReplyRunTests.questions().questions));
    };
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const second = Listed.at(await host.approvals.listPendingAsync(id), 1);
    const updated = host.listener.count(EventName.ApprovalUpdated);
    const updatePending = host.approvals.updatePendingAsync.bind(host.approvals);
    host.approvals.updatePendingAsync = async approval => {
      if (approval.id !== second.id)
        await host.approvals.updateAsync(second.withDecision("answer", "t2"));
      return await updatePending(approval);
    };

    await host.engine.cancelAsync(new MessageIdParams(id));

    Assert.areEqual(ApprovalStatus.Approved, (await host.approvals.findAsync(second.id))?.status);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(id)).length);
    Assert.areEqual(updated + 1, host.listener.count(EventName.ApprovalUpdated));
  }

  @TestMethod
  public async keepsAReplyWhoseTurnEndedCancellableWhenItsSubAgentsStopIsRefusedAndTriesThatStopAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (status: SubAgentStatus): TurnDetail =>
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("a1", "Explore", "Explore", null, status, true).toJson(), "a1");
    const stops: string[] = [];
    host.adapter.extraDetails = [agent(SubAgentStatus.Running)];
    host.adapter.afterDetails = () => ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart("a1", "Explore", () => {
      stops.push("a1");
      return stops.length === 1 ? Promise.reject(new Error("still busy")) : Promise.resolve();
    }, "a1"));
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const id = Listed.at(sent.replies, 0).id;
    const listener = ReplyRunTests.listenerOf(host);

    const refused = await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException);
    const afterRefusal = ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id));
    await Assert.throwsAsync(() => listener.onApprovalRequested(ReplyRunTests.ask("after")), ServiceException);
    const listedAfterAsk = (await host.approvals.listPendingAsync(id)).length;
    await host.engine.cancelAsync(new MessageIdParams(id));
    await listener.onTaskEndedAsync(new TaskEnd("a1", BackgroundTaskStatus.Stopped));
    await listener.onDetailAsync(agent(SubAgentStatus.Stopped));

    Assert.areEqual(ErrorCode.ProviderError, refused.info.name);
    Assert.isTrue(refused.message.includes("still busy"));
    Assert.areEqual(SubAgentStatus.Running, afterRefusal);
    Assert.areEqual("a1,a1", stops.join());
    Assert.areEqual(0, listedAfterAsk);
    Assert.areEqual(0, (await host.approvals.listPendingAsync(id)).length);
    Assert.areEqual(SubAgentStatus.Stopped, ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)));
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(id)), ServiceException)).info.name);
  }

  @TestMethod
  public endsATaskWhoseEndArrivesWhileItsStartStillReadsTheMembershipAndReleasesTheReply(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, _, alice) => {
      const read = ReplyRunTests.holdMemberRead(host, false);
      host.adapter.afterDetails = async () => {
        const listener = ReplyRunTests.listenerOf(host);
        read.arm();
        const started = listener.onTaskStartedAsync(new TaskStart("server", "npm run dev", () => Promise.resolve()));
        await read.reached;
        const ended = listener.onTaskEndedAsync(new TaskEnd("server", BackgroundTaskStatus.Completed));
        read.release();
        await Promise.all([started, ended]);
      };

      const reply = await ReplyRunTests.replyAsync(host, alice);
      const asked = ReplyRunTests.listenerOf(host).onApprovalRequested(ReplyRunTests.ask("late"));
      void asked.catch(() => undefined);

      Assert.areEqual(`npm run dev ${BackgroundTaskStatus.Completed}`,
        (await host.tasks.listAsync(new ChatIdParams(reply.chatId))).map(t => `${t.command} ${t.status}`).join());
      Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
      await Assert.throwsAsync(() => asked, ServiceException);
    });
  }

  @TestMethod
  public stopsAndDropsATaskThatStartsAfterItsTeammateLeftAndReleasesTheReplyItKeptOpen(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, _, alice) => {
      const read = ReplyRunTests.holdMemberRead(host, true);
      const stops: string[] = [];
      const starts: Promise<void>[] = [];
      host.adapter.afterDetails = async () => {
        read.arm();
        starts.push(ReplyRunTests.listenerOf(host).onTaskStartedAsync(new TaskStart("server", "npm run dev", () => {
          stops.push("server");
          return Promise.resolve();
        })));
        await read.reached;
      };

      const reply = await ReplyRunTests.replyAsync(host, alice);
      const asked = ReplyRunTests.listenerOf(host).onApprovalRequested(ReplyRunTests.ask("late"));
      void asked.catch(() => undefined);
      const keptOpen = (await host.approvals.listPendingAsync(reply.id)).length;
      read.release();
      await Promise.all(starts);

      Assert.areEqual(1, keptOpen);
      Assert.areEqual("server", stops.join());
      Assert.areEqual(0, (await host.tasks.listAsync(new ChatIdParams(reply.chatId))).length);
      await Assert.throwsAsync(() => asked, ServiceException);
      Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    });
  }

  private static holdMemberRead(host: CoreHost, left: boolean): { readonly arm: () => void; readonly reached: Promise<void>; readonly release: () => void } {
    const find = host.chats.findMemberAsync.bind(host.chats);
    const reached = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    let armed = false;
    host.chats.findMemberAsync = async (params, transaction) => {
      if (!armed)
        return await find(params, transaction);
      armed = false;
      reached.resolve();
      await released.promise;
      return left ? null : await find(params, transaction);
    };
    return {
      arm: () => {
        armed = true;
      },
      reached: reached.promise,
      release: () => released.resolve()
    };
  }

  @TestMethod
  public async takesASteerOnlyWhileItsTurnOffersOneAndLogsASteerThatFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("steered-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null,
      null, []);
    await host.messages.insertAsync(reply);
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path, null,
      host.log);
    const steer = new TurnSteer("Look again", []);
    const seen: string[] = [];
    host.adapter.afterDetails = async () => {
      const before = await run.steer(steer);
      run.onSteerable(t => {
        seen.push(t.text);
        return Promise.resolve(true);
      });
      const taken = await run.steer(steer);
      const offered = run.isSteerable;
      run.onSteerable(() => Promise.reject(new Error("closed")));
      const failed = await run.steer(steer);
      run.onSteerable(() => Promise.resolve(false));
      const refused = await run.steer(steer);
      run.onSteerable(t => {
        seen.push(t.text);
        return Promise.resolve(true);
      });
      let isAllowed = true;
      const asked = run.steer(steer, () => isAllowed);
      isAllowed = false;
      const raised = await asked;
      run.onSteerable(null);
      const withdrawn = run.isSteerable;
      run.onSteerable(() => Promise.resolve(true));
      seen.push([before, taken, offered, failed, refused, raised, withdrawn, run.isSteerable].join("|"));
    };

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));
    const ended = run.isSteerable;
    run.onSteerable(() => Promise.resolve(true));

    Assert.areEqual(`Look again|${SteerOutcome.Refused}|${SteerOutcome.Accepted}|true|${SteerOutcome.Unknown}|${SteerOutcome.Refused}|${SteerOutcome.Refused}|false|true`, seen.join("|"));
    Assert.areEqual(`false|false|${SteerOutcome.Refused}`, [ended, run.isSteerable, await run.steer(steer)].join("|"));
    Assert.areEqual(JSON.stringify([Resources.formatSteerUnknown(reply.id, "Error")]), JSON.stringify(host.log.lines.filter(t => t.includes("steer"))));
  }

  @TestMethod
  public async holdsASteerItsTurnCannotTakeNowOrWhileItWaitsAndTellsWheneverTheReasonChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = new Message("held-reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, []);
    await host.messages.insertAsync(reply);
    const told: string[] = [];
    const run = new ReplyRun(reply, ReplyRunTests.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path, null,
      host.log, null, null, null, null, null, undefined, null, isHoldChanged => {
        told.push(`${String(run.steerHold)}:${isHoldChanged}`);
        return Promise.resolve();
      });
    const steer = new TurnSteer("Look again", []);
    const seen: SteerOutcome[] = [];
    host.adapter.afterDetails = async () => {
      run.onSteerable(null, SteerHold.Tool);
      seen.push(await run.steer(steer));
      run.onSteerable(null, SteerHold.Tool);
      run.onSteerable(() => Promise.resolve(SteerOutcome.Held));
      seen.push(await run.steer(steer));
      run.onSteerable(() => Promise.resolve(true));
      const asked = run.steer(steer);
      run.onSteerable(null, SteerHold.Question);
      seen.push(await asked);
      run.onSteerable(() => Promise.resolve(true));
      const ended = run.steer(steer);
      run.onSteerable(null);
      seen.push(await ended);
      run.onSteerable(() => Promise.resolve(true));
      const passed = run.steer(steer);
      let waits = true;
      run.followWait(() => waits);
      seen.push(await passed);
      told.push(String(run.isSteerable));
      run.onSteerable(null, SteerHold.Tool);
      waits = false;
      await run.startAgainAsync("t");
    };

    await run.executeAsync(host.adapter, new TurnRequest(null, project.rootPath, "fixture", ReplyRunTests.requested, null));

    Assert.areEqual([SteerOutcome.Held, SteerOutcome.Held, SteerOutcome.Held, SteerOutcome.Refused, SteerOutcome.Held].join(), seen.join());
    Assert.areEqual("Tool:true,null:true,null:false,Question:true,null:true,null:false,false,null:true,Tool:true", told.join());
    Assert.isNull(run.steerHold);
    Assert.areEqual(SteerOutcome.Refused, await run.steer(steer));
  }

  @TestMethod
  public storesTheSizeAPictureShowsAtBesideItsPathInTheStepItIsSavedWith(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d", "hex"), Buffer.from("IHDR", "latin1"), Buffer.from("00000280000001e00806000000", "hex"),
        Buffer.alloc(4), Buffer.from("00000009", "hex"), Buffer.from("pHYs", "latin1"), Buffer.from("000016250000162501", "hex"), Buffer.alloc(4)]).toString("base64");
      const shot = { servedTool: "browser_screenshot", servedInput: {} };
      const drawn = { itemType: "imageGeneration", mediaType: "image/png", savedPath: null };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Generated image", { ...drawn, imageData: png }, null),
        new TurnDetail(DetailKind.Note, "Generated image", { ...drawn, imageData: ReplyRunTests.png }, null),
        new TurnDetail(DetailKind.Note, "Screenshot", shot, "s1"),
        () => tools.records[0]?.(new ToolCallRecord("browser_screenshot", {}, { page: ReplyRunTests.cart }, { data: png, mediaType: "image/png" })),
        new TurnDetail(DetailKind.Note, "Screenshot", shot, "s1")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      const pathOf = (sequence: number): string => join(host.directory.path, "images", `${reply.id}-${sequence}.png`);
      const size = { shownWidth: 320, shownHeight: 240 };
      Assert.areEqual(JSON.stringify([
        { ...drawn, imageData: null, storedPath: pathOf(0), ...size },
        { ...drawn, imageData: null, storedPath: pathOf(1) },
        { ...shot, page: ReplyRunTests.cart, storedPath: pathOf(2), ...size }
      ]).toLowerCase(), JSON.stringify(ReplyRunTests.notesOf(reply)).toLowerCase());
    });
  }

  @TestMethod
  public addsEachRecordToTheFirstStepOfItsCallStoresItsImageAndKeepsItWhenTheStepIsReportedAgain(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const click = { servedTool: "browser_click", servedInput: { ref: "e5", element: "Pay" } };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Click Pay", click, "c1"),
        new TurnDetail(DetailKind.Note, "Click Pay", click, "c2"),
        () => tools.records[0]?.(new ToolCallRecord("browser_click", { element: "Pay", ref: "e5" }, { page: ReplyRunTests.cart },
          { data: ReplyRunTests.png, mediaType: "image/png" })),
        new TurnDetail(DetailKind.Note, "Click Pay", { ...click, status: "completed" }, "c1"),
        () => tools.records[0]?.(new ToolCallRecord("browser_click", { ref: "e5", element: "Pay" }, { page: ReplyRunTests.paid }, null,
          { id: "request-1", risk: "Medium", decision: "AllowedOnce", isRemembered: false }))
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);
      const stored = join(host.directory.path, "images", `${reply.id}-0.png`);

      Assert.areEqual(JSON.stringify([
        { ...click, status: "completed", page: ReplyRunTests.cart, storedPath: stored },
        { ...click, page: ReplyRunTests.paid, permission: { risk: "Medium", decision: "AllowedOnce", isRemembered: false, isAsked: false } }
      ]).toLowerCase(), JSON.stringify(ReplyRunTests.notesOf(reply)).toLowerCase());
      Assert.areEqual(ReplyRunTests.png, readFileSync(stored).toString("base64"));
      Assert.areEqual(JSON.stringify([`${reply.id}-0.png`]), JSON.stringify(readdirSync(join(host.directory.path, "images"))));
    });
  }

  @TestMethod
  public storesTypedTextMaskedFromItsFirstReportUntilARecordSaysItsFieldIsntSecretAndKeepsItMaskedWhenNoRecordComes(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const secret = { servedTool: "browser_type", servedInput: { ref: "e9", text: "hunter2" } };
      const plain = { servedTool: "browser_type", servedInput: { ref: "e3", text: "Ada" } };
      const unrecorded = { tool: "mcp__teamrun__browser_type", input: { ref: "e5", text: "Grace" }, servedTool: "browser_type",
        servedInput: { ref: "e5", text: "Grace" } };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Type hunter2", secret, "t1"),
        () => tools.records[0]?.(new ToolCallRecord("browser_type", { ref: "e9", text: "hunter2" }, { element: { name: "Password", isSecret: true } })),
        new TurnDetail(DetailKind.Note, "Typed hunter2", { ...secret, status: "completed" }, "t1"),
        new TurnDetail(DetailKind.Note, "Type Ada", plain, "t2"),
        () => tools.records[0]?.(new ToolCallRecord("browser_type", { ref: "e3", text: "Ada" }, { element: { name: "Name", isSecret: false } })),
        new TurnDetail(DetailKind.Note, "Type Grace", unrecorded, "t3")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);
      const masked = { servedTool: "browser_type", servedInput: { ref: "e9", text: Resources.maskedSecret } };

      Assert.areEqual(JSON.stringify([
        [`Typed ${Resources.maskedSecret}`, { ...masked, status: "completed", element: { name: "Password", isSecret: true } }],
        ["Type Ada", { ...plain, element: { name: "Name", isSecret: false } }],
        [`Type ${Resources.maskedSecret}`, { tool: "mcp__teamrun__browser_type", input: { ref: "e5", text: Resources.maskedSecret }, servedTool: "browser_type",
          servedInput: { ref: "e5", text: Resources.maskedSecret } }]
      ]), JSON.stringify(reply.details.filter(t => t.kind === DetailKind.Note).map(t => [t.text, t.payload])));
      const stored = JSON.stringify((await host.messages.findAsync(reply.id))?.toJson());
      const published = host.listener.events.filter(t => t.name === EventName.DetailAppended || t.name === EventName.DetailUpdated).map(t => t.payload);
      Assert.areEqual(JSON.stringify([false, false, false, true]),
        JSON.stringify([stored.includes("hunter2"), stored.includes("Grace"), JSON.stringify(published).includes("Grace"), stored.includes("Ada")]));
      const ada = published.map(t => JSON.stringify(t)).filter(t => t.includes("\"e3\""));
      Assert.isFalse(JSON.stringify(published).includes("hunter2"));
      Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([ada[0]?.includes("Ada"), ada.at(-1)?.includes("Ada")]));
    });
  }

  @TestMethod
  public pairsAStepByTheTextItTypedAndShowsThatTextOnlyOnceItsRecordSaysItsFieldIsntSecret(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const typedInto = (reference: string): JsonObject => ({ input: { reference, text: Resources.maskedSecret }, servedTool: "browser_type",
        servedInput: { reference, text: Resources.maskedSecret } });
      const recordOf = (reference: string, text: string, isSecret: boolean): ToolCallRecord =>
        new ToolCallRecord("browser_type", { reference, text }, { element: { name: "Field", isSecret } });
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Type", { tool: "browser_type", output: "The call failed." }, "t0"),
        new TurnDetail(DetailKind.Note, "Type", { ...typedInto("e1"), output: "Typed pw into pwd" }, "t1", null, "pw"),
        new TurnDetail(DetailKind.Note, "Type", { ...typedInto("e2"), output: "Typed Ada" }, "t2", null, "Ada"),
        new TurnDetail(DetailKind.Note, "Type", { ...typedInto("e3"), output: "Typed Eve" }, "t3", null, "Eve"),
        () => tools.records[0]?.(recordOf("e2", "Ada", false)),
        () => tools.records[0]?.(recordOf("e1", "pw", true)),
        new TurnDetail(DetailKind.Note, "Type", { ...typedInto("e1"), output: "Typed pw into pwd again" }, "t1", null, "pw")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      const mask = Resources.maskedSecret;
      Assert.areEqual(JSON.stringify([
        { tool: "browser_type", output: "The call failed." },
        { ...typedInto("e1"), output: `Typed ${mask} into ${mask}d again`, element: { name: "Field", isSecret: true } },
        { input: { reference: "e2", text: "Ada" }, servedTool: "browser_type", servedInput: { reference: "e2", text: "Ada" }, output: "Typed Ada",
          element: { name: "Field", isSecret: false } },
        { ...typedInto("e3"), output: `Typed ${mask}` }
      ]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public keepsARecordWhoseStepHasntComeForItAndPairsAStepThatKeptNoInputByItsTool(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      host.adapter.steps = [
        () => tools.records[0]?.(new ToolCallRecord("browser_screenshot", { type: "png" }, { page: ReplyRunTests.cart },
          { data: ReplyRunTests.png, mediaType: "image/tiff" })),
        () => tools.records[0]?.(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.paid })),
        new TurnDetail(DetailKind.Note, "Plain", "plain", "p1"),
        new TurnDetail(DetailKind.Note, "Screenshot", { servedTool: "browser_screenshot" }, "s1"),
        new TurnDetail(DetailKind.Note, "Console", { servedTool: "browser_console", servedInput: {} }, "k1")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([
        "plain",
        { servedTool: "browser_screenshot", page: ReplyRunTests.cart },
        { servedTool: "browser_console", servedInput: {}, page: ReplyRunTests.paid }
      ]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  @TestData("Pi")
  @TestData("Model server")
  public addsTheRecordToTheOneStepThatProviderStoresOfItsCall(provider: string): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const element = { role: "button", name: "Pay", isSecret: false };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "browser_click", RecordedClicks.started(provider), "c1"),
        () => tools.records[0]?.(new ToolCallRecord("browser_click", RecordedClicks.input, { page: ReplyRunTests.cart, element }, null,
          new ToolCallPermission("request-1", "Low", "AllowedOnce", false))),
        new TurnDetail(DetailKind.Note, "browser_click", RecordedClicks.ended(provider), "c1")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([{ ...RecordedClicks.ended(provider), page: ReplyRunTests.cart, element,
        permission: { risk: "Low", decision: "AllowedOnce", isRemembered: false, isAsked: false } }]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public givesNoRecordToADeniedStepOfTheSameCall(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const click = { servedTool: "browser_click", servedInput: { ref: "e5" } };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Click Pay", click, "c1"),
        new TurnDetail(DetailKind.Note, "Click Pay", { ...click, denied: true }, "c1"),
        new TurnDetail(DetailKind.Note, "Click Pay", click, "c2"),
        () => tools.records[0]?.(new ToolCallRecord("browser_click", { ref: "e5" }, { page: ReplyRunTests.cart }))
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([{ ...click, denied: true }, { ...click, page: ReplyRunTests.cart }]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public givesNoRecordToACallWhoseSeparateResultSaysItWasDenied(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const click = (toolUseId: string): JsonObject => ({ toolUseId, servedTool: "browser_click", servedInput: { ref: "e5" } });
      const denial = { toolUseId: "tu-1", isError: true, denied: true };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Click Pay", click("tu-1"), "c1"),
        new TurnDetail(DetailKind.Note, "Denied by the TeamRun user.", denial, "r1"),
        new TurnDetail(DetailKind.Note, "Click Pay", click("tu-2"), "c2"),
        () => tools.records[0]?.(new ToolCallRecord("browser_click", { ref: "e5" }, { page: ReplyRunTests.cart }))
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([click("tu-1"), denial, { ...click("tu-2"), page: ReplyRunTests.cart }]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public keepsARecordThatComesBeforeItsStepFromADeniedStepOfTheSameCall(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const click = { servedTool: "browser_click", servedInput: { ref: "e5" } };
      host.adapter.steps = [
        () => tools.records[0]?.(new ToolCallRecord("browser_click", { ref: "e5" }, { page: ReplyRunTests.cart })),
        new TurnDetail(DetailKind.Note, "Click Pay", { ...click, denied: true }, "c1"),
        new TurnDetail(DetailKind.Note, "Click Pay", click, "c2")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([{ ...click, denied: true }, { ...click, page: ReplyRunTests.cart }]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public passesARecordOnWhenItsStepTurnsOutToBeDenied(isOnItsOwnStep: boolean): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const type = (toolUseId: string, text: string): JsonObject => ({ toolUseId, servedTool: "browser_type", servedInput: { ref: "e5", text } });
      const fields = { page: ReplyRunTests.cart, element: { name: "Name", isSecret: false } };
      const denial = isOnItsOwnStep ? { ...type("tu-1", "Ada"), denied: true } : { toolUseId: "tu-1", isError: true, denied: true };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Type Ada", type("tu-1", "Ada"), "c1"),
        new TurnDetail(DetailKind.Note, "Type Ada", type("tu-2", "Ada"), "c2"),
        () => ReplyRunTests.recordAsync(host, tools, new ToolCallRecord("browser_type", { ref: "e5", text: "Ada" }, fields)),
        new TurnDetail(DetailKind.Note, "Denied", denial, isOnItsOwnStep ? "c1" : "r1")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      const masked = type("tu-1", "••••••••");
      const ran = { ...type("tu-2", "Ada"), ...fields };
      Assert.areEqual(JSON.stringify(isOnItsOwnStep ? [{ ...masked, denied: true }, ran] : [masked, ran, denial]),
        JSON.stringify(ReplyRunTests.notesOf(reply)));
      const denied = reply.details.find(t => JSON.stringify(t.payload).includes("tu-1"));
      Assert.areEqual(isOnItsOwnStep ? "Denied" : "Type ••••••••", denied?.text);
    });
  }

  @TestMethod
  public passesThePagesRecordOnAlsoWhenTheProviderHidTheTypedTextInBothSteps(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const type = (toolUseId: string, text: string): JsonObject => ({ toolUseId, servedTool: "browser_type", servedInput: { reference: "e5", text } });
      const fields = { page: ReplyRunTests.cart, element: { name: "Name", isSecret: false } };
      const denied = { ...type("tu-1", "••••••••"), denied: true };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "browser_type", type("tu-1", "••••••••"), "c1", null, "Ada"),
        new TurnDetail(DetailKind.Note, "browser_type", type("tu-2", "••••••••"), "c2", null, "Ada"),
        () => ReplyRunTests.recordAsync(host, tools, new ToolCallRecord("browser_type", { reference: "e5", text: "Ada" }, fields)),
        new TurnDetail(DetailKind.Note, "browser_type", denied, "c1", null, "Ada")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([denied, { ...type("tu-2", "Ada"), ...fields }]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public movesTheLaterRecordsAlongInOrderWhenTheFirstOfThreeSameCallsIsDeniedLate(hasWaitingRecord: boolean): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const shot = { servedTool: "browser_screenshot", servedInput: { type: "png" } };
      const other = { servedTool: "browser_screenshot", servedInput: { type: "jpeg" } };
      const record = (page: JsonObject, decision: string): ToolCallRecord => new ToolCallRecord("browser_screenshot", { type: "png" }, { page },
        { data: ReplyRunTests.png, mediaType: "image/png" }, { id: decision, risk: "Medium", decision, isRemembered: false });
      const last = { url: "https://shop.test/done", title: "Done" };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Take A", shot, "a"),
        new TurnDetail(DetailKind.Note, "Take another kind", other, "x"),
        new TurnDetail(DetailKind.Note, "Take B", shot, "b"),
        new TurnDetail(DetailKind.Note, "Take C", shot, "c"),
        () => ReplyRunTests.recordAsync(host, tools, record(ReplyRunTests.cart, "AllowedOnce")),
        () => ReplyRunTests.recordAsync(host, tools, record(ReplyRunTests.paid, "AllowedAlways")),
        ...hasWaitingRecord ? [(): Promise<void> => ReplyRunTests.recordAsync(host, tools, record(last, "AllowedOnce")),
          (): Promise<void> => {
            tools.records[0]?.(record(last, "Expired"));
            return new Promise<void>(resolve => setImmediate(resolve));
          }] : [],
        new TurnDetail(DetailKind.Note, "Take A", { ...shot, denied: true }, "a"),
        new TurnDetail(DetailKind.Note, "Take D", shot, "d"),
        new TurnDetail(DetailKind.Note, "Take E", shot, "e")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      const ran = (page: JsonObject, decision: string, sequence: number): JsonObject => ({ ...shot, page,
        storedPath: join(host.directory.path, "images", `${reply.id}-${sequence}.png`),
        permission: { risk: "Medium", decision, isRemembered: false, isAsked: false } });
      const records = [ran(ReplyRunTests.cart, "AllowedOnce", 0), ran(ReplyRunTests.paid, "AllowedAlways", 2),
        ...hasWaitingRecord ? [ran(last, "AllowedOnce", 3), ran(last, "Expired", 5)] : [shot, shot]];
      Assert.areEqual(JSON.stringify([{ ...shot, denied: true }, other, ...records]).toLowerCase(), JSON.stringify(ReplyRunTests.notesOf(reply)).toLowerCase());
    });
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public storesAndPublishesALateDenialOnlyAfterItsStepLostTheRecordOfTheOtherCall(isOnItsOwnStep: boolean): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const type = (toolUseId: string): JsonObject => ({ toolUseId, servedTool: "browser_type", servedInput: { ref: "e5", text: "Ada" } });
      const fields = { page: ReplyRunTests.cart, element: { name: "Name", isSecret: false } };
      const writes: string[] = [];
      const update = host.messages.updateAsync.bind(host.messages);
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Type Ada", type("tu-1"), "c1"),
        new TurnDetail(DetailKind.Note, "Type Ada", type("tu-2"), "c2"),
        (): Promise<void> => ReplyRunTests.recordAsync(host, tools, new ToolCallRecord("browser_type", { ref: "e5", text: "Ada" }, fields)),
        (): void => {
          host.listener.events.length = 0;
          host.messages.updateAsync = (message, transaction): Promise<void> => {
            writes.push(JSON.stringify(ReplyRunTests.notesOf(message)));
            return update(message, transaction);
          };
        },
        new TurnDetail(DetailKind.Note, "Denied", isOnItsOwnStep ? { ...type("tu-1"), denied: true } : { toolUseId: "tu-1", isError: true, denied: true },
          isOnItsOwnStep ? "c1" : "r1")
      ];

      await ReplyRunTests.replyAsync(host, alice);

      const masked = { ...type("tu-1"), servedInput: { ref: "e5", text: "••••••••" } };
      const second = { ...type("tu-2"), servedInput: { ref: "e5", text: "••••••••" } };
      const ran = { ...type("tu-2"), ...fields };
      const denial = { toolUseId: "tu-1", isError: true, denied: true };
      const first = isOnItsOwnStep ? { ...masked, denied: true } : masked;
      const expected = [[first, second], [first, ran], ...isOnItsOwnStep ? [] : [[first, ran, denial]]].map(t => JSON.stringify(t));
      Assert.areEqual(expected.join("\n"), [...new Set(writes)].join("\n"));
      const published = host.listener.events.filter(t => t.name === EventName.DetailAppended || t.name === EventName.DetailUpdated)
        .map(t => JSON.stringify(t.payload)).filter(t => t.includes(`"kind":"${DetailKind.Note}"`));
      Assert.areEqual(JSON.stringify(isOnItsOwnStep ? [false, true] : [false, true, false]),
        JSON.stringify(published.map(t => t.includes(ReplyRunTests.cart.url))));
    });
  }

  @TestMethod
  public movesAScreenshotsFileToTheStepThatRanWithoutWritingItAgain(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const shot = { servedTool: "browser_screenshot", servedInput: { type: "png" } };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Take it", shot, "c1"),
        new TurnDetail(DetailKind.Note, "Take it", shot, "c2"),
        () => ReplyRunTests.recordAsync(host, tools, new ToolCallRecord("browser_screenshot", { type: "png" }, { page: ReplyRunTests.cart },
          { data: ReplyRunTests.png, mediaType: "image/png" })),
        new TurnDetail(DetailKind.Note, "Take it", { ...shot, denied: true }, "c1")
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);
      const stored = join(host.directory.path, "images", `${reply.id}-0.png`);

      Assert.areEqual(JSON.stringify([{ ...shot, denied: true }, { ...shot, page: ReplyRunTests.cart, storedPath: stored }]).toLowerCase(),
        JSON.stringify(ReplyRunTests.notesOf(reply)).toLowerCase());
      Assert.areEqual(JSON.stringify([`${reply.id}-0.png`]), JSON.stringify(readdirSync(join(host.directory.path, "images"))));
      Assert.areEqual(ReplyRunTests.png, readFileSync(stored).toString("base64"));
    });
  }

  @TestMethod
  public marksARecordsPermissionAsAskedOnlyWhenTheReplyShowedACardForIt(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const click = (element: string): { servedTool: string; servedInput: { element: string } } => ({ servedTool: "browser_click", servedInput: { element } });
      const record = (element: string, id: string): ToolCallRecord =>
        new ToolCallRecord("browser_click", { element }, {}, null, new ToolCallPermission(id, "Low", "AllowedOnce", false));
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Click Search", click("Search"), "c1"),
        new TurnDetail(DetailKind.Note, "Click Next", click("Next"), "c2"),
        async () => {
          const created = host.listener.next(EventName.ApprovalCreated);
          const asking = host.engine.askPermissionAsync("session-1", "browser",
            new PermissionAsk("browser.click", "Click Search", { module: "browser", subject: null, risk: "Low", details: [] }, false, null, null, "request-1"),
            new AbortController().signal);
          await created;
          const pending = (await host.approvals.listAsync(new ChatIdParams(tools.openings[0]?.chatId ?? ""))).find(t => t.status === ApprovalStatus.Pending);
          await host.engine.decideAsync(new ApprovalDecideParams(pending?.id ?? "", "allowOnce"));
          await asking;
          tools.records[0]?.(record("Search", "request-1"));
          tools.records[0]?.(record("Next", "request-2"));
        }
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.areEqual(JSON.stringify([
        { ...click("Search"), permission: { risk: "Low", decision: "AllowedOnce", isRemembered: false, isAsked: true } },
        { ...click("Next"), permission: { risk: "Low", decision: "AllowedOnce", isRemembered: false, isAsked: false } }
      ]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public storesTheRecordsAfterOneThatFailedToStoreAndCompletesTheTurn(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      const update = host.messages.updateAsync.bind(host.messages);
      let failed = false;
      host.messages.updateAsync = (message, transaction) => {
        if (!failed && JSON.stringify(message.details).includes(JSON.stringify(ReplyRunTests.cart))) {
          failed = true;
          return Promise.reject(new Error("disk full"));
        }
        return update(message, transaction);
      };
      host.adapter.steps = [
        new TurnDetail(DetailKind.Note, "Console", { servedTool: "browser_console", servedInput: {} }, "k1"),
        new TurnDetail(DetailKind.Note, "Screenshot", { servedTool: "browser_screenshot", servedInput: {} }, "s1"),
        () => {
          tools.records[0]?.(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.cart }));
          tools.records[0]?.(new ToolCallRecord("browser_screenshot", {}, { page: ReplyRunTests.paid }));
        }
      ];

      const reply = await ReplyRunTests.replyAsync(host, alice);

      Assert.isTrue(failed);
      Assert.areEqual(MessageStatus.Completed, reply.status);
      Assert.areEqual(JSON.stringify([
        { servedTool: "browser_console", servedInput: {}, page: ReplyRunTests.cart },
        { servedTool: "browser_screenshot", servedInput: {}, page: ReplyRunTests.paid }
      ]), JSON.stringify(ReplyRunTests.notesOf(reply)));
    });
  }

  @TestMethod
  public dropsARecordThatComesAfterTheReplyEnded(): Promise<void> {
    return ReplyRunTests.runAsync(async (host, tools, alice) => {
      host.adapter.steps = [new TurnDetail(DetailKind.Note, "Console", { servedTool: "browser_console", servedInput: {} }, "k1")];

      const before = await ReplyRunTests.replyAsync(host, alice);
      tools.records[0]?.(new ToolCallRecord("browser_console", {}, { page: ReplyRunTests.cart }));

      Assert.areEqual(JSON.stringify([{ servedTool: "browser_console", servedInput: {} }]), JSON.stringify(ReplyRunTests.notesOf(await host.messages.findAsync(before.id))));
    });
  }

  @TestMethod
  public async givesATurnTheSharedServersItsTeammateGetsAsItsProviderAnswersForTheTurnsFolderAndNotesThoseLeftOutBeforeTheProvidersDetails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked: string[] = [];
    host.adapter.sharedServerUnavailable = (server, provider, folder) => {
      asked.push(`${server.name} ${provider.id} ${folder}`);
      return null;
    };
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    for (const [name, variable] of [["search", "SEARCH_KEY"], ["unset", "UNSET_KEY"]] as const) {
      const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition(name, SharedMcpTransport.Stdio, "npx", [], [variable], null, [], null));
      await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    }
    host.environment["SEARCH_KEY"] = "set";

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("search", host.adapter.requests.map(t => t.sharedServers.map(u => u.name).join(",")).join(";"));
    Assert.areEqual(["search", "unset"].map(t => `${t} ${provider.id} ${host.adapter.requests[0]?.workingDirectory}`).join(";"), asked.join(";"));
    const reply = (await host.messages.listOutlinesAsync(chat.id, null)).at(-1);
    Assert.isDefined(reply);
    const message = await host.messages.findAsync(reply.id);
    Assert.isNotNull(message);
    const details = message.details;
    Assert.areEqual(DetailKind.Note, details[0]?.kind);
    Assert.areEqual(Resources.formatSharedMcpServerLeftOut("unset", Resources.formatSharedMcpVariableUnset("UNSET_KEY")), details[0]?.text);
    Assert.areEqual(JSON.stringify({ source: Resources.sharedMcpServersSource }), JSON.stringify(details[0]?.payload));
    Assert.areNotEqual(DetailKind.Note, details[1]?.kind);
  }

  @TestMethod
  public async givesATurnAndItsHelperTheSavedValuesOfTheirSharedServersAndNotesAMissingSecretWithoutAnyValue(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    host.adapter.savedSecretsUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const value = "saved-value-7f3c9a1e";
    const references = ["teamrun.mcpSecret0123456789abcdef0123456789abcdef", "teamrun.mcpSecretfedcba9876543210fedcba9876543210"] as const;
    for (const [name, variable, reference] of [["search", "GITHUB_TOKEN", references[0]], ["docs", "DOCS_KEY", references[1]]] as const) {
      const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition(name, SharedMcpTransport.Stdio, "npx", [], [variable], null, [], null));
      await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
      await host.sharedServers.setSecretAsync(new SharedMcpSecretSetParams(server.id, variable, reference));
    }
    host.secrets.values.set(references[0], value);
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Write the fix", "Fix it."));
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
      }
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    for (const request of host.adapter.requests) {
      Assert.areEqual("search", request.sharedServers.map(t => t.name).join(","));
      Assert.areEqual(value, request.sharedValues.valueOf("search", "GITHUB_TOKEN"));
      Assert.isFalse(JSON.stringify(request).includes(value));
    }
    const reply = (await host.messages.listOutlinesAsync(chat.id, null)).at(-1);
    Assert.isDefined(reply);
    const message = await host.messages.findAsync(reply.id);
    Assert.isNotNull(message);
    const details = message.details;
    Assert.areEqual(Resources.formatSharedMcpServerLeftOut("docs", Resources.formatSharedMcpSecretMissing("DOCS_KEY")), details[0]?.text);
    Assert.isFalse(JSON.stringify([details, host.log.lines]).includes(value));
  }

  @TestMethod
  public async notesEachSharedServerFailureOfEachProviderOncePerChatAcrossItsTurnsUntilTheChatIsForgotten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, home] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Home")];
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, work.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, home.id, Harness.Provider, null, null));
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const failure = (provider: Provider, kind: SharedMcpFailureKind): SharedMcpFailure => new SharedMcpFailure(provider.id, provider.label, "docs", kind);
    let kinds = [SharedMcpFailureKind.SignIn, SharedMcpFailureKind.SignIn];
    host.adapter.afterDetails = async () => {
      const provider = host.adapter.requests.at(-1)?.provider ?? null;
      if (!Object.isNull(provider))
        for (const kind of kinds)
          await host.adapter.lastListener?.onSharedServerFailedAsync(failure(provider, kind));
    };
    const notesOfAsync = async (chatId: string): Promise<string[]> => (await Promise.all((await host.messages.listOutlinesAsync(chatId, null))
      .filter(t => t.author === MessageAuthor.Provider).map(t => host.messages.findAsync(t.id))))
      .map(t => (t?.details ?? []).filter(u => u.kind === DetailKind.Note).map(u => `${u.text}|${JSON.stringify(u.payload)}`).join(";"));
    const send = async (chatId: string, teammate: Teammate): Promise<void> => {
      await host.engine.sendAsync(new MessageSendParams(chatId, `@${teammate.name} look`, null, null, [], [teammate.id]));
      await host.engine.waitForIdle();
    };

    await send(first.id, alice);
    await send(first.id, bob);
    kinds = [SharedMcpFailureKind.SignIn, SharedMcpFailureKind.Connection];
    await send(first.id, alice);
    await send(second.id, alice);
    await host.engine.forgetAsync([first.id]);
    await send(first.id, alice);

    const note = (provider: Provider, kind: SharedMcpFailureKind): string =>
      `${Resources.formatSharedMcpServerFailed(failure(provider, kind))}|${JSON.stringify({ source: Resources.sharedMcpServersSource })}`;
    const both = [note(work, SharedMcpFailureKind.SignIn), note(work, SharedMcpFailureKind.Connection)].join(";");
    Assert.areEqual(JSON.stringify([note(work, SharedMcpFailureKind.SignIn), note(home, SharedMcpFailureKind.SignIn),
      note(work, SharedMcpFailureKind.Connection), both]), JSON.stringify(await notesOfAsync(first.id)));
    Assert.areEqual(JSON.stringify([both]), JSON.stringify(await notesOfAsync(second.id)));
    Assert.areEqual(JSON.stringify([
      "The provider \"Work\" couldn't connect to the shared MCP server docs, so its tools aren't in this chat.",
      "The shared MCP server docs needs a sign-in in the provider \"Home\", so its tools aren't in this chat.",
      "The provider \"Home\" blocked the shared MCP server docs, so its tools aren't in this chat: not in allowed_mcp_servers"
    ]), JSON.stringify([Resources.formatSharedMcpServerFailed(failure(work, SharedMcpFailureKind.Connection)),
      Resources.formatSharedMcpServerFailed(failure(home, SharedMcpFailureKind.SignIn)),
      Resources.formatSharedMcpServerFailed(new SharedMcpFailure(home.id, home.label, "docs", SharedMcpFailureKind.Blocked, "not in allowed_mcp_servers"))]));
  }

  @TestMethod
  public async notesOncePerChatThatAProviderInAnUntrustedFolderLeftOutTeamRunsTools(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Gemini");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const untrusted = new SharedMcpFailure(provider.id, provider.label, "teamrun", SharedMcpFailureKind.Untrusted, "Trust the folder first.");
    host.adapter.afterDetails = () => host.adapter.lastListener?.onSharedServerFailedAsync(untrusted);
    const notesOfAsync = async (chatId: string): Promise<string[]> => (await Promise.all((await host.messages.listOutlinesAsync(chatId, null))
      .filter(t => t.author === MessageAuthor.Provider).map(t => host.messages.findAsync(t.id))))
      .map(t => (t?.details ?? []).filter(u => u.kind === DetailKind.Note).map(u => u.text).join(";"));
    const send = async (chatId: string): Promise<void> => {
      await host.engine.sendAsync(new MessageSendParams(chatId, `@${alice.name} look`, null, null, [], [alice.id]));
      await host.engine.waitForIdle();
    };

    await send(first.id);
    await send(first.id);
    await send(first.id);
    await send(second.id);

    const note = "The provider \"Gemini\" connected none of this chat's MCP servers, so TeamRun's tools aren't in this chat: Trust the folder first.";
    Assert.areEqual(note, Resources.formatSharedMcpServerFailed(untrusted));
    Assert.areEqual("TeamRun's tools aren't in this chat with the provider \"Gemini\": Check its settings.", Resources.formatSharedMcpServerFailed(
      new SharedMcpFailure(provider.id, provider.label, "teamrun", SharedMcpFailureKind.Unlisted, "Check its settings.")));
    Assert.areEqual(JSON.stringify([note, "", ""]), JSON.stringify(await notesOfAsync(first.id)));
    Assert.areEqual(JSON.stringify([note]), JSON.stringify(await notesOfAsync(second.id)));
  }

  @TestMethod
  public async letsATurnsAccountLookupAskItsChatBeforeSigningInWithAnotherGitHubAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    host.adapter.savedSecretsUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const server = await host.sharedServers.createAsync(SharedMcpServerDefinition.gitHub);
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([host.adapter.requests[0]?.workingDirectory]), JSON.stringify(host.accounts.directories));
    Assert.areEqual(1, host.accounts.consents.length);
    Assert.isTrue(host.accounts.consents[0] instanceof ChatAccountConsent);
  }

  @TestMethod
  public async givesNoSharedServersToATurnOfAnEngineBuiltWithoutThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);

    await engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, host.adapter.requests[0]?.sharedServers.length);
  }

  @TestMethod
  public async listsInChangesAndActivityWhatATurnDidInTheChatsFolderAndNotesACommandRunOutsideIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    const outside = parse(folder).root;
    host.adapter.writeFiles = { "notes.md": "first\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "ls", { command: "ls", cwd: outside }, null),
      new TurnDetail(DetailKind.Command, "pwd", { command: "pwd", cwd: folder }, null)];

    const result = await host.engine.sendAsync(await ReplyRunTests.paramsAsync(host, chat.id, "Write notes"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);
    Assert.isNotNull(reply);
    const edits = new FileChangeReader().editsOf(reply);
    const pageAsync = async (panel: ReplyPanel): Promise<string> => (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), panel)).replies.map(t => t.preview.id).join();

    Assert.areEqual("notes.md:add", edits.map(t => `${relative(folder, t.path)}:${t.kind}`).join());
    Assert.areEqual(Resources.formatCommandsOutsideFolders(outside), reply.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(`${reply.id} ${reply.id}`, `${await pageAsync(ReplyPanel.Changes)} ${await pageAsync(ReplyPanel.Activity)}`);
  }

  private static async checkpointRunAsync(host: CoreHost, chatId: string, id: string, sequence: number, module: ReplyCheckpoints | null,
    folder: WorkFolder | null): Promise<{ run: ReplyRun; active: ActiveRun }> {
    const reply = new Message(id, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Pending, [], ReplyRunTests.provenance, "t", null, null, [],
      "alice", "Alice");
    await host.messages.insertAsync(reply);
    const active = new ActiveRun(reply.id);
    return { run: new ReplyRun(reply, ReplyRunTests.provenance, active, host.messages, host.approvals, host.events, host.directory.path, null, null, null, null,
      null, module, folder), active };
  }

  private static checkpointEvents(host: CoreHost): readonly string[] {
    return host.listener.events.filter(t => t.name === EventName.ReplyCheckpointStarted || t.name === EventName.ReplyCheckpointEnded)
      .map(t => `${t.name}:${MessageIdParams.fromJson(t.payload).messageId}`);
  }

  private static async planWithHelperAsync(host: CoreHost): Promise<Message> {
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.adapter.extraDetails = [ReplyRunTests.helper(SubAgentStatus.Running),
      new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), "plan-text")];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Tidy", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.extraDetails = [];
    return Listed.at(sent.replies, 0);
  }

  private static listenerOf(host: CoreHost): ITurnListener {
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    return listener;
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const found = await host.messages.findAsync(id);
    Assert.isNotNull(found);
    return found;
  }

  private static async pendingAsync(host: CoreHost, replyId: string, summary: string): Promise<Approval> {
    const found = (await host.approvals.listPendingAsync(replyId)).find(t => t.summary === summary);
    Assert.isDefined(found);
    return found;
  }

  private static async followedAsync(host: CoreHost, helpers: readonly TurnDetail[]): Promise<FollowedReply> {
    const chat = await host.createChatAsync();
    host.adapter.extraDetails = [...helpers];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "run", null, null),
      ReplyRunTests.requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    return new FollowedReply(chat.id, Listed.at(sent.replies, 0).id, ReplyRunTests.listenerOf(host));
  }

  private static async watchAsync(host: CoreHost, chatId: string, sourceMessageId: string, watchedChatId: string, watchedId: string): Promise<void> {
    const json = { id: "w1", kind: "Reply", chatId, sourceMessageId, watchedChatId, watchedIds: [watchedId], state: "Waiting", text: null, hop: null, createdAt: "t",
      turns: null, quiet: false };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES ('w1', ?, 'Waiting', ?, 't')",
      [chatId, JSON.stringify(json)]));
  }

  private static async wakeStateAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes"))).map(t => t.readString("state")).join();
  }

  private static shownAsync(host: CoreHost, id: string, status: SubAgentStatus): Promise<void> {
    return host.until(`the sub-agent's row as ${status}`, async () => ReplyRunTests.subAgentStatus(await ReplyRunTests.messageAsync(host, id)) === status);
  }

  private static task(id: string, helper: string, stops: string[], refuses: boolean = false): TaskStart {
    return new TaskStart(id, "Explore", () => {
      stops.push(id);
      return refuses ? Promise.reject(new RangeError("still busy")) : Promise.resolve();
    }, helper);
  }

  private static subAgentStatuses(message: Message): string {
    return message.details.filter(t => t.kind === DetailKind.SubAgent).map(t => `${t.text}:${SubAgent.fromJson(t.payload).status}`).join();
  }

  private static noteElsewhereAsync(host: CoreHost, id: string): Promise<void> {
    return host.context.database.connection.runInTransactionAsync(async transaction => {
      const stored = await host.messages.findAsync(id, transaction);
      Assert.isNotNull(stored);
      await host.messages.updateAsync(stored.withDetail(new MessageDetail(stored.details.length, DetailKind.Note, "Not started",
        { source: Resources.handOffSource }, "t")), transaction);
    });
  }

  private static async changeElsewhereAsync(host: CoreHost, id: string): Promise<void> {
    Assert.isTrue(await host.messages.updateFoundAsync(await ReplyRunTests.messageAsync(host, id)));
  }

  private static helper(status: SubAgentStatus): TurnDetail {
    return new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("a1", "Explore", "Explore", null, status, true).toJson(), "a1");
  }

  private static subAgentStatus(message: Message): SubAgentStatus {
    const detail = message.details.find(t => t.kind === DetailKind.SubAgent);
    Assert.isDefined(detail);
    return SubAgent.fromJson(detail.payload).status;
  }

  private static updatedApprovals(host: CoreHost): readonly string[] {
    return host.listener.events.filter(t => t.name === EventName.ApprovalUpdated).map(t => Approval.fromJson(t.payload).id);
  }

  private static notesOf(reply: Message | null | undefined): readonly unknown[] {
    return reply?.details.filter(t => t.kind === DetailKind.Note).map(t => t.payload) ?? [];
  }

  private static async runAsync(test: (host: CoreHost, tools: FakeTurnToolSessions, alice: Teammate) => Promise<void>): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, tools);
    await test(host, tools, await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", (await host.createProviderAsync("fake", "Alice")).id, Harness.Provider, null,
      null)));
  }

  private static async recordAsync(host: CoreHost, tools: FakeTurnToolSessions, record: ToolCallRecord): Promise<void> {
    const stored = host.listener.next(EventName.DetailUpdated);
    tools.records[0]?.(record);
    await stored;
  }

  private static async replyAsync(host: CoreHost, alice: Teammate): Promise<Message> {
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice pay", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? "");
    Assert.isDefined(reply);
    Assert.isNotNull(reply);
    return reply;
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static tool(shape: ProviderShape, id: string, reports: JsonObject = {}): ToolCall {
    switch (shape) {
      case "claude":
        return new ToolCall(new TurnDetail(DetailKind.Command, "Bash", { tool: "Bash", input: { command: "true" }, toolUseId: `use-${id}`, ...reports }, `claude-${id}`),
          new TurnDetail(DetailKind.Note, String.empty, { toolUseId: `use-${id}`, isError: false }, `claude-${id}-result`));
      case "codex":
        return new ToolCall(new TurnDetail(DetailKind.Command, "true", { command: "true", status: "inProgress", exitCode: null, ...reports }, `codex-${id}`),
          new TurnDetail(DetailKind.Command, "true", { command: "true", status: "completed", exitCode: 0 }, `codex-${id}`));
      case "acp":
        return new ToolCall(new TurnDetail(DetailKind.Command, "true", { tool: "execute", status: "in_progress", ...reports }, `acp-tool-${id}`),
          new TurnDetail(DetailKind.Command, "true", { tool: "execute", status: "completed" }, `acp-tool-${id}`));
      case "pi":
        return new ToolCall(new TurnDetail(DetailKind.Command, "bash", { tool: "bash", input: { command: "true" }, toolUseId: `pi-${id}`, ...reports }, `pi-${id}`),
          new TurnDetail(DetailKind.Command, "bash", { tool: "bash", input: { command: "true" }, toolUseId: `pi-${id}`, output: String.empty, isError: false },
            `pi-${id}`));
    }
  }

  private static noteTool(shape: NoteToolShape): ToolCall {
    switch (shape) {
      case "acp-move":
      case "acp-delete": {
        const tool = shape === "acp-move" ? "move" : "delete";
        return new ToolCall(new TurnDetail(DetailKind.Note, tool, { tool, status: "in_progress", files: [] }, "acp-tool-note"),
          new TurnDetail(DetailKind.Note, tool, { tool, status: "completed", files: [] }, "acp-tool-note"));
      }
      case "codex-mcp":
        return new ToolCall(new TurnDetail(DetailKind.Note, "fs/write_file", { server: "fs", tool: "write_file", status: "inProgress" }, "codex-mcp"),
          new TurnDetail(DetailKind.Note, "fs/write_file", { server: "fs", tool: "write_file", status: "completed" }, "codex-mcp"));
      case "claude-mcp":
        return new ToolCall(new TurnDetail(DetailKind.Note, "write_file", { tool: "mcp__fs__write_file", input: {}, toolUseId: "use-mcp" }, "claude-mcp"),
          new TurnDetail(DetailKind.Note, String.empty, { toolUseId: "use-mcp", isError: false }, "claude-mcp-result"));
      case "pi-mcp":
        return new ToolCall(new TurnDetail(DetailKind.Note, "write_file", { tool: "fs_write_file", input: {}, toolUseId: "pi-mcp" }, "pi-mcp"),
          new TurnDetail(DetailKind.Note, "write_file", { tool: "fs_write_file", input: {}, toolUseId: "pi-mcp", output: String.empty, isError: false }, "pi-mcp"));
    }
  }

  private static changeOutside(folder: string, files: Readonly<Record<string, string>>): void {
    const paths = Object.entries(files).map(([name, content]) => {
      const path = join(folder, name);
      writeFileSync(path, content);
      return path;
    });
    ReplyRunTests.later(paths);
  }

  private static later(paths: readonly string[]): void {
    const time = new Date(Date.now() + 10 * Resources.toolWindowSlackMilliseconds);
    for (const path of paths)
      utimesSync(path, time, time);
  }

  private static readingsOf(readings: Readonly<Record<string, JsonValue>>, folder: string, paths: readonly string[]): string {
    return `The reply listed changes of its own; readings: ${JSON.stringify({ ...readings, folderAtCheck: ReplyRunTests.stampOf(folder),
      slack: Resources.toolWindowSlackMilliseconds, paths: paths.map(t => [t, ReplyRunTests.stampOf(t)]) })}`;
  }

  private static outcomeOf(path: string): JsonValue {
    try {
      const stats = statSync(path, { throwIfNoEntry: false });
      return Object.isUndefined(stats) ? ReplyRunTests.MISSING : [stats.mtimeMs, stats.ctimeMs];
    }
    catch (error) {
      return Resources.formatFailureReason(error);
    }
  }

  private static stampOf(path: string): JsonValue {
    try {
      for (let current = path; ; current = dirname(current)) {
        const stats = statSync(current, { throwIfNoEntry: false });
        if (!Object.isUndefined(stats))
          return [current, stats.mtimeMs, stats.ctimeMs];
        if (dirname(current) === current)
          return null;
      }
    }
    catch (error) {
      return Resources.formatFailureReason(error);
    }
  }

  private static ownChanges(reply: Message): MessageDetail | undefined {
    return reply.details.find(t => t.kind === DetailKind.FileChange && t.text.startsWith(Resources.formatWorkingTreeChanges(String.empty)));
  }

  private static outsideFiles(reply: Message): readonly string[] {
    const note = reply.details.find(t => t.kind === DetailKind.Note && t.text.startsWith(Resources.formatOutsideChanges([])));
    return ReplyRunTests.pathsOf(note, Resources.outsideFilesField);
  }

  private static pathsOf(detail: MessageDetail | undefined, field: string): readonly string[] {
    const payload = detail?.payload;
    const files = ReplyRunTests.isJsonObject(payload) ? payload[field] : undefined;
    return Array.isArray(files) ? files.filter((t): t is string => Object.isString(t)) : [];
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static async send(host: CoreHost, chatId: string): Promise<Message> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Look", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(String(sent.replies[0]?.id));
    if (Object.isNullOrUndefined(reply))
      throw new Error("The reply wasn't stored.");
    return reply;
  }

  private static git(folder: string, ...args: readonly string[]): void {
    execFileSync("git", ["-c", "user.name=TeamRun", "-c", "user.email=teamrun@example.com", "-c", "commit.gpgsign=false", ...args],
      { cwd: folder, windowsHide: true, stdio: "ignore" });
  }

  private static folder(path: string, files: Readonly<Record<string, string>>): string {
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(dirname(join(path, name)), { recursive: true });
      writeFileSync(join(path, name), content);
    }
    return path;
  }
}

class GatedStart {
  public readonly launches: number;
  public readonly looksLeft: number;
  public readonly status: MessageStatus;
  public readonly noted: boolean;
  public readonly refused: boolean;

  public constructor(launches: number, looksLeft: number, status: MessageStatus, noted: boolean, refused: boolean) {
    this.launches = launches;
    this.looksLeft = looksLeft;
    this.status = status;
    this.noted = noted;
    this.refused = refused;
  }
}
