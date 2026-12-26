/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, MovableCommand, QuestionAsk, SharedMcpFailure, SharedMcpFailureKind, TaskEnd, TaskStart, TurnDetail, TurnOutcome, TurnResult, TurnRetry,
  TurnStart, TurnSteer, TurnTools, TurnWake, WakeReach, WakeTurn } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, AuthStatus, BackgroundTaskStatus, DetailKind, HiddenRequest,
  ObservedSettings, Provider, QuestionAnswer, QuestionOption, ReplyUsage, SharedMcpServerDefinition, SharedMcpTransport, SteerHold } from "@noldova/teamrun.protocol";
import { ClaudeDiagnostics, ClaudeHiddenListener, ClaudeHiddenWake, DeltaStream, ProviderRefusedException, Resources, SecretMask }
  from "@noldova/teamrun.providers";

import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";

@TestClass
export class ClaudeHiddenListenerTests {
  private static readonly key: string = "sk-hidden-listener-key";
  private static readonly longKey: string = "sk-ant-api03-placeholder0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJ-notakey";

  @TestMethod
  public async hidesTheKeyInEveryTextItPassesOnAndInEveryFailureOfAStopOrSteer(): Promise<void> {
    const key = ClaudeHiddenListenerTests.key;
    const inner = new RecordingTurnListener();
    const steers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    const holds: (SteerHold | null | undefined)[] = [];
    inner.onSteerable = (t, hold) => {
      steers.push(t);
      holds.push(hold);
    };
    inner.wakeTurn = new WakeTurn({});
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());

    await hidden.onStartedAsync(new TurnStart(null, false));
    await hidden.onDetailAsync(new TurnDetail(DetailKind.Note, `note ${key}`, { [key]: [`payload ${key}`, 1] }, "item", null));
    hidden.onThinking();
    hidden.onCompacting(true);
    await hidden.onApprovalRequested(new ApprovalAsk("ask-1", ApprovalKind.Command, "Bash", `run ${key}`, { command: key },
      [new ApprovalOption("allow", `Allow ${key}`, ApprovalOutcome.Approved, ApprovalScope.Once)], false, new HiddenRequest(`run ${key}`, { command: key })));
    const question = new QuestionAsk("question-1", "AskUserQuestion", [new ApprovalQuestion("1", "Key", `Use ${key}?`, [new QuestionOption(`yes ${key}`, "")],
      false, false, false)]);
    await hidden.onQuestionsAsked(question);
    await hidden.onQuestionsPostedAsync(question);
    await hidden.onObservedAsync(new ObservedSettings("claude", null, null, null));
    await hidden.onUsageAsync(new ReplyUsage(1, 2, null, null));
    await hidden.onPlanUsageAsync([], "2026-12-12T00:00:00.000Z");
    await hidden.onTaskStartedAsync(new TaskStart("task-1", `serve ${key}`, () => Promise.reject(new Error(`stop refused ${key}`)), null, true,
      `serve with ${key}`));
    await hidden.onTaskStartedAsync(new TaskStart("task-3", "npm test", () => Promise.resolve()));
    hidden.onTaskOutput("task-1", `out ${key}`);
    await hidden.onTaskEndedAsync(new TaskEnd("task-1", BackgroundTaskStatus.Ended));
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", `wake ${key}`, false, `why ${key}`, false, true, ["task-1"], false, ["task-1"],
      new Map([["task-1", `check ${key}`]])));
    await hidden.onSharedServerFailedAsync(new SharedMcpFailure("p1", "Claude", "docs", SharedMcpFailureKind.Connection, `reason ${key}`));
    await hidden.onSharedServerFailedAsync(new SharedMcpFailure("p1", "Claude", "docs", SharedMcpFailureKind.Connection));
    await hidden.onTitleAsync(`title ${key}`);
    hidden.onRetrying(new TurnRetry(1, 3, `retry ${key}`));
    hidden.onRetrying(null);
    hidden.onSteerable(() => Promise.reject(new Error(`steer refused ${key}`)));
    const steered = await steers.at(-1)!(new TurnSteer("more", [])).then(() => String.empty,
      (error: unknown) => error instanceof ProviderRefusedException ? error.message : null);
    hidden.onSteerable(() => Promise.resolve(true));
    const accepted = await steers.at(-1)!(new TurnSteer("more", []));
    hidden.onSteerable(null, SteerHold.Question);
    const stopped = await inner.taskStarts[0]!.stop().then(() => String.empty,
      (error: unknown) => error instanceof ProviderRefusedException ? error.message : null);
    const shown = JSON.stringify({ details: inner.details.map(t => [t.text, t.payload]),
      asks: inner.asks.map(t => [t.summary, t.payload, t.hidden, t.options.map(o => o.label)]),
      questions: [...inner.questionAsks, ...inner.postedQuestions].map(t => t.questions.map(q => q.toJson())),
      tasks: inner.taskStarts.map(t => [t.command, t.description]),
      outputs: inner.taskOutputs, wakes: inner.wakes, failures: inner.sharedFailures.map(t => t.reason), titles: inner.titles,
      retries: inner.retries.map(t => t?.reason ?? null), steered, stopped });

    Assert.isFalse(shown.includes(key), shown);
    Assert.areEqual(`stop refused ${Resources.hiddenProcessSecret}`, stopped);
    Assert.areEqual(`steer refused ${Resources.hiddenProcessSecret}`, steered);
    Assert.isTrue(accepted);
    Assert.isNull(steers.at(-1));
    Assert.areEqual(SteerHold.Question, holds.at(-1));
    const secret = Resources.hiddenProcessSecret;
    Assert.areEqual(JSON.stringify([`note ${secret}`, { [secret]: [`payload ${secret}`, 1] }]),
      JSON.stringify([inner.details[0]!.text, inner.details[0]!.payload]));
    Assert.areEqual(JSON.stringify([[`serve ${secret}`, `serve with ${secret}`], ["npm test", null]]),
      JSON.stringify(inner.taskStarts.map(t => [t.command, t.description])));
    Assert.areEqual(JSON.stringify({ summary: `run ${secret}`, payload: { command: secret } }), JSON.stringify(inner.asks[0]?.hidden));
    Assert.isTrue(wake instanceof ClaudeHiddenWake);
    Assert.areEqual(`check ${secret}`, inner.wakes[0]?.endedTaskNames.get("task-1"));
    Assert.areEqual(JSON.stringify([true]), JSON.stringify(inner.wakes.map(t => t.waitsItsTurn && t.isSubAgent)));
    Assert.areEqual(JSON.stringify([`retry ${Resources.hiddenProcessSecret}`, null]), JSON.stringify(inner.retries.map(t => t?.reason ?? null)));
  }

  @TestMethod
  public async passesNoTitleRetryOrSteerToAListenerWithoutThemAndNoWakeWhenThereIsNone(): Promise<void> {
    const inner = new RecordingTurnListener();
    Object.assign(inner, { onTitleAsync: undefined, onRetrying: undefined });
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());

    await hidden.onTitleAsync("title");
    hidden.onRetrying(new TurnRetry(1, 3, "busy"));
    hidden.onSteerable(null);
    const wake = await hidden.onWakeAsync(new TurnWake(null, null, false, null, false, false, ["task-1", "task-2"], false, ["task-2"]));

    Assert.isNull(wake);
    Assert.areEqual("task-1,task-2", inner.wakes.flatMap(t => t.endedTaskIds).join());
    Assert.areEqual("task-2", inner.wakes.flatMap(t => t.endedSubAgentIds).join());
    Assert.areEqual(0, inner.titles.length + inner.retries.length);
  }

  @TestMethod
  public passesOnItsListenersWaitForASecretWhenThereIsOne(): void {
    const inner = new RecordingTurnListener();
    const held = new HeldSecretWait();
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());
    const none = hidden.secretWait;
    inner.secretWait = held.wait;
    const given = hidden.secretWait;
    Object.assign(inner, { secretWait: undefined });

    Assert.isNull(none);
    Assert.isTrue(given === held.wait);
    Assert.isNull(hidden.secretWait);
  }

  @TestMethod
  public async readsTheWakesReachEachTimeSoTheChatCanTellWhatTheWakeMayReachNow(): Promise<void> {
    const provider = new Provider("acc-1", "claude", "Home", "/profiles/acc-1", AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
    const docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
    const reaches = [new WakeReach(false, provider, [docs]), new WakeReach(true, provider, [])];
    const turn = new WakeTurn({}, false, undefined, null, () => Promise.resolve(reaches.shift() ?? null));
    const diagnostics = ClaudeHiddenListenerTests.diagnostics();
    const wake = new ClaudeHiddenWake(turn, new ClaudeHiddenListener(turn, diagnostics), diagnostics);

    const first = await wake.reachAsync();
    const second = await wake.reachAsync();

    Assert.areEqual("false:docs,true:", [first, second].map(t => `${t?.readOnly}:${t?.sharedServers.map(s => s.name).join("+")}`).join(","));
    Assert.areEqual(provider, second?.provider);
  }

  @TestMethod
  public async passesAWakesOutputHiddenToItsTargetAndLeavesItsControlToTheWakeTurn(): Promise<void> {
    const key = ClaudeHiddenListenerTests.key;
    const adopted: string[] = [];
    const turn = new WakeTurn({ NAME: "value" }, true, t => adopted.push(t) > 0, "plan");
    const target = new RecordingTurnListener();
    target.wakeTurn = new WakeTurn({});
    const diagnostics = ClaudeHiddenListenerTests.diagnostics();
    const wake = new ClaudeHiddenWake(turn, new ClaudeHiddenListener(turn, diagnostics), diagnostics);
    const events: string[] = [];
    const ended = new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", null, null, null), null);
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, []);

    wake.onInterrupt(() => events.push("interrupt"));
    wake.onFollowed(() => events.push("followed"));
    await wake.onToolsAsync(() => Promise.resolve(void events.push("tools")));
    await wake.useToolsAsync(tools);
    const result = wake.follow(target, new AbortController().signal);
    await wake.onStartedAsync(new TurnStart(null, false));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Text, `text ${key}`, null, null));
    wake.onThinking();
    wake.onCompacting(false);
    wake.onRetrying(new TurnRetry(2, 3, `retry ${key}`));
    await wake.onApprovalRequested(new ApprovalAsk("ask-2", ApprovalKind.Command, "Bash", `run ${key}`, null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]));
    const question = new QuestionAsk("question-2", "AskUserQuestion", [new ApprovalQuestion("1", "Key", `Use ${key}?`, [], false, true, false)]);
    await wake.onQuestionsAsked(question);
    await wake.onQuestionsPostedAsync(question);
    await wake.onObservedAsync(new ObservedSettings("claude", null, null, null));
    await wake.onUsageAsync(new ReplyUsage(1, 2, null, null));
    await wake.onPlanUsageAsync([], "2026-12-12T00:00:00.000Z");
    await wake.onTaskStartedAsync(new TaskStart("task-2", `serve ${key}`, () => Promise.resolve()));
    wake.onTaskOutput("task-2", `out ${key}`);
    await wake.onTaskEndedAsync(new TaskEnd("task-2", BackgroundTaskStatus.Ended));
    const next = await wake.onWakeAsync(new TurnWake("task-2", `wake ${key}`));
    await wake.onSharedServerFailedAsync(new SharedMcpFailure("p1", "Claude", "docs", SharedMcpFailureKind.Connection, `reason ${key}`));
    await target.taskStarts[0]!.stop();
    wake.cancel();
    wake.end(ended);
    const shown = JSON.stringify({ details: target.details.map(t => t.text), asks: target.asks.map(t => t.summary),
      questions: target.questionAsks.map(t => t.summary), posted: target.postedQuestions.map(t => t.summary), tasks: target.taskStarts.map(t => t.command),
      outputs: target.taskOutputs, wakes: target.wakes, failures: target.sharedFailures.map(t => t.reason),
      retries: target.retries.map(t => t?.reason ?? null) });

    Assert.areEqual(JSON.stringify(ended), JSON.stringify(await result));
    Assert.isFalse(shown.includes(key), shown);
    Assert.isTrue(shown.includes(Resources.hiddenProcessSecret), shown);
    Assert.isTrue(next instanceof ClaudeHiddenWake);
    Assert.isTrue(wake.adoptSender("token"));
    Assert.areEqual(JSON.stringify(["token"]), JSON.stringify(adopted));
    Assert.areEqual(JSON.stringify([{ NAME: "value" }, true, "plan"]), JSON.stringify([wake.environment, wake.planFirst, wake.mode]));
    Assert.areEqual(JSON.stringify(["tools", "followed", "interrupt"]), JSON.stringify(events));
  }

  @TestMethod
  public async keepsInterleavedOutputForTheSameTaskIdWithItsOwnTurnAndWake(): Promise<void> {
    const diagnostics = ClaudeHiddenListenerTests.diagnostics();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const left = new ClaudeHiddenListener(first, diagnostics);
    const right = new ClaudeHiddenListener(second, diagnostics);
    const wakeTurn = new WakeTurn({});
    first.wakeTurn = wakeTurn;
    const target = new RecordingTurnListener();
    const result = wakeTurn.follow(target, new AbortController().signal);

    left.onTaskOutput("task", "first alpha");
    right.onTaskOutput("task", "second beta");
    const wake = await left.onWakeAsync(new TurnWake("task", null));
    await right.onTaskEndedAsync(new TaskEnd("task", BackgroundTaskStatus.Ended));
    Assert.isNotNull(wake);
    await wake?.onTaskEndedAsync(new TaskEnd("task", BackgroundTaskStatus.Ended));
    wakeTurn.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", null, null, null), null));
    await result;

    Assert.areEqual("second beta", second.taskOutputs.map(t => t.text).join(String.empty));
    Assert.areEqual("first ", first.taskOutputs.map(t => t.text).join(String.empty));
    Assert.areEqual("alpha", target.taskOutputs.map(t => t.text).join(String.empty));
  }

  @TestMethod
  public async endingAnEmptyTaskCannotDrainAnotherTurnsOutputWithTheSameId(): Promise<void> {
    const diagnostics = new ClaudeDiagnostics();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const left = new ClaudeHiddenListener(first, diagnostics);
    const right = new ClaudeHiddenListener(second, diagnostics);
    diagnostics.keep(new SecretMask(ClaudeHiddenListenerTests.longKey));
    const end = new TaskEnd("task", BackgroundTaskStatus.Ended);

    left.onTaskOutput("task", "pending");
    await right.onTaskEndedAsync(end);
    await left.onTaskEndedAsync(end);
    await left.onTaskEndedAsync(end);

    Assert.areEqual(0, second.taskOutputs.length);
    Assert.areEqual(JSON.stringify(["pending"]), JSON.stringify(first.taskOutputs.map(t => t.text)));
  }

  @TestMethod
  public async holdsBackAKeySplitAcrossStreamedTextThinkingTaskOutputAndAWakeAndHidesAPieceACutLeaves(): Promise<void> {
    const key = ClaudeHiddenListenerTests.longKey;
    const diagnostics = ClaudeHiddenListenerTests.diagnostics(key);
    const inner = new RecordingTurnListener();
    const wakeTurn = new WakeTurn({});
    inner.wakeTurn = wakeTurn;
    const wakeTarget = new RecordingTurnListener();
    const wakeResult = wakeTurn.follow(wakeTarget, new AbortController().signal);
    const hidden = new ClaudeHiddenListener(inner, diagnostics);
    const stream = new DeltaStream(hidden, 1000, diagnostics);
    const shownSoFar: string[] = [];

    stream.append("text", DetailKind.Text, `says ${key.slice(0, 30)}`);
    stream.append("thinking", DetailKind.Reasoning, `thinks ${key.slice(0, 40)}`);
    stream.append("stopped", DetailKind.Text, `stops ${key.slice(0, 10)}`);
    await stream.flushAsync();
    shownSoFar.push(...inner.details.map(t => t.text));
    stream.append("text", DetailKind.Text, `${key.slice(30)} and more`);
    stream.append("thinking", DetailKind.Reasoning, key.slice(40));
    await stream.flushAsync();
    hidden.onTaskOutput("task-1", `out ${key.slice(0, 20)}`);
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", null));
    wake!.onTaskOutput("task-1", `${key.slice(20, 50)}`);
    wake!.onTaskOutput("task-1", `${key.slice(50)} done`);
    await wake!.onTaskEndedAsync(new TaskEnd("task-1", BackgroundTaskStatus.Ended));
    hidden.onTaskOutput("task-2", `cut ${key.slice(0, 40)}`);
    await hidden.onTaskEndedAsync(new TaskEnd("task-2", BackgroundTaskStatus.Ended));
    await hidden.onDetailAsync(new TurnDetail(DetailKind.Note, `failed ${key}`.slice(0, 40), null, "cut", null));
    await hidden.onDetailAsync(new TurnDetail(DetailKind.Note, `${key.slice(30)} was the rest`, null, "rest", null));
    wake!.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", null, null, null), null));
    await wakeResult;
    const outputs = [...inner.taskOutputs, ...wakeTarget.taskOutputs];
    const shown = JSON.stringify({ shownSoFar, details: inner.details.map(t => t.text), outputs });
    const secret = Resources.hiddenProcessSecret;

    Assert.isFalse(ClaudeHiddenListenerTests.showsPieceOf(shown, key), shown);
    Assert.areEqual(JSON.stringify(["says ", "thinks ", "stops "]), JSON.stringify(shownSoFar));
    Assert.areEqual(JSON.stringify([`says ${secret} and `, `thinks ${secret}`]),
      JSON.stringify(inner.details.filter(t => t.providerItemId === "text" || t.providerItemId === "thinking").map(t => t.text).slice(-2)));
    Assert.areEqual(`out ${secret} done`, outputs.filter(t => t.taskId === "task-1").map(t => t.text).join(String.empty));
    Assert.areEqual(`cut ${secret}`, outputs.filter(t => t.taskId === "task-2").map(t => t.text).join(String.empty));
    Assert.areEqual(JSON.stringify([`failed ${secret}`, `${secret} was the rest`]),
      JSON.stringify(inner.details.filter(t => t.providerItemId === "cut" || t.providerItemId === "rest").map(t => t.text)));
  }

  @TestMethod
  public async hidesTheKeyAndAPieceOfItInKindsSubAgentsQuestionsAndObservedSettingsAndAnswersClaudesOwnQuestions(): Promise<void> {
    const key = ClaudeHiddenListenerTests.longKey;
    const piece = key.slice(0, 30);
    const diagnostics = ClaudeHiddenListenerTests.diagnostics(key);
    const inner = new RecordingTurnListener();
    const wakeTurn = new WakeTurn({});
    inner.wakeTurn = wakeTurn;
    const wakeTarget = new RecordingTurnListener();
    const wakeResult = wakeTurn.follow(wakeTarget, new AbortController().signal);
    const hidden = new ClaudeHiddenListener(inner, diagnostics);
    const question = new ApprovalQuestion(`Use ${key}?`, `Key ${piece}`, `Use ${key}?`,
      [new QuestionOption(`yes ${key}`, `means ${piece}`), new QuestionOption("no", "")], false, true, false);
    const plain = new ApprovalQuestion("Which color?", "Color", "Which color?", [new QuestionOption("red", "")], false, false, false);
    inner.answers.push([new QuestionAnswer("question-1", [`yes ${Resources.hiddenProcessSecret}`], null), new QuestionAnswer("Which color?", ["red"], "dark")]);

    await hidden.onApprovalRequested(new ApprovalAsk("ask-1", ApprovalKind.Command, `mcp__${key}`, "run", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]));
    const answers = await hidden.onQuestionsAsked(new QuestionAsk("q-1", `Ask ${piece}`, [question, plain], `agent ${key}`));
    await hidden.onQuestionsPostedAsync(new QuestionAsk("q-2", "AskUserQuestion", [question], `agent ${piece}`));
    const colliding = new ApprovalQuestion("Pick", "Pick", "Pick",
      [new QuestionOption(`a ${key}`, ""), new QuestionOption(`a ${Resources.hiddenProcessSecret}`, "")], false, false, false);
    const ambiguous = await hidden.onQuestionsAsked(new QuestionAsk("q-3", "AskUserQuestion", [colliding]));
    await hidden.onQuestionsPostedAsync(new QuestionAsk("q-4", "AskUserQuestion", [colliding]));
    await hidden.onObservedAsync(new ObservedSettings(`claude ${piece}`, `model ${key}`, `effort ${piece}`, `2.1 ${key}`, false, `fast ${key}`, piece));
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", null));
    wake!.end(new TurnResult(TurnOutcome.Failed, null, new ObservedSettings("claude", `model ${key}`, null, `2.1 ${piece}`), `broke ${piece}`));
    const ended = await wakeResult;
    const shown = JSON.stringify({ asks: inner.asks.map(t => t.nativeKind), questions: [...inner.questionAsks, ...inner.postedQuestions].map(t =>
      [t.nativeKind, t.subAgent, t.summary, t.questions.map(u => u.toJson())]), observed: inner.observations, ended });

    Assert.isFalse(ClaudeHiddenListenerTests.showsPieceOf(shown, key), shown);
    Assert.areEqual(JSON.stringify([new QuestionAnswer(`Use ${key}?`, [`yes ${key}`], null).toJson(),
      new QuestionAnswer("Which color?", ["red"], "dark").toJson()]),
      JSON.stringify(answers?.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify(["question-1", "Which color?"]), JSON.stringify(inner.questionAsks[0]?.questions.map(t => t.id)));
    Assert.isNull(ambiguous);
    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([inner.questionAsks.length, inner.postedQuestions.length]));
    Assert.areEqual(`model ${Resources.hiddenProcessSecret}`, ended.observed.model);
  }

  @TestMethod
  public async passesMovableCommandsTheirSettlingAndOwedWakesOnInAReplyAndAWakeAndHidesTheKeyInARefusedMove(): Promise<void> {
    const key = ClaudeHiddenListenerTests.key;
    const diagnostics = ClaudeHiddenListenerTests.diagnostics();
    const inner = new RecordingTurnListener();
    const wakeTurn = new WakeTurn({}, false, () => false, null, undefined, () => Promise.resolve(true));
    inner.wakeTurn = wakeTurn;
    const wakeTarget = new RecordingTurnListener();
    const wakeResult = wakeTurn.follow(wakeTarget, new AbortController().signal);
    const hidden = new ClaudeHiddenListener(inner, diagnostics);
    const refuse = (): Promise<boolean> => Promise.reject(new Error(`refused for ${key}`));

    hidden.onCommandMovable(new MovableCommand("tool-1", () => Promise.resolve(true)));
    hidden.onCommandMovable(new MovableCommand("tool-2", refuse));
    hidden.onCommandSettled("tool-1");
    hidden.onWakeOwed("task-1");
    hidden.onWakeDropped(null);
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", null));
    wake!.onCommandMovable(new MovableCommand("tool-3", refuse));
    wake!.onCommandSettled("tool-3");
    wake!.onSteerable(null, SteerHold.Tool);
    const wakeHolds: (SteerHold | null | undefined)[] = [];
    wakeTarget.onSteerable = (_, hold) => {
      wakeHolds.push(hold);
    };
    wake!.onSteerable(null, SteerHold.Question);
    wake!.onWakeOwed("task-2");
    wake!.onWakeDropped("task-2");
    const moved = await inner.movables[0]!.move();
    const refused = await Assert.throwsAsync(() => inner.movables[1]!.move(), Error);
    const wakeRefused = await Assert.throwsAsync(() => wakeTarget.movables[0]!.move(), Error);
    const plansFirst = await wake!.plansFirstNowAsync();
    wake!.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", null, null, null), null));
    await wakeResult;

    Assert.areEqual(SteerHold.Question, wakeHolds.join());
    Assert.areEqual(JSON.stringify([["tool-1", "tool-2"], ["tool-1"], ["tool-3"], ["tool-3"], true]),
      JSON.stringify([inner.movables.map(t => t.toolUseId), inner.settledCommands, wakeTarget.movables.map(t => t.toolUseId), wakeTarget.settledCommands,
        moved]));
    Assert.areEqual(JSON.stringify([["task-1"], [null], ["task-2"], ["task-2"]]),
      JSON.stringify([inner.owedTasks, inner.droppedTasks, wakeTarget.owedTasks, wakeTarget.droppedTasks]));
    Assert.isFalse(refused.message.includes(key), refused.message);
    Assert.isFalse(wakeRefused.message.includes(key), wakeRefused.message);
    Assert.isTrue(plansFirst);
  }

  @TestMethod
  public async passesAPlanExitCheckAndItsConfirmationOnInAReplyAndAWakeAndRefusesTheExitWhenTheListenerDoesntCheck(): Promise<void> {
    const inner = new RecordingTurnListener();
    const wakeTurn = new WakeTurn({});
    inner.wakeTurn = wakeTurn;
    const wakeTarget = new RecordingTurnListener();
    wakeTarget.leavesPlan = false;
    void wakeTurn.follow(wakeTarget, new AbortController().signal);
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());
    const unchecked = new RecordingTurnListener();
    Object.assign(unchecked, { onPlanLeavingAsync: undefined, onPlanLeft: undefined, onWorkingMode: undefined, onCommandAlone: undefined,
      wakeTurn: new WakeTurn({}) });
    const bare = new ClaudeHiddenListener(unchecked, ClaudeHiddenListenerTests.diagnostics());

    const leaves = await hidden.onPlanLeavingAsync();
    hidden.onPlanLeft();
    hidden.onWorkingMode("default");
    hidden.onCommandAlone();
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", null));
    const wakeLeaves = await wake?.onPlanLeavingAsync();
    wake?.onPlanLeft();
    wake?.onWorkingMode("acceptEdits");
    const bareLeaves = await bare.onPlanLeavingAsync();
    bare.onPlanLeft();
    bare.onWorkingMode("default");
    bare.onCommandAlone();
    const bareWake = await bare.onWakeAsync(new TurnWake("task-2", null));
    const hiddenBare = new ClaudeHiddenWake(new WakeTurn({}), unchecked, ClaudeHiddenListenerTests.diagnostics());
    const hiddenBareLeaves = await hiddenBare.onPlanLeavingAsync();
    hiddenBare.onPlanLeft();
    hiddenBare.onWorkingMode("default");

    Assert.areEqual("true false false false 1 1 1 1 default acceptEdits", [leaves, wakeLeaves, bareLeaves, hiddenBareLeaves,
      inner.planLeavings, inner.planLefts,
      wakeTarget.planLeavings, wakeTarget.planLefts, inner.workingModes, wakeTarget.workingModes].map(String).join(" "));
    Assert.areEqual(1, inner.commandsAlone);
    Assert.isTrue(bareWake instanceof ClaudeHiddenWake);
  }

  @TestMethod
  public async letsAReminderRunInAReplyAndAWakeWhenTheListenerDoesntCheckIt(): Promise<void> {
    const unchecked = new RecordingTurnListener();
    Object.assign(unchecked, { refusesReminderAsync: undefined });
    const hidden = new ClaudeHiddenListener(unchecked, ClaudeHiddenListenerTests.diagnostics());
    const wake = new ClaudeHiddenWake(new WakeTurn({}), unchecked, ClaudeHiddenListenerTests.diagnostics());

    const refused = [await hidden.refusesReminderAsync(["Check the runs"]), await wake.refusesReminderAsync(["Check the runs"])];

    Assert.areEqual("false,false", refused.join(","));
  }

  private static showsPieceOf(text: string, key: string): boolean {
    for (let at = 0; at + 12 <= key.length; at++)
      if (text.includes(key.slice(at, at + 12)))
        return true;
    return false;
  }

  private static diagnostics(key: string = ClaudeHiddenListenerTests.key): ClaudeDiagnostics {
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask(key));
    return diagnostics;
  }

  @TestMethod
  public async keepsASummaryWholeOnlyWhenItHidNothingInIt(): Promise<void> {
    const inner = new RecordingTurnListener();
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());
    const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)];

    for (const [summary, isWhole] of new Map([["Bash: ls", true], [`Bash: echo ${ClaudeHiddenListenerTests.key}`, true], ["Bash: pwd", false]]))
      await hidden.onApprovalRequested(new ApprovalAsk("ask-1", ApprovalKind.Command, "Bash", summary, null, options, isWhole));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify(inner.asks.map(t => t.isSummaryWhole)));
  }
}
