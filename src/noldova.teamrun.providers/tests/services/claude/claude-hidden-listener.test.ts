/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, QuestionAsk, SharedMcpFailure, SharedMcpFailureKind, TaskEnd, TaskStart, TurnDetail, TurnOutcome, TurnResult, TurnRetry, TurnStart,
  TurnSteer, TurnTools, TurnWake, WakeTurn } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, BackgroundTaskStatus, DetailKind, ObservedSettings, QuestionOption,
  ReplyUsage } from "@noldova/teamrun.protocol";
import { ClaudeDiagnostics, ClaudeHiddenListener, ClaudeHiddenWake, ProviderRefusedException, Resources, SecretMask } from "@noldova/teamrun.providers";

import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";

@TestClass
export class ClaudeHiddenListenerTests {
  private static readonly key: string = "sk-hidden-listener-key";

  @TestMethod
  public async hidesTheKeyInEveryTextItPassesOnAndInEveryFailureOfAStopOrSteer(): Promise<void> {
    const key = ClaudeHiddenListenerTests.key;
    const inner = new RecordingTurnListener();
    const steers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    inner.onSteerable = t => void steers.push(t);
    inner.wakeTurn = new WakeTurn({});
    const hidden = new ClaudeHiddenListener(inner, ClaudeHiddenListenerTests.diagnostics());

    await hidden.onStartedAsync(new TurnStart(null, false));
    await hidden.onDetailAsync(new TurnDetail(DetailKind.Note, `note ${key}`, { [key]: [`payload ${key}`, 1] }, "item", null));
    hidden.onThinking();
    hidden.onCompacting(true);
    await hidden.onApprovalRequested(new ApprovalAsk("ask-1", ApprovalKind.Command, "Bash", `run ${key}`, { command: key },
      [new ApprovalOption("allow", `Allow ${key}`, ApprovalOutcome.Approved, ApprovalScope.Once)]));
    const question = new QuestionAsk("question-1", "AskUserQuestion", [new ApprovalQuestion("1", "Key", `Use ${key}?`, [new QuestionOption(`yes ${key}`, "")],
      false, false, false)]);
    await hidden.onQuestionsAsked(question);
    await hidden.onQuestionsPostedAsync(question);
    await hidden.onObservedAsync(new ObservedSettings("claude", null, null, null));
    await hidden.onUsageAsync(new ReplyUsage(1, 2, null, null));
    await hidden.onPlanUsageAsync([], "2026-12-12T00:00:00.000Z");
    await hidden.onTaskStartedAsync(new TaskStart("task-1", `serve ${key}`, () => Promise.reject(new Error(`stop refused ${key}`))));
    hidden.onTaskOutput("task-1", `out ${key}`);
    await hidden.onTaskEndedAsync(new TaskEnd("task-1", BackgroundTaskStatus.Ended));
    const wake = await hidden.onWakeAsync(new TurnWake("task-1", `wake ${key}`, false, `why ${key}`));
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
    hidden.onSteerable(null);
    const stopped = await inner.taskStarts[0]!.stop().then(() => String.empty,
      (error: unknown) => error instanceof ProviderRefusedException ? error.message : null);
    const shown = JSON.stringify({ details: inner.details.map(t => [t.text, t.payload]),
      asks: inner.asks.map(t => [t.summary, t.payload, t.options.map(o => o.label)]),
      questions: [...inner.questionAsks, ...inner.postedQuestions].map(t => t.questions.map(q => q.toJson())), tasks: inner.taskStarts.map(t => t.command),
      outputs: inner.taskOutputs, wakes: inner.wakes, failures: inner.sharedFailures.map(t => t.reason), titles: inner.titles,
      retries: inner.retries.map(t => t?.reason ?? null), steered, stopped });

    Assert.isFalse(shown.includes(key), shown);
    Assert.areEqual(`stop refused ${Resources.hiddenProcessSecret}`, stopped);
    Assert.areEqual(`steer refused ${Resources.hiddenProcessSecret}`, steered);
    Assert.isTrue(accepted);
    Assert.isNull(steers.at(-1));
    const secret = Resources.hiddenProcessSecret;
    Assert.areEqual(JSON.stringify([`note ${secret}`, { [secret]: [`payload ${secret}`, 1] }]),
      JSON.stringify([inner.details[0]!.text, inner.details[0]!.payload]));
    Assert.isTrue(wake instanceof ClaudeHiddenWake);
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
    const wake = await hidden.onWakeAsync(new TurnWake(null, null));

    Assert.isNull(wake);
    Assert.areEqual(0, inner.titles.length + inner.retries.length);
  }

  @TestMethod
  public async passesAWakesOutputHiddenToItsTargetAndLeavesItsControlToTheWakeTurn(): Promise<void> {
    const key = ClaudeHiddenListenerTests.key;
    const adopted: string[] = [];
    const turn = new WakeTurn({ NAME: "value" }, true, t => adopted.push(t) > 0, "plan");
    const target = new RecordingTurnListener();
    target.wakeTurn = new WakeTurn({});
    const wake = new ClaudeHiddenWake(turn, new ClaudeHiddenListener(turn, ClaudeHiddenListenerTests.diagnostics()));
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

    Assert.isTrue(await result === ended);
    Assert.isFalse(shown.includes(key), shown);
    Assert.isTrue(shown.includes(Resources.hiddenProcessSecret), shown);
    Assert.isTrue(next instanceof ClaudeHiddenWake);
    Assert.isTrue(wake.adoptSender("token"));
    Assert.areEqual(JSON.stringify(["token"]), JSON.stringify(adopted));
    Assert.areEqual(JSON.stringify([{ NAME: "value" }, true, "plan"]), JSON.stringify([wake.environment, wake.planFirst, wake.mode]));
    Assert.areEqual(JSON.stringify(["tools", "followed", "interrupt"]), JSON.stringify(events));
  }

  private static diagnostics(): ClaudeDiagnostics {
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask(ClaudeHiddenListenerTests.key));
    return diagnostics;
  }
}
