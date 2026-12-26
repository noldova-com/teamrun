/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { CaptureOutcome } from "@noldova/checkpoints.protocol";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ServiceException } from "@noldova/teamrun.services";
import { ApprovalAsk, ChatEngine, InstructionsService, type ITurnListener, QuestionAsk, ReplyEndedException, Resources, TaskStart, TurnDetail, TurnOutcome, type TurnRequest, TurnResult, TurnStart,
  TurnWake, type WakeTurn } from "@noldova/teamrun.core";
import {
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalQuestion,
  ApprovalOutcome,
  ApprovalScope,
  ChatMemberModeParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  ChatPlanFirstParams,
  ChatSessionResetParams,
  CommandStartParams,
  ChatIdParams,
  ChatMemberParams,
  ChatMoveParams,
  DetailKind,
  EventName,
  Harness,
  InstructionEditParams,
  InstructionKey,
  InstructionKeyParams,
  Message,
  MessageAuthor,
  MessageDelivery,
  MessageIdParams,
  MessageListParams,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  ObservedSettings,
  type Provider,
  ProviderEnabledParams,
  QuestionOption,
  ReplyPlan,
  RequestedSettings,
  SenderEnvironment,
  SharedMcpProviderSetParams,
  SharedMcpSecretSetParams,
  SharedMcpServerDefinition,
  SharedMcpTransport,
  SubAgentWaitParams,
  type Teammate,
  TeammateCreateParams,
  TeammateIdParams,
  WaitingMessageAddParams
} from "@noldova/teamrun.protocol";

import { BoundingWork } from "../../fixtures/bounding-work.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingDelivery } from "../../fixtures/failing-delivery.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import type { FakeTurnToolSession } from "../../fixtures/fake-turn-tool-session.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class WakeTurnsTests {
  @TestMethod
  @TestData("claude-sub-agents.test.ts followsABackgroundClaudeSubAgentPastItsReplyToItsEndAndWakeFromTheLiveCapture", "a947d08ffc092c15f", "Run sleep 20", true)
  @TestData("codex-sub-agents.test.ts wakesTheChatOnTheParentThreadWhenASubAgentEndsAfterTheRepliesTurn", "call-spawn", "Read notes.txt.", true)
  @TestData("acp-tasks.test.ts followsTheRecordedTaskShowsTheTurnGrokStartsWhenItEndsInItsOwnReplyAndThenClosesGrok", "TASK",
    "Write-Output 'background wait started'; Start-Sleep -Seconds 60; Write-Output 'background wait done'", false)
  public async storesTheWakeAProvidersRecordedTaskEndAsksForAsAReplyToTheWokenReplyWithItsNote(mirrors: string, taskId: string, command: string,
    isSubAgent: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run it in the background", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? "");
    const listener = host.adapter.lastListener;
    Assert.isNotNull(reply);
    Assert.isNotNull(listener);

    const wake = await listener.onWakeAsync(new TurnWake(taskId, command, false, null, false, false, [taskId], false, isSubAgent ? [taskId] : []));
    Assert.isNotNull(wake);
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();
    const woken = await WakeTurnsTests.findAllAsync(host, await WakeTurnsTests.afterAsync(host, chat.id, reply.sequence));

    Assert.areEqual(JSON.stringify([[reply.id, alice.id, DetailKind.Note, isSubAgent ? "Started when a sub-agent ended." : Resources.formatWakeNote(null, command),
      { source: "wake", taskId, command, ...isSubAgent ? { kind: "subAgent" } : {} }]]),
      JSON.stringify(woken.map(t => [t?.inReplyTo, t?.teammateId, t?.details[0]?.kind, t?.details[0]?.text, t?.details[0]?.payload])), mirrors);
  }

  @TestMethod
  public async showsATurnTheProviderStartsItselfAsANewReplyFromTheSameTeammateMarkedByTheTaskThatEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const reply = await WakeTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);

    const wake = await WakeTurnsTests.listenerOf(host.adapter).onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server stopped, so I restarted it.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();

    const woken = await WakeTurnsTests.afterAsync(host, chat.id, reply.sequence);
    Assert.areEqual(1, woken.length);
    const shown = await WakeTurnsTests.messageAsync(host, Listed.at(woken, 0).id);
    Assert.areEqual(MessageAuthor.Provider, shown.author);
    Assert.areEqual(MessageStatus.Completed, shown.status);
    Assert.areEqual(alice.id, shown.teammateId);
    Assert.areEqual("Alice", shown.teammateName);
    Assert.areEqual(reply.id, shown.inReplyTo);
    Assert.areEqual(reply.provenance?.providerId, shown.provenance?.providerId);
    Assert.areEqual(JSON.stringify(reply.provenance?.requested.toJson()), JSON.stringify(shown.provenance?.requested.toJson()));
    Assert.areEqual("native-1", shown.provenance?.nativeSessionId);
    Assert.areEqual(JSON.stringify([
      [DetailKind.Note, "Started when the background task `npm run dev` ended.", { source: "wake", taskId: "item-1", command: "npm run dev" }],
      [DetailKind.Text, "The server stopped, so I restarted it.", null]
    ]), JSON.stringify(shown.details.map(t => [t.kind, t.text, t.payload])));
  }

  @TestMethod
  public async marksAWakeByItsTasksDescriptionAndKeepsTheCommandInTheNotesPayload(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run the probes", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? String.empty);
    Assert.isNotNull(reply);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);

    const wake = await listener.onWakeAsync(new TurnWake("task-1", "node probe.ts --all\nnode report.ts", false, "Run the probes"));
    Assert.isNotNull(wake);
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();

    const woken = await WakeTurnsTests.afterAsync(host, chat.id, reply.sequence);
    const shown = await host.messages.findAsync(woken[0]?.id ?? String.empty);
    const note = shown?.details[0];
    Assert.areEqual(JSON.stringify([DetailKind.Note, "Started when the background task Run the probes ended.",
      { source: "wake", taskId: "task-1", command: "node probe.ts --all\nnode report.ts", description: "Run the probes" }]),
    JSON.stringify([note?.kind, note?.text, note?.payload]));
  }

  @TestMethod
  public async startsNoTurnForAWakeWhoseChatIsForgottenWhileTheWakeIsPrepared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const findAsync = host.chats.findAsync.bind(host.chats);
    const forgets: string[] = [];
    host.chats.findAsync = async (id, transaction) => {
      if (forgets.length === 0) {
        forgets.push(id);
        await host.engine.forgetAsync([chat.id]);
      }
      return findAsync(id, transaction);
    };

    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    host.chats.findAsync = findAsync;
    await host.engine.waitForIdle();

    const [reply] = sent.replies;
    Assert.isDefined(reply);
    Assert.isNull(wake);
    Assert.areEqual(chat.id, forgets.join());
    Assert.areEqual(0, (await WakeTurnsTests.afterAsync(host, chat.id, reply.sequence)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async startsNoTurnForAWakeWhoseChatMovesToAnotherProjectWhileTheWakeIsPrepared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.openProjectAsync("beta");
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const findAsync = host.providers.findAsync.bind(host.providers);
    const moves: string[] = [];
    host.providers.findAsync = async (id, transaction) => {
      if (moves.length === 0) {
        moves.push(id);
        await host.chats.moveAsync(new ChatMoveParams(chat.id, other.id));
      }
      return findAsync(id, transaction);
    };

    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    host.providers.findAsync = findAsync;
    await host.engine.waitForIdle();

    const [reply] = sent.replies;
    Assert.isDefined(reply);
    Assert.isNull(wake);
    Assert.areEqual(1, moves.length);
    Assert.areEqual(other.id, (await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual(0, (await WakeTurnsTests.afterAsync(host, chat.id, reply.sequence)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async notesThatAWakeReplysCheckpointCameAfterItsTurnStartedWhenItRanACommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    await wake?.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm test", { command: "npm test" }, "w-1"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const woken = await WakeTurnsTests.findAllAsync(host, await WakeTurnsTests.afterAsync(host, chat.id, sent.replies[0]?.sequence ?? 0));

    Assert.areEqual(JSON.stringify([[
      [DetailKind.Note, "Started when a background task ended.", { source: "wake" }],
      [DetailKind.Command, "> npm test", { command: "npm test" }],
      [DetailKind.Note, "This reply's turn started before TeamRun could take a checkpoint, so changes made at its very start may not be listed, and a rewind that removes it puts back the whole folder.", { source: Resources.workingTreeSource, changesNote: true, partialEvidence: true }]
    ]]), JSON.stringify(woken.map(t => t?.details.map(u => [u.kind, u.text, u.payload]))));
  }

  @TestMethod
  public async notesThatNoCheckpointWasTakenForAWakeReplyWhoseCaptureIsRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.checkpoints.captureOutcome = CaptureOutcome.FolderMissing;

    const captured = host.listener.next(EventName.ReplyCheckpointEnded);
    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    await captured;
    await wake?.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm test", { command: "npm test" }, "w-1"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const woken = await WakeTurnsTests.findAllAsync(host, await WakeTurnsTests.afterAsync(host, chat.id, sent.replies[0]?.sequence ?? 0));

    Assert.areEqual(JSON.stringify([[
      [DetailKind.Note, "Started when a background task ended.", { source: "wake" }],
      [DetailKind.Note, Resources.formatCheckpointNotTakenNote("FolderMissing"),
        { source: Resources.workingTreeSource, changesNote: true, partialEvidence: true, checkpointReason: "FolderMissing" }],
      [DetailKind.Command, "> npm test", { command: "npm test" }]
    ]]), JSON.stringify(woken.map(t => t?.details.map(u => [u.kind, u.text, u.payload]))));
  }

  @TestMethod
  public async takesACheckpointForAWakeReplyAndListsTheFilesItsTurnChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.directory.path, "repo");
    mkdirSync(folder);
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const captured = host.listener.next(EventName.ReplyCheckpointEnded);
    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    await captured;
    await wake?.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm run build", { command: "npm run build", status: "inProgress" }, "w-1"));
    writeFileSync(join(folder, "woken.txt"), "built\n");
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const [woken] = await WakeTurnsTests.afterAsync(host, chat.id, sent.replies[0]?.sequence ?? 0);
    const shown = await host.messages.findAsync(woken?.id ?? "");
    const change = JsonReader.fromValue(shown?.details.find(t => t.kind === DetailKind.FileChange)?.payload ?? {});

    Assert.isFalse(Object.isNull(await host.messages.findCheckpointAsync(woken?.id ?? "")));
    Assert.areEqual(join(folder, "woken.txt"), change.readObjectArray("changes").map(t => t.readString("path")).join(","));
  }

  @TestMethod
  public async marksAWokenReplyWithoutATaskWhenTheProviderNamesNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const wake = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(host.adapter), new TurnWake(null, null));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    const woken = await WakeTurnsTests.afterAsync(host, chat.id, Listed.at(sent.replies, 0).sequence);
    const shown = await WakeTurnsTests.messageAsync(host, Listed.at(woken, 0).id);
    Assert.areEqual(Listed.at(sent.replies, 0).teammateId, shown.teammateId);
    Assert.areEqual(MessageStatus.Completed, shown.status);
    Assert.areEqual(JSON.stringify([[DetailKind.Note, "Started when a background task ended.", { source: "wake" }]]),
      JSON.stringify(shown.details.map(t => [t.kind, t.text, t.payload])));
  }

  @TestMethod
  @TestData("a waiting message", true, false, true)
  @TestData("a waiting message", false, false, false)
  @TestData("a waiting message to another teammate", true, false, false)
  @TestData("the next reply", true, false, true)
  @TestData("the next reply", true, true, true)
  @TestData("the next reply", false, true, false)
  @TestData("nothing", true, false, false)
  public async givesATurnAProviderStartsAfterAStopNoReplyWhileAMessageWaitsForTheSameTeammate(next: string, followsStop: boolean, precedesReply: boolean,
    isRefused: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const bob = await WakeTurnsTests.teammateAsync(host, "Bob");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice watch the files", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const earlier = WakeTurnsTests.listenerOf(host.adapter);
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run the tests", null, null, [], [alice.id]));
    const own = Listed.at(running.replies, 0);
    await host.until("the running reply", async () => (await host.messages.findAsync(own.id))?.status === MessageStatus.Running
      && host.adapter.lastListener !== earlier);
    const to = next === "a waiting message to another teammate" ? bob : alice;
    if (next.startsWith("a waiting message"))
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, `@${to.name} what is left?`, null, null, [], [to.id]),
        MessageDelivery.Queue));
    const listener = next === "the next reply" && !precedesReply ? earlier : WakeTurnsTests.listenerOf(host.adapter);

    const wake = await listener.onWakeAsync(new TurnWake("task-1", "npm run watch", false, null, precedesReply, false, ["task-1"], followsStop));

    Assert.areEqual(isRefused, Object.isNull(wake));
    Assert.areEqual(isRefused ? 0 : 1, (await WakeTurnsTests.afterAsync(host, chat.id, own.sequence)).length);
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    host.adapter.holdUntilAbort = false;
    await host.engine.cancelAsync(new MessageIdParams(own.id));
    if (next.startsWith("a waiting message"))
      await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(next.startsWith("a waiting message") ? 3 : 2, host.adapter.requests.length);
  }

  @TestMethod
  @TestData("a reply", false)
  @TestData("a reply", true)
  @TestData("a provider's own turn", false)
  @TestData("a provider's own turn", true)
  public async answersATurnAProviderStartsOnceBeforeAWaitingMessageUnlessTheTurnBeforeItWasStopped(before: string, isStopped: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const completed = new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null);
    const signals: AbortSignal[] = [];
    let isHeld = before === "a reply" && isStopped;
    host.adapter.holdTurn = (_, signal) => {
      if (isHeld)
        return WakeTurnsTests.untilStopped(signals, signal);
      signals.push(signal);
      return Promise.resolve();
    };
    const first = Listed.at((await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice watch the files", null, null, [], [alice.id]))).replies, 0);
    await host.until("the first reply's turn", () => signals.length === 1);
    if (isHeld)
      await host.engine.cancelAsync(new MessageIdParams(first.id));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    let ended = Listed.at(signals, 0);
    if (before !== "a reply") {
      const interrupted = new AbortController();
      const own = await WakeTurnsTests.wakeAsync(listener, new TurnWake("task-1", "npm start"));
      own.onInterrupt(t => {
        interrupted.abort(t);
        own.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("fake", null, null, null), null));
      });
      const reply = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, first.sequence), 0);
      await host.until("the provider's own turn", async () => (await host.messages.findAsync(reply.id))?.status === MessageStatus.Running);
      if (isStopped)
        await host.engine.cancelAsync(new MessageIdParams(reply.id));
      own.end(completed);
      await host.engine.waitForIdle();
      ended = interrupted.signal;
    }
    isHeld = true;
    const second = Listed.at((await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run the tests", null, null, [], [alice.id]))).replies, 0);
    await host.until("the second reply's turn", () => signals.length === 2);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Alice what is left?", null, null, [], [alice.id]), MessageDelivery.Queue));

    const wake = await listener.onWakeAsync(new TurnWake("task-2", "npm run watch", false, null, false, false, ["task-2"], ReplyEndedException.hasStopped(ended)));
    await wake?.onDetailAsync(new TurnDetail(DetailKind.Text, "The watch ended.", null, "w-1"));
    wake?.end(completed);
    isHeld = false;
    await host.engine.cancelAsync(new MessageIdParams(second.id));
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const after = await WakeTurnsTests.messagesAsync(host, await WakeTurnsTests.afterAsync(host, chat.id, second.sequence));

    Assert.isTrue(ended.aborted);
    Assert.areEqual(isStopped, Object.isNull(wake));
    Assert.areEqual([...isStopped ? [] : [MessageAuthor.Provider], MessageAuthor.User, MessageAuthor.Provider].join(","), after.map(t => t.author).join(","));
    Assert.areEqual(isStopped ? String.empty : "0", after.flatMap((t, index) => t.details.some(d => d.text === "The watch ended.") ? [index] : []).join(","));
    Assert.areEqual(3, host.adapter.requests.length);
  }

  @TestMethod
  public async givesATurnAProviderStartsAfterAStopItsOwnReplyWhileTheStoppedTurnItStartedBeforeStillEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    const completed = new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null);

    const stopped = await WakeTurnsTests.wakeAsync(listener, new TurnWake("task-1", "npm run watch"));
    const next = await listener.onWakeAsync(new TurnWake("task-2", "npm test", false, null, false, false, ["task-2"], true));
    stopped.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("fake", null, null, null), null));
    next?.end(completed);
    await host.engine.waitForIdle();

    Assert.isFalse(Object.isNull(next));
    Assert.areEqual(JSON.stringify([MessageStatus.Interrupted, MessageStatus.Completed]),
      JSON.stringify((await WakeTurnsTests.afterAsync(host, chat.id, Listed.at(sent.replies, 0).sequence)).map(t => t.status)));
  }

  @TestMethod
  public async holdsAWakeUpThatWaitsItsTurnWhileThePersonsReplyRunsAndShowsItAsTheNextReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const own = Listed.at(running.replies, 0);
    await host.until("the running reply", async () => (await host.messages.findAsync(own.id))?.status === MessageStatus.Running);

    const wake = await WakeTurnsTests.wakeAsync(listener, new TurnWake("item-1", "npm run dev", false, null, false, true));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server stopped.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    const held = await WakeTurnsTests.afterAsync(host, chat.id, own.sequence);

    Assert.areEqual(1, held.length);
    const heldId = Listed.at(held, 0).id;
    Assert.areEqual(MessageStatus.Pending, (await host.messages.findAsync(heldId))?.status);
    Assert.areEqual(1, (await host.messages.findAsync(heldId))?.details.length);
    Assert.isFalse((await WakeTurnsTests.messageAsync(host, own.id)).details.some(t => t.text === "The server stopped."));

    await host.engine.cancelAsync(new MessageIdParams(own.id));
    await host.engine.waitForIdle();

    const shown = await WakeTurnsTests.messageAsync(host, heldId);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(own.id))?.status);
    Assert.areEqual(MessageStatus.Completed, shown.status);
    Assert.areEqual("Started when the background task `npm run dev` ended.|The server stopped.", shown.details.map(t => t.text).join("|"));
    Assert.isTrue(shown.sequence > own.sequence);
  }

  @TestMethod
  public async startsAWakeUpThatWaitsItsTurnOnlyOnceTheReplyThatAskedForItHasFinished(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const own = Listed.at(running.replies, 0);
    await host.adapter.requested(1);

    const listener = WakeTurnsTests.listenerOf(host.adapter);
    const wake = await WakeTurnsTests.wakeAsync(listener, new TurnWake("item-1", "npm run dev", false, null, false, true));
    const followed = Promise.withResolvers<void>();
    let isFollowed = false;
    wake.onFollowed(() => {
      isFollowed = true;
      followed.resolve();
    });
    const heldId = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, own.sequence), 0).id;
    const ahead = await WakeTurnsTests.wakeAsync(listener, new TurnWake("item-2", "npm test"));
    ahead.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    const [aheadId, behindId] = (await WakeTurnsTests.afterAsync(host, chat.id, own.sequence)).map(t => t.id);
    Assert.isDefined(aheadId);
    await host.until("the wake that ran ahead", async () => (await host.messages.findAsync(aheadId))?.status === MessageStatus.Completed);
    const held = await WakeTurnsTests.messageAsync(host, heldId);
    const during = [held.status, held.startedAt, isFollowed];
    await host.engine.cancelAsync(new MessageIdParams(own.id));
    await followed.promise;
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(heldId, behindId);
    Assert.areEqual(JSON.stringify([MessageStatus.Pending, null, false]), JSON.stringify(during));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(heldId))?.status);
  }

  @TestMethod
  public async showsEachStepOfAWakeUpAsItHappensAndTimesItsWorkWhileAnotherReplyStartedBeforeItRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const own = Listed.at(running.replies, 0);
    await host.until("the running reply", async () => (await host.messages.findAsync(own.id))?.status === MessageStatus.Running);

    const wake = await WakeTurnsTests.wakeAsync(listener, new TurnWake("item-1", "npm run dev"));
    const id = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, own.sequence), 0).id;
    const stepsAsync = async (count: number): Promise<string> => {
      await host.until(`step ${count}`, async () => (await WakeTurnsTests.messageAsync(host, id)).details.length === count + 1);
      return new Date().toISOString();
    };
    await wake.onDetailAsync(new TurnDetail(DetailKind.Command, "cat server.log", null, "w-1"));
    const first = await stepsAsync(1);
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The server stopped.", null, "w-2"));
    const second = await stepsAsync(2);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the completed wake reply", async () => (await host.messages.findAsync(id))?.status === MessageStatus.Completed);
    const shown = await WakeTurnsTests.messageAsync(host, id);
    const next = await WakeTurnsTests.wakeAsync(wake, new TurnWake("item-2", "npm test"));
    const nextId = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, shown.sequence), 0).id;
    next.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the completed second wake reply", async () => (await host.messages.findAsync(nextId))?.status === MessageStatus.Completed);
    const other = await host.messages.findAsync(own.id);
    await host.engine.cancelAsync(new MessageIdParams(own.id));
    await host.engine.waitForIdle();

    const times = [shown.startedAt, shown.details[1]?.createdAt, first, shown.details[2]?.createdAt, second].map(t => Date.parse(t ?? String.empty));
    Assert.areEqual(MessageStatus.Running, other?.status);
    Assert.areEqual("cat server.log|The server stopped.", shown.details.slice(1, 3).map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify(times.toSorted((t, u) => t - u)), JSON.stringify(times));
    Assert.isTrue(Date.parse(shown.endedAt ?? String.empty) >= (times.at(-2) ?? Number.NaN));
  }

  @TestMethod
  public async showsAWakeUpTheProviderRunsAheadOfTheRunningReplyAtOnceWithItsApprovals(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run the tests", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const own = Listed.at(running.replies, 0);
    await host.adapter.requested(2);

    const wake = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(host.adapter), new TurnWake("item-1", "npm test"));
    const shown = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, own.sequence), 0);
    const answer = wake.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "Bash", "cat test.log", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]));
    await host.until("the wake approval", async () => (await host.approvals.listPendingAsync(shown.id)).length === 1);

    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(shown.id))?.status);
    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(own.id))?.status);

    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(await host.approvals.listPendingAsync(shown.id), 0).id, "allow"));
    Assert.areEqual("allow", await answer);
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, "The log shows one failure.", null, "w-1"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.until("the completed wake reply", async () => (await host.messages.findAsync(shown.id))?.status === MessageStatus.Completed);

    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(own.id))?.status);
    Assert.areEqual("Started when the background task `npm test` ended.|The log shows one failure.",
      (await WakeTurnsTests.messageAsync(host, shown.id)).details.map(t => t.text).join("|"));

    await host.engine.cancelAsync(new MessageIdParams(own.id));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(own.id))?.status);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(shown.id))?.status);
  }

  @TestMethod
  public async marksAWakeReplyAsPlanningFirstOnlyWhileItsMemberPlansFirstSoPlanFirstTurnedOnOrAnApprovedPlanThenPlanFirstOffAndOnPlansFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Tidy", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const wake = async (): Promise<boolean | undefined> => {
      const turn = await listener?.onWakeAsync(new TurnWake(null, null));
      turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
      await host.engine.waitForIdle();
      return turn?.planFirst;
    };

    const never = await wake();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const planning = await wake();
    await host.chats.approvePlanAsync(chat.id, Listed.at(sent.replies, 0).teammateId);
    const approved = await wake();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const again = await wake();
    host.adapter.planMode = null;
    const withoutPlanMode = await wake();

    Assert.areEqual("false,true,false,true,false", [never, planning, approved, again, withoutPlanMode].join(","));
  }

  @TestMethod
  public async tellsAWakeWhetherItReadsOnlyAsAFreshLaunchWouldAndGivesItItsProviderWithItsOwnServersOffWhileItDoes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Tidy", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), provider.id));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    const wake = async (): Promise<string> => {
      const turn = await listener?.onWakeAsync(new TurnWake(null, null));
      const reach = await turn?.reachAsync();
      turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
      await host.engine.waitForIdle();
      return `${reach?.readOnly}:${reach?.provider?.id === provider.id}:${reach?.provider?.ownMcpServers}`;
    };

    const writable = await wake();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const planning = await wake();
    await host.chats.approvePlanAsync(chat.id, null);
    const approved = await wake();

    Assert.isTrue(provider.ownMcpServers);
    Assert.areEqual("false:true:true,true:true:false,false:true:true", [writable, planning, approved].join(","));
  }

  @TestMethod
  public async readsAWakesReachWhenAskedSoAResponderMovedToAnotherAccountOrAServerTakenFromItAfterTheWakeBeganShowsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    const work = await host.createProviderAsync("fake", "Work");
    const home = await host.createProviderAsync("fake", "Home");
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, true));
    const chat = await host.createChatAsync();
    const requested = new RequestedSettings("fake", null, null);
    const helper = await host.answeredByAsync(chat.id, requested, work.id);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), requested, work.id));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    const shown = async (): Promise<string> => {
      const reach = await turn?.reachAsync();
      return `${reach?.provider?.label}:${reach?.sharedServers.map(t => t.name).join("+")}`;
    };

    const before = await shown();
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, false));
    const revoked = await shown();
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, helper.id, new ChatMemberSettings(null, null, null, home.id)));
    const moved = await shown();
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("Work:search,Work:,Home:", [before, revoked, moved].join(","));
  }

  @TestMethod
  public async givesAWakeThatPlannedFirstTheServersOfItsAccountOnceItsPlanIsApprovedAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    host.adapter.sharedServerUnavailable = () => null;
    const work = await host.createProviderAsync("fake", "Work");
    const home = await host.createProviderAsync("fake", "Home");
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, true));
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), work.id));
    await host.engine.waitForIdle();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    Assert.isNotNull(turn);
    const followed = Promise.withResolvers<void>();
    turn.onFollowed(followed.resolve);
    await followed.promise;
    const shown = async (account: Provider): Promise<string> =>
      (await turn.selectServersAsync(account, new AbortController().signal)).servers.map(t => t.name).join("+");

    const planning = await shown(work);
    turn.onPlanLeft();
    await turn.onDetailAsync(new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy", false, true).toJson(), "plan-text"));
    const approved = [await shown(work), await shown(home)];
    turn.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(",search,", [planning, ...approved].join(","));
  }

  @TestMethod
  @TestData("ask", "search,")
  @TestData("read", ",")
  public async givesAWakeTheServersOfItsAccountAsTheyAreNowUnlessItOnlyReadsAsync(mode: string, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "read"];
    host.adapter.readOnlyModes = ["read"];
    host.adapter.sharedServerUnavailable = () => null;
    const work = await host.createProviderAsync("fake", "Work");
    const home = await host.createProviderAsync("fake", "Home");
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null),
      new RequestedSettings("fake", null, null, null, mode), work.id));
    await host.engine.waitForIdle();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, true));
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    Assert.isNotNull(turn);
    const followed = Promise.withResolvers<void>();
    turn.onFollowed(followed.resolve);
    await followed.promise;
    const shown = async (account: Provider): Promise<string> =>
      (await turn.selectServersAsync(account, new AbortController().signal)).servers.map(t => t.name).join("+");

    const picked = [await shown(work), await shown(home)];
    turn.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(expected, picked.join(","));
  }

  @TestMethod
  public async givesAWakeThePersonsEditsAsTheyAreNowRatherThanAsItsReplyStartedWithThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = new InstructionsService(host.context, host.events);
    const work = await host.createProviderAsync("fake", "Work");
    const chat = await host.createChatAsync();
    await service.editAsync(new InstructionEditParams(InstructionKey.CodexWake, "It ended."));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), new RequestedSettings("fake", null, null), work.id));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    const shown = async (): Promise<string> => Resources.formatInstruction(InstructionKey.CodexWake, await turn?.instructionEditsNowAsync() ?? new Map());

    const before = await shown();
    await service.editAsync(new InstructionEditParams(InstructionKey.CodexWake, "It ended just now."));
    const saved = await shown();
    await service.resetAsync(new InstructionKeyParams(InstructionKey.CodexWake));
    const reset = await shown();
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(["It ended.", "It ended just now.", Resources.instructionDefaultOf(InstructionKey.CodexWake)].join("|"), [before, saved, reset].join("|"));
  }

  @TestMethod
  public async leavesOutOfAWakesReachASharedServerWhoseSavedSecretIsGoneSinceTheLaunchAsAFreshLaunchWould(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    host.adapter.savedSecretsUnavailable = () => null;
    const work = await host.createProviderAsync("fake", "Work");
    const reference = "teamrun.mcpSecret0123456789abcdef0123456789abcdef";
    const definition = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null);
    const server = await host.sharedServers.createAsync(definition);
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, true));
    await host.sharedServers.setSecretAsync(new SharedMcpSecretSetParams(server.id, "SEARCH_KEY", reference));
    host.secrets.values.set(reference, "saved-value-5b2d8e41");
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), new RequestedSettings("fake", null, null), work.id));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    const shown = async (): Promise<string | undefined> => (await turn?.reachAsync())?.sharedServers.map(t => t.name).join("+");

    const launched = host.adapter.requests.at(-1)?.sharedServers.map(t => t.name).join("+");
    const before = await shown();
    host.secrets.values.delete(reference);
    const gone = await shown();
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("search,search,", [launched, before, gone].join(","));
  }

  @TestMethod
  public async tellsAWakesReachFromItsLaunchOnceTheServersSavedValueWasReplacedAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    host.adapter.savedSecretsUnavailable = () => null;
    const work = await host.createProviderAsync("fake", "Work");
    const [first, second] = ["0123456789abcdef0123456789abcdef", "fedcba9876543210fedcba9876543210"].map(t => `teamrun.mcpSecret${t}`);
    Assert.isDefined(first);
    Assert.isDefined(second);
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, work.id, true));
    host.secrets.values.set(first, "dummy-old");
    host.secrets.values.set(second, "dummy-new");
    await host.sharedServers.setSecretAsync(new SharedMcpSecretSetParams(server.id, "SEARCH_KEY", first));
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), new RequestedSettings("fake", null, null), work.id));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    const shown = async (): Promise<string | null | undefined> => (await turn?.reachAsync())?.sharedValues.fingerprintOf("search");

    const launched = host.adapter.requests.at(-1)?.sharedValues.fingerprintOf("search");
    const before = await shown();
    await host.sharedServers.setSecretAsync(new SharedMcpSecretSetParams(server.id, "SEARCH_KEY", second));
    const replaced = await shown();
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isTrue(Object.isString(launched));
    Assert.areEqual(launched, before);
    Assert.isTrue(Object.isString(replaced) && replaced !== launched);
  }

  @TestMethod
  public async readsATeammatesWakeReachFromTheTeammatesOwnAccountAndNoAccountOnceTheTeammateIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.sharedServerUnavailable = () => null;
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, alice.providerId, true));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    const shown = async (): Promise<string> => {
      const reach = await turn?.reachAsync();
      return `${reach?.provider?.label ?? "none"}:${reach?.sharedServers.map(t => t.name).join("+")}`;
    };

    const own = await shown();
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    await host.teammates.deleteAsync(new TeammateIdParams(alice.id));
    const gone = await shown();

    Assert.areEqual("Alice:search,none:", [own, gone].join(","));
  }

  @TestMethod
  public async readsAWakesReachFromTheAccountItsReplyUsedOnceItsChatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), new RequestedSettings("fake", null, null), work.id));
    await host.engine.waitForIdle();
    const turn = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    turn?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    const reach = await turn?.reachAsync();

    Assert.areEqual("Work", reach?.provider?.label);
  }

  @TestMethod
  public async tellsTheAdapterTheSessionsOfAChatsRepliesStillRunningOnceTheChatPlansFirstAgainSoItsOpenQueriesPlanBeforeTheyWake(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const send = async (chatId: string, task: boolean): Promise<void> => {
      host.adapter.afterDetails = task ? () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve())) : null;
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Start", null, null),
        new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    };
    await send(chat.id, false);
    host.adapter.unresumable = ["session-1"];
    await send(chat.id, true);
    await send(other.id, true);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(other.id, true));

    await host.engine.planFirstAsync(chat.id);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    host.adapter.planMode = null;
    await host.engine.planFirstAsync(chat.id);

    Assert.areEqual(JSON.stringify([["session-2"]]), JSON.stringify(host.adapter.plannedSessions));
  }

  @TestMethod
  @TestData("confirmed")
  @TestData("refused")
  @TestData("failed")
  @TestData("absent")
  @TestData("planning")
  @TestData("approved")
  public async stopsAndResetsARunningReplyWhoseProviderDoesntConfirmItsSwitchToPlanningOnceTheChatPlansFirst(answer: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const closed: string[] = [];
    host.adapter.closeSessions = (ids): Promise<void> => {
      closed.push(...ids);
      return Promise.resolve();
    };
    const chat = await host.createChatAsync();
    host.adapter.afterDetails = () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve()));
    if (answer === "approved")
      host.adapter.extraDetails = [new TurnDetail(DetailKind.Plan, "Rename the parser", new ReplyPlan([], null, "Rename the parser", false, true).toJson(),
        null)];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null), new RequestedSettings("fake", null, null, null,
      answer === "planning" || answer === "approved" ? "plan" : "ask"), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.refusedPlans = answer === "refused" ? ["session-1"] : [];
    host.adapter.planFailure = answer === "failed" ? new Error("The switch timed out") : null;
    if (answer === "absent" || answer === "planning" || answer === "approved")
      delete host.adapter.plansFirst;

    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);

    const reply = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    const note = reply?.details.findLast(t => t.kind === DetailKind.Note)?.text;
    const stopped = answer !== "confirmed" && answer !== "planning";
    Assert.areEqual(stopped ? Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName) : "undefined", String(note));
    Assert.areEqual(stopped ? "session-1" : String.empty, closed.join(","));
    Assert.areEqual(stopped ? "null" : "session-1", String((await host.chats.listMembersAsync(new ChatIdParams(chat.id)))[0]?.nativeSessionId));
    Assert.areEqual(answer === "failed", host.log.lines.includes(Resources.formatPlanFirstSwitchFailed("fake", "Error")));
  }

  @TestMethod
  public async startsATeammatesNextReplyInANewSessionWhenItsProviderRefusesToPlanItsRunningReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    host.adapter.afterDetails = () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve()));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.afterDetails = null;
    host.adapter.refusedPlans = ["session-1"];

    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("null", String(Listed.at(host.adapter.requests, -1).resumeNativeSessionId));
  }

  @TestMethod
  public async stopsEveryWriterOfAChatThatPlansFirstWhenAnotherOfItsRepliesFinishedBeforeTheSwitchSoItsClosedRunCantKeepTheRestGoing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    delete host.adapter.plansFirst;
    const signals: AbortSignal[] = [];
    host.adapter.holdTurn = (request, signal) => {
      if (request.provider?.label !== "Bob")
        return Promise.resolve();
      return WakeTurnsTests.untilStopped(signals, signal);
    };
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const bob = await WakeTurnsTests.teammateAsync(host, "Bob");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob start", null, null, [], [alice.id, bob.id]));
    const first = sent.replies.find(t => t.teammateId === alice.id)?.id ?? String.empty;
    await host.until("the first reply's end and the second turn", async () => signals.length === 1
      && (await host.messages.findAsync(first))?.status === MessageStatus.Completed);

    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(`undefined,${Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName)}`,
      await WakeTurnsTests.lastNotesAsync(host, sent, [alice.id, bob.id]));
    Assert.areEqual(true, Listed.at(signals, 0).aborted);
    Assert.areEqual(false, host.log.lines.some(t => t.includes("A step stopping reply")));
  }

  @TestMethod
  public async stopsAWriterWhoseProviderCantSwitchWhileAnotherProvidersSwitchIsStillPendingSoAStalledProviderDelaysNoOtherStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    const switching = Promise.withResolvers<readonly string[]>();
    host.adapter.plansFirst = () => switching.promise;
    host.adapter.afterDetails = () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve()));
    const other = new FakeProviderAdapter("other");
    WakeTurnsTests.plans(other);
    delete other.plansFirst;
    const signals: AbortSignal[] = [];
    other.holdTurn = (_request, signal) => WakeTurnsTests.untilStopped(signals, signal);
    host.registry.register(other);
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const provider = await host.createProviderAsync("other", "Other");
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, null, null));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob start", null, null, [], [alice.id, bob.id]));
    await host.until("both turns", () => signals.length === 1 && host.adapter.requests.length === 1);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    const planning = host.engine.planFirstAsync(chat.id);
    await host.until("the stop of the reply that can't switch", () => Listed.at(signals, 0).aborted);
    switching.resolve([]);
    await planning;
    await host.engine.waitForIdle();

    Assert.areEqual(`undefined,${Resources.formatPlanFirstNotConfirmed(other.descriptor.displayName)}`,
      await WakeTurnsTests.lastNotesAsync(host, sent, [alice.id, bob.id]));
  }

  @TestMethod
  public async resetsARefusedSessionBeforeStoppingItsReplySoATurnQueuedBehindItStartsInANewSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = ["session-1"];
    const signals: AbortSignal[] = [];
    host.adapter.holdTurn = (request, signal) => request === host.adapter.requests[0] ? WakeTurnsTests.untilStopped(signals, signal) : Promise.resolve();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.until("the held turn", () => signals.length === 1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]),
      MessageDelivery.Queue));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    await host.engine.planFirstAsync(chat.id);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("null", String(Listed.at(host.adapter.requests, 1).resumeNativeSessionId));
  }

  @TestMethod
  @TestData("confirmed")
  @TestData("refused")
  @TestData("failed")
  @TestData("absent")
  public async abortsTheLiveTurnOfAReplyWhoseProviderDoesntConfirmItsSwitchToPlanningAndLeavesAConfirmedOneRunning(answer: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = answer === "refused" ? ["session-1"] : [];
    host.adapter.planFailure = answer === "failed" ? new Error("The switch timed out") : null;
    if (answer === "absent")
      delete host.adapter.plansFirst;
    const signals: AbortSignal[] = [];
    host.adapter.holdTurn = (_request, signal) => WakeTurnsTests.untilStopped(signals, signal);
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
    await host.adapter.requested(1);
    await host.until("the held turn", () => signals.length === 1);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    await host.engine.planFirstAsync(chat.id);
    const aborted = Listed.at(signals, 0).aborted;
    if (!aborted)
      await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    await host.engine.waitForIdle();

    Assert.areEqual(answer !== "confirmed", aborted);
  }

  @TestMethod
  public async logsAStepThatFailsWhileStoppingAnUnconfirmedReplyAndStillStopsItWithItsNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = ["session-1"];
    host.adapter.closeSessions = (): Promise<void> => Promise.reject(new Error("The session could not be closed"));
    const signals: AbortSignal[] = [];
    host.adapter.holdTurn = (_request, signal) => WakeTurnsTests.untilStopped(signals, signal);
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
    await host.until("the held turn", () => signals.length === 1);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    await host.engine.planFirstAsync(chat.id);
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    Assert.areEqual(MessageStatus.Cancelled, reply?.status);
    Assert.areEqual(Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName),
      String(reply?.details.findLast(d => d.kind === DetailKind.Note)?.text));
    Assert.areEqual(true, host.log.lines.includes(Resources.formatPlanFirstStopFailed(Listed.at(sent.replies, 0).id, "Error")));
  }

  @TestMethod
  @TestData("confirmed")
  @TestData("refused")
  @TestData("failed")
  @TestData("absent")
  @TestData("readOnly")
  public async stopsAReplyWhoseProviderDoesntConfirmATurnThatStartedAfterPlanFirstTurnedOnResettingAndClosingItsSession(answer: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = answer === "refused" || answer === "readOnly" ? ["session-1"] : [];
    if (answer === "readOnly")
      host.adapter.modeIds = ["plan", "ask"];
    host.adapter.planFailure = answer === "failed" ? new Error("The switch timed out") : null;
    if (answer === "absent")
      delete host.adapter.plansFirst;
    const closed: string[] = [];
    host.adapter.closeSessions = sessions => {
      closed.push(...sessions);
      return Promise.resolve();
    };
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    WakeTurnsTests.turnsOnPlanFirstAtLaunch(host, chat.id);

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const stopped = answer !== "confirmed" && answer !== "readOnly";
    Assert.areEqual(JSON.stringify([stopped ? MessageStatus.Cancelled : MessageStatus.Completed, stopped, stopped ? ["session-1"] : [],
      stopped ? null : "session-1"]), JSON.stringify([reply?.status,
      reply?.details.findLast(d => d.kind === DetailKind.Note)?.text === Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName), closed,
      member?.nativeSessionId]));
  }

  @TestMethod
  @TestData("confirmed")
  @TestData("refused")
  @TestData("absent")
  @TestData("planning")
  @TestData("off")
  public async stopsAWakeBeforeItsProviderSendsItWhenPlanFirstTurnedOnAfterItsModeWasReadAndItsProviderDoesntConfirmIt(answer: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    const closed: string[] = [];
    host.adapter.closeSessions = sessions => {
      closed.push(...sessions);
      return Promise.resolve();
    };
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.refusedPlans = answer === "confirmed" ? [] : ["session-1"];
    if (answer === "absent")
      delete host.adapter.plansFirst;
    if (answer === "planning")
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    const turn = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(host.adapter), new TurnWake(null, null));
    const followed = Promise.withResolvers<void>();
    let interrupted = false;
    turn.onInterrupt(() => { interrupted = true; });
    turn.onFollowed(followed.resolve);
    await followed.promise;
    if (answer !== "off" && answer !== "planning") {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      await host.engine.planFirstAsync(chat.id);
    }
    await turn.onStartedAsync(new TurnStart("session-1", true, null));
    const stopsBeforeItsTurn = interrupted;
    turn.end(new TurnResult(stopsBeforeItsTurn ? TurnOutcome.Interrupted : TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null),
      null, null, null, null, null, !stopsBeforeItsTurn));
    await host.engine.waitForIdle();

    const reply = (await WakeTurnsTests.messagesAsync(host, await WakeTurnsTests.chatAsync(host, chat.id)))
      .findLast(t => t.author === MessageAuthor.Provider);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const stopped = answer === "refused" || answer === "absent";
    Assert.areEqual(JSON.stringify([stopped, stopped ? MessageStatus.Cancelled : MessageStatus.Completed, stopped, stopped ? ["session-1"] : [],
      stopped ? null : "session-1"]), JSON.stringify([stopsBeforeItsTurn, reply?.status,
      reply?.details.findLast(t => t.kind === DetailKind.Note)?.text === Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName), closed,
      member?.nativeSessionId]));
  }

  @TestMethod
  public async leavesAReplyThePersonStoppedWhileItsStartWasBeingConfirmedItsSessionAndNamesNoOtherReason(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    const closed: string[] = [];
    host.adapter.closeSessions = sessions => {
      closed.push(...sessions);
      return Promise.resolve();
    };
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    WakeTurnsTests.turnsOnPlanFirstAtLaunch(host, chat.id);
    const asked = Promise.withResolvers<void>();
    const switching = Promise.withResolvers<readonly string[]>();
    host.adapter.plansFirst = () => {
      asked.resolve();
      return switching.promise;
    };
    const stopped = Promise.withResolvers<void>();
    const runTurn = host.adapter.runTurn.bind(host.adapter);
    host.adapter.runTurn = (request, listener, signal) => {
      signal.addEventListener("abort", () => stopped.resolve(), { once: true });
      return runTurn(request, listener, signal);
    };

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    const id = Listed.at(sent.replies, 0).id;
    await asked.promise;
    const stopping = host.engine.cancelAsync(new MessageIdParams(id));
    await stopped.promise;
    switching.resolve(["session-1"]);
    await stopping;
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(id);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, false, [], "session-1"]), JSON.stringify([reply?.status,
      reply?.details.some(t => t.text === Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName)), closed, member?.nativeSessionId]));
  }

  @TestMethod
  @TestData("late")
  @TestData("at once")
  public async logsEachStepThatFailsWhileStoppingAReplyWhoseStartIsntConfirmedAndStillStopsItWithItsNote(failure: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = ["session-1"];
    host.adapter.closeSessions = (): Promise<void> => {
      const error = new Error("The session could not be closed");
      if (failure === "at once")
        throw error;
      return Promise.reject(error);
    };
    const setMemberSession = host.chats.setMemberSessionAsync.bind(host.chats);
    host.chats.setMemberSessionAsync = (params, session, resumed, account, transaction) => Object.isNull(session)
      ? Promise.reject(new Error("The session could not be reset")) : setMemberSession(params, session, resumed, account, transaction);
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    WakeTurnsTests.turnsOnPlanFirstAtLaunch(host, chat.id);

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const id = Listed.at(sent.replies, 0).id;
    const reply = await host.messages.findAsync(id);
    Assert.areEqual(MessageStatus.Cancelled, reply?.status);
    Assert.areEqual(Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName),
      String(reply?.details.findLast(d => d.kind === DetailKind.Note)?.text));
    Assert.areEqual(2, host.log.lines.filter(t => t === Resources.formatPlanFirstStartStopFailed(id, "Error")).length);
  }

  @TestMethod
  public async leavesTheSessionOfAReplyThatFinishedWhileItsSwitchWasPendingSoTheTurnQueuedBehindItKeepsWhatItResumed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    const asked = Promise.withResolvers<void>();
    const switching = Promise.withResolvers<readonly string[]>();
    host.adapter.plansFirst = () => {
      asked.resolve();
      return switching.promise;
    };
    const held = Promise.withResolvers<void>();
    const finishing = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => {
      if (request !== host.adapter.requests[0])
        return Promise.resolve();
      held.resolve();
      return finishing.promise;
    };
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await held.promise;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]),
      MessageDelivery.Queue));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    const planning = host.engine.planFirstAsync(chat.id);
    await asked.promise;
    finishing.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    switching.resolve(["session-1"]);
    await planning;
    await host.engine.waitForIdle();

    const first = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    Assert.areEqual(MessageStatus.Completed, first?.status);
    Assert.areEqual("session-1", String(Listed.at(host.adapter.requests, 1).resumeNativeSessionId));
    Assert.areEqual("session-1", String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.nativeSessionId));
  }

  @TestMethod
  public async stopsARefusedReplyATaskKeepsOpenWithoutResettingTheNewerSessionItsTeammateMovedTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    WakeTurnsTests.plans(host.adapter);
    host.adapter.refusedPlans = ["session-1"];
    host.adapter.unresumable = ["session-1"];
    host.adapter.afterDetails = () => host.adapter.requests.length === 1
      ? host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve())) : Promise.resolve();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const first = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    await host.engine.planFirstAsync(chat.id);

    const reply = await host.messages.findAsync(Listed.at(first.replies, 0).id);
    Assert.areEqual(Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName),
      String(reply?.details.findLast(t => t.kind === DetailKind.Note)?.text));
    Assert.areEqual("session-2", String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.nativeSessionId));
  }

  @TestMethod
  public async failsAWakeReplyAndClosesItsToolsWhenHandingThemToTheProviderFails(): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, tools);
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    await wake?.onToolsAsync(() => Promise.reject(new RangeError("The provider refused its tools.")));
    await host.engine.waitForIdle();
    const woken = (await WakeTurnsTests.afterAsync(host, chat.id, 0)).at(-1);

    Assert.areEqual(2, tools.opened.length);
    Assert.areEqual(1, tools.opened[1]?.ends);
    Assert.areEqual(MessageStatus.Failed, (await host.messages.findAsync(woken?.id ?? String.empty))?.status);
  }

  @TestMethod
  public async ignoresAFailedFollowOfAWakeRunAheadSoTheRunningReplyCarriesOnAndTheWakeReplyFails(): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, tools);
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice run the tests", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const own = running.replies[0];
    Assert.isDefined(own);
    await host.adapter.requested(2);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const refused = Promise.withResolvers<void>();
    const opening = mock.method(tools, "open", (): FakeTurnToolSession => {
      refused.resolve();
      throw new RangeError("The tools could not open.");
    });
    try {
      const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm test"));
      Assert.isNotNull(wake);
      await refused.promise;
      const shown = (await WakeTurnsTests.afterAsync(host, chat.id, own.sequence))[0];
      Assert.isDefined(shown);

      Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(own.id))?.status);

      await host.engine.cancelAsync(new MessageIdParams(own.id));
      const failed = await Assert.throwsAsync(() => host.engine.waitForIdle(), RangeError);

      Assert.areEqual("The tools could not open.", failed.message);
      Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(own.id))?.status);
      Assert.areEqual(MessageStatus.Failed, (await host.messages.findAsync(shown.id))?.status);
    }
    finally {
      opening.mock.restore();
    }
  }

  @TestMethod
  public async startsNoReplyForAWakeUpAfterShutdown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.engine.shutdown();

    Assert.isNull(await WakeTurnsTests.listenerOf(host.adapter).onWakeAsync(new TurnWake("item-1", "npm run dev")));
  }

  @TestMethod
  public async cancelsAWakeReplyThePersonStops(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    let interrupts = 0;
    const wake = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(host.adapter), new TurnWake("item-1", "npm run dev"));
    wake.onInterrupt(() => { interrupts += 1; });
    const shown = Listed.at(await WakeTurnsTests.afterAsync(host, chat.id, 0), -1);
    await host.until("the running wake reply", async () => (await host.messages.findAsync(shown.id))?.status === MessageStatus.Running);

    const cancelled = host.engine.cancelAsync(new MessageIdParams(shown.id));
    await host.until("the interrupt", () => interrupts > 0, new BoundingWork("the cancel", cancelled));
    wake.end(new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings("fake", null, null, null), null));
    await cancelled;

    Assert.isTrue(interrupts > 0);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(shown.id))?.status);
  }

  @TestMethod
  public async wakesTheDefaultResponderInTheModeTheChatHoldsWhenTheWakeStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass", "ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    const choose = async (mode: string): Promise<void> => {
      await host.answeredByAsync(chat.id, new RequestedSettings("fake", null, null, null, mode), provider);
    };
    await choose("bypass");
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null, null, "bypass"), provider));
    await host.engine.waitForIdle();
    await choose("ask");

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const woken = (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1);

    Assert.areEqual("ask", wake?.mode);
    Assert.areEqual("ask", woken?.provenance?.requested.mode);
  }

  @TestMethod
  public async wakesTheDefaultResponderAfterItsOwnCommandInTheModeTheChatHoldsWhenTheCommandEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass", "ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.turnTexts = [["Started."], ["Thanks."]];
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    const choose = async (mode: string): Promise<void> => {
      await host.answeredByAsync(chat.id, new RequestedSettings("fake", null, null, null, mode), provider);
    };
    await choose("bypass");
    let started = false;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (started || Object.isNull(token))
        return;
      started = true;
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test"));
    };
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Test it", null, null),
      new RequestedSettings("fake", null, null, null, "bypass"), provider));
    await host.engine.waitForIdle();
    await choose("ask");

    host.commands.started[0]?.end(0);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const [first, woken] = host.adapter.requests;
    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1);

    Assert.areEqual("bypass,ask,ask", [first?.requested.mode, woken?.requested.mode, reply?.provenance?.requested.mode].join());
  }

  @TestMethod
  public async wakesATeammateInTheModeTheChatHoldsForItWhenTheWakeStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass", "ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "bypass"));
    const unrestricted = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    unrestricted?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "ask"));

    const restricted = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-2", "npm test"));
    restricted?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const woken = (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1);

    Assert.areEqual("bypass", unrestricted?.mode);
    Assert.areEqual("ask", restricted?.mode);
    Assert.areEqual("ask", woken?.provenance?.requested.mode);
  }

  @TestMethod
  public async keepsTheReplysModeForAWakeWhenAnotherTeammateAnswersInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass", "ask"];
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null, null, "bypass"), provider));
    await host.engine.waitForIdle();
    await host.answeredByAsync(chat.id, new RequestedSettings("fake", null, null, null, "ask"), (await host.createProviderAsync("fake", "Other")).id);

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("bypass", wake?.mode);
  }

  @TestMethod
  public async failsAWakeReplyWhoseStartFailsToWriteWithTheTurnsFailure(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const started: string[] = [];
    FailingDelivery.on(host.events, {
      onEvent: event => {
        const message = event.name === EventName.MessageUpdated ? Message.fromJson(event.payload) : null;
        if (message?.status === MessageStatus.Running && started.push(message.id) === 1)
          throw new RangeError("The window is gone.");
      }
    });

    await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    await host.engine.waitForIdle();
    const woken = await host.messages.findAsync(started[0] ?? String.empty);
    const last = woken?.details.at(-1);

    Assert.areEqual(1, started.length);
    Assert.areEqual(MessageStatus.Failed, woken?.status);
    Assert.areEqual(`${DetailKind.Error} ${Resources.formatTurnFailed("The window is gone.")}`, `${last?.kind} ${last?.text}`);
  }

  @TestMethod
  public async cancelsAStoppedWakeReplyWhoseStartFailsToWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const stops: Promise<Message>[] = [];
    FailingDelivery.on(host.events, {
      onEvent: event => {
        const message = event.name === EventName.MessageUpdated ? Message.fromJson(event.payload) : null;
        if (message?.status === MessageStatus.Running && stops.length === 0) {
          stops.push(host.engine.cancelAsync(new MessageIdParams(message.id)));
          throw new RangeError("The window is gone.");
        }
      }
    });

    await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    await host.engine.waitForIdle();
    const stopped = await Promise.all(stops);

    Assert.areEqual(1, stopped.length);
    Assert.areEqual(MessageStatus.Cancelled, stopped[0]?.status);
    Assert.isFalse(stopped[0]?.details.some(t => t.kind === DetailKind.Error) ?? true);
  }

  @TestMethod
  public async cancelsAWakeReplyStoppedAfterItsCompletedWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const stops: Promise<Message>[] = [];
    host.events.subscribe({
      onEvent: event => {
        const message = event.name === EventName.MessageUpdated ? Message.fromJson(event.payload) : null;
        if (message?.status === MessageStatus.Completed && stops.length === 0)
          stops.push(host.engine.cancelAsync(new MessageIdParams(message.id)));
      }
    });

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const stopped = await Promise.all(stops);

    Assert.areEqual(1, stopped.length);
    Assert.areEqual(MessageStatus.Cancelled, stopped[0]?.status);
  }

  @TestMethod
  public async startsNoReplyForAWakeUpWhoseProviderOrWhoseKindsUsualProviderIsDisabled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const usual = new FakeProviderAdapter("usual", false, false, join(host.directory.path, "profiles", "Home"));
    host.registry.register(usual);
    const home = await host.createProviderAsync("usual", "Home");
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it too", null, null),
      new RequestedSettings("usual", null, null), home.id));
    await host.engine.waitForIdle();
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(home.id, false));

    Assert.isNull(await WakeTurnsTests.listenerOf(host.adapter).onWakeAsync(new TurnWake("item-1", "npm run dev")));
    Assert.isNull(await WakeTurnsTests.listenerOf(usual).onWakeAsync(new TurnWake("item-2", "npm test")));
    Assert.areEqual(4, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
  }

  @TestMethod
  public async startsNoReplyForAWakeUpInAChatThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.isNull(await WakeTurnsTests.listenerOf(host.adapter).onWakeAsync(new TurnWake("item-1", "npm run dev")));
  }

  @TestMethod
  public async startsNoReplyForAWakeUpOfATeammateRemovedFromTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    const before =(await WakeTurnsTests.afterAsync(host, chat.id, 0)).length;
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.isNull(await listener.onWakeAsync(new TurnWake("item-1", "npm run dev")));
    Assert.areEqual(before, (await WakeTurnsTests.afterAsync(host, chat.id, 0)).length);
  }

  @TestMethod
  public async startsANewReplyForAHandOffToATeammateWhoseWakeReplyWaitsRatherThanJoiningIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const bob = await WakeTurnsTests.teammateAsync(host, "Bob");
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    host.adapter.turnTexts = [["Started."], ["@Bob please look"], ["Looked."]];
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob start the server", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const listener = WakeTurnsTests.listenerOf(host.adapter);
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 2)
        (await WakeTurnsTests.wakeAsync(listener, new TurnWake("item-1", "npm run dev", false, null, false, true)))
          .end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    };
    const asked = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check it", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const askedReply = Listed.at(asked.replies, 0);
    const all = await WakeTurnsTests.messagesAsync(host, await WakeTurnsTests.afterAsync(host, chat.id, askedReply.sequence));
    const woken = Listed.at(all, 0);
    const handed = Listed.at(all, 1);
    Assert.areEqual(0, all.slice(2).length);
    Assert.areEqual("Started when the background task `npm run dev` ended.", Listed.at(woken.details, 0).text);
    Assert.areEqual(`${bob.id},${bob.id}`, [woken.teammateId, handed.teammateId].join(","));
    Assert.areEqual(askedReply.id, handed.inReplyTo);
    Assert.areEqual(MessageStatus.Completed, handed.status);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.endsWith("\n\n@Alice hands off to you:\n\n@Bob please look"));
  }

  @TestMethod
  public async routesTheSenderTokenOfTheTurnWhoseProcessRunsTheWakeToTheWakeReplyOnlyWhileItRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const first = WakeTurnsTests.senderOf(host.adapter.requests[0]);
    const before = await WakeTurnsTests.refusalOf(host, first);

    const wake = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(host.adapter), new TurnWake("item-1", "npm run dev"));
    const own = SenderEnvironment.read(wake.environment);
    Assert.isNotNull(own);
    const adopted = [wake.adoptSender(own), wake.adoptSender(first), wake.adoptSender(first)];
    const during = await host.engine.waitSubAgents(new SubAgentWaitParams(first, [], 1));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.senderTurnEnded, before);
    Assert.areEqual(JSON.stringify([false, true, false]), JSON.stringify(adopted));
    Assert.areEqual(0, during.ended.length + during.running.length);
    Assert.areEqual(Resources.senderTurnEnded, await WakeTurnsTests.refusalOf(host, first));
    Assert.isFalse(wake.adoptSender(first));
  }

  @TestMethod
  public async routesTheSenderTokenALaterTurnsProcessStillHoldsToThatTurnsReplyOnlyWhileItRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const first = WakeTurnsTests.senderOf(host.adapter.requests[0]);
    const adopted: boolean[] = [];
    const during: number[] = [];
    host.adapter.holdTurn = async request => {
      adopted.push(request.adoptSender(WakeTurnsTests.senderOf(request)), request.adoptSender(first), request.adoptSender(first));
      const waited = await host.engine.waitSubAgents(new SubAgentWaitParams(first, [], 1));
      during.push(waited.ended.length + waited.running.length);
    };

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Again", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([false, true, false]), JSON.stringify(adopted));
    Assert.areEqual(JSON.stringify([0]), JSON.stringify(during));
    Assert.areEqual(Resources.senderTurnEnded, await WakeTurnsTests.refusalOf(host, first));
    Assert.isFalse(host.adapter.requests[1]?.adoptSender(first) ?? true);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async tellsEachTurnWhetherThePersonLetsItsChatCompactWhileIdle(on: boolean): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, () => on);
    const chat = await host.createChatAsync();

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Look", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(String(on), host.adapter.requests.map(t => t.compactsWhenIdle).join(","));
  }

  @TestMethod
  public async showsAnIdleCompactionAsAReplyWithItsOwnNoteAndEndsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);

    const wake = (await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null, true))) ?? null;
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    const shown = (await WakeTurnsTests.chatAsync(host, chat.id)).at(-1);
    Assert.isNotNull(wake);
    Assert.areEqual(3, (await WakeTurnsTests.chatAsync(host, chat.id)).length);
    Assert.areEqual(MessageStatus.Completed, shown?.status);
    Assert.areEqual(JSON.stringify([[DetailKind.Note, Resources.idleCompactionNote, { source: "wake", idleCompaction: true }]]),
      JSON.stringify(shown?.details.map(t => [t.kind, t.text, t.payload])));
  }

  @TestMethod
  public async compactsAnIdleChatForAnEngineThatKeepsNoBackgroundTasks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);
    await engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Look", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await engine.waitForIdle();

    const wake = (await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null, true))) ?? null;
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await engine.waitForIdle();

    const shown = (await WakeTurnsTests.chatAsync(host, chat.id)).at(-1);
    Assert.isNotNull(wake);
    Assert.areEqual(3, (await WakeTurnsTests.chatAsync(host, chat.id)).length);
    Assert.areEqual(MessageStatus.Completed, shown?.status);
    Assert.areEqual(Resources.idleCompactionNote, shown?.details[0]?.text);
  }

  @TestMethod
  public async refusesAnIdleCompactionOnceThePersonTurnedItOffAfterTheTurn(): Promise<void> {
    let on = true;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, () => on);
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);
    on = false;

    Assert.isNull((await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null, true))) ?? null);
    Assert.areEqual(2, (await WakeTurnsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  public async refusesAnIdleCompactionOfAChatWhoseSessionWasResetButStillWakesItForATask(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    const listener = host.adapter.lastListener;

    const refused = (await listener?.onWakeAsync(new TurnWake(null, null, true))) ?? null;
    const woken = (await listener?.onWakeAsync(new TurnWake("t1", "npm test"))) ?? null;
    woken?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isNull(refused);
    Assert.isNotNull(woken);
  }

  @TestMethod
  public async refusesAnIdleCompactionWhileABackgroundTaskOfTheChatRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await WakeTurnsTests.answered(host, chat.id);
    await host.tasks.startAsync(chat.id, sent, "fake", new TaskStart("t1", "npm run dev", () => Promise.resolve()));

    Assert.isNull((await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null, true))) ?? null);
    Assert.areEqual(2, (await WakeTurnsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  public async refusesAnIdleCompactionWhileAReplyOfTheChatRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);
    const listener = host.adapter.lastListener;
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Again", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const reply = running.replies.at(0)?.id ?? null;
    await host.until("the running reply", async () => !Object.isNull(reply) && (await host.messages.findAsync(reply))?.status === MessageStatus.Running);

    Assert.isNull((await listener?.onWakeAsync(new TurnWake(null, null, true))) ?? null);
    Assert.areEqual(4, (await WakeTurnsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  public async refusesAnIdleCompactionOfAChatThatWasDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);
    const listener = host.adapter.lastListener;
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.isNull((await listener?.onWakeAsync(new TurnWake(null, null, true))) ?? null);
  }

  @TestMethod
  public async refusesAnIdleCompactionWhileAHandOffGroupOfTheChatRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const alice = await WakeTurnsTests.teammateAsync(host, "Alice");
    const bob = await WakeTurnsTests.teammateAsync(host, "Bob");
    host.adapter.turnTexts = [["Done."], ["@Bob please look"], ["Looked."]];
    await WakeTurnsTests.answered(host, chat.id);
    const listener = host.adapter.lastListener;
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("please look") ? held.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.until("Bob's running reply", async () => (await WakeTurnsTests.chatAsync(host, chat.id))
      .some(t => t.teammateId === bob.id && t.status === MessageStatus.Running));

    const refused = (await listener?.onWakeAsync(new TurnWake(null, null, true))) ?? null;
    held.resolve();
    await host.engine.waitForIdle();

    Assert.isNull(refused);
    Assert.isFalse((await WakeTurnsTests.chatAsync(host, chat.id)).some(t => t.details.some(u => u.text === Resources.idleCompactionNote)));
  }

  @TestMethod
  public async refusesAnIdleCompactionWhileAQuestionOfTheChatWaitsForItsAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WakeTurnsTests.answered(host, chat.id);
    const listener = host.adapter.lastListener;
    host.adapter.questionAsk = new QuestionAsk("req-q", "AskUserQuestion", [new ApprovalQuestion("platform", "Platform", "Which platform?",
      [new QuestionOption("Desktop app", "The window"), new QuestionOption("Web", "A browser")], false, false, false)]);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Ask me", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.until("the question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);

    Assert.isNull((await listener?.onWakeAsync(new TurnWake(null, null, true))) ?? null);
    Assert.areEqual(MessageStatus.AwaitingApproval, (await WakeTurnsTests.chatAsync(host, chat.id)).at(-1)?.status);
  }

  @TestMethod
  public async wakesAReplyATeammatesSendStartedWithoutAProviderUnlessItsKindsUsualProviderIsDisabled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const third = await host.createChatAsync(project);
    const other = new FakeProviderAdapter("other");
    const usual = new FakeProviderAdapter("usual", false, false, join(host.directory.path, "profiles", "Home"));
    host.registry.register(other);
    host.registry.register(usual);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    other.modeIds = ["bypass"];
    other.unrestrictedModes = ["bypass"];
    usual.modeIds = ["bypass"];
    usual.unrestrictedModes = ["bypass"];
    const home = await host.createProviderAsync("usual", "Home");
    const alice = Listed.at(await WakeTurnsTests.teamAsync(host, "Alice"), 0);
    const watched = await WakeTurnsTests.sendAs(host, alice, first.id, second.id, "Watch it", new RequestedSettings("other", null, null));
    await WakeTurnsTests.sendAs(host, alice, first.id, third.id, "Watch it too", new RequestedSettings("usual", null, null));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(home.id, false));

    const wake = await WakeTurnsTests.wakeAsync(WakeTurnsTests.listenerOf(other), new TurnWake("item-1", "npm run dev"));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("other", null, null, null), null));
    await host.engine.waitForIdle();

    const woken = Listed.at(await host.messages.listAsync(new MessageListParams(second.id, null)), 2);
    Assert.areEqual(Listed.at(watched.replies, 0).id, woken.inReplyTo);
    Assert.isNull(woken.teammateId);
    Assert.isNotNull(woken.provenance);
    Assert.isNull(woken.provenance.providerId);
    Assert.areEqual(MessageStatus.Completed, woken.status);
    Assert.isNull(await WakeTurnsTests.listenerOf(usual).onWakeAsync(new TurnWake("item-2", "npm test")));
    Assert.areEqual(2, (await host.messages.listAsync(new MessageListParams(third.id, null))).length);
  }

  private static senderOf(request: TurnRequest | undefined): string {
    const token = SenderEnvironment.read(request?.environment ?? {});
    Assert.isNotNull(token);
    return token;
  }

  private static listenerOf(adapter: FakeProviderAdapter): ITurnListener {
    const listener = adapter.lastListener;
    Assert.isNotNull(listener);
    return listener;
  }

  private static async wakeAsync(listener: ITurnListener, wake: TurnWake): Promise<WakeTurn> {
    const turn = await listener.onWakeAsync(wake);
    Assert.isNotNull(turn);
    return turn;
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const found = await host.messages.findAsync(id);
    Assert.isNotNull(found);
    return found;
  }

  private static async messagesAsync(host: CoreHost, outlines: readonly Message[]): Promise<Message[]> {
    const found: Message[] = [];
    for (const outline of outlines)
      found.push(await WakeTurnsTests.messageAsync(host, outline.id));
    return found;
  }

  private static async refusalOf(host: CoreHost, token: string): Promise<string> {
    return (await Assert.throwsAsync(() => host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 1)), ServiceException)).message;
  }

  private static async lastNotesAsync(host: CoreHost, sent: MessageSendResult, teammateIds: readonly string[]): Promise<string> {
    const replies = await Promise.all(sent.replies.map(t => host.messages.findAsync(t.id)));
    return teammateIds.map(id => String(replies.find(t => t?.teammateId === id)?.details.findLast(d => d.kind === DetailKind.Note)?.text)).join(",");
  }

  private static untilStopped(signals: AbortSignal[], signal: AbortSignal): Promise<void> {
    signals.push(signal);
    ChangeSignal.notify();
    return new Promise(resolve => signal.addEventListener("abort", () => {
      ChangeSignal.notify();
      resolve();
    }, { once: true }));
  }

  private static turnsOnPlanFirstAtLaunch(host: CoreHost, chatId: string): void {
    const runTurn = host.adapter.runTurn.bind(host.adapter);
    let turnedOn = false;
    host.adapter.runTurn = async (request, listener, signal) => {
      if (!request.isolated && !turnedOn) {
        turnedOn = true;
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chatId, true));
        await host.engine.planFirstAsync(chatId);
      }
      return await runTurn(request, listener, signal);
    };
  }

  private static plans(adapter: FakeProviderAdapter): void {
    adapter.modeIds = ["ask", "plan"];
    adapter.readOnlyModes = ["plan"];
    adapter.planMode = "plan";
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const provider = await host.createProviderAsync("fake", name);
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, null, null));
  }

  private static afterAsync(host: CoreHost, chatId: string, sequence: number): Promise<readonly Message[]> {
    return host.messages.listOutlinesAsync(chatId, sequence);
  }

  private static async findAllAsync(host: CoreHost, outlines: readonly Message[]): Promise<(Message | null)[]> {
    const found: (Message | null)[] = [];
    for (const outline of outlines)
      found.push(await host.messages.findAsync(outline.id));
    return found;
  }

  private static async answered(host: CoreHost, chatId: string): Promise<string> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Look", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    return sent.replies.at(0)?.id ?? sent.sent.id;
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async sendAs(host: CoreHost, teammate: Teammate, fromId: string, toId: string, text: string, settings: RequestedSettings): Promise<MessageSendResult> {
    const sent: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, -1).environment);
      const sending = host.engine.sendAsync(await host.askAsync(new MessageSendParams(toId, text, null, null, [], [], null, token), settings, null));
      sent.push(sending);
      await sending;
    };
    await host.engine.sendAsync(new MessageSendParams(fromId, `@${teammate.name} go`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
    host.adapter.afterDetails = null;
    const result = await Listed.at(sent, 0);
    await host.engine.waitForIdle();
    return result;
  }
}
