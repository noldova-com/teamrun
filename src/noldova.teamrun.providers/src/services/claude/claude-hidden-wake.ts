/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { type ApprovalAsk, type ITurnListener, type MovableCommand, type QuestionAsk, type ReminderReport, type SharedMcpFailure, type SteerOutcome,
  type TaskEnd, type TaskStart, type TurnDetail, type TurnResult, type TurnRetry, type TurnStart, type TurnSteer, type TurnTools, type TurnWake,
  WakeTurn } from "@noldova/teamrun.core";
import type { ObservedSettings, PlanWindow, QuestionAnswer, ReplyUsage, SteerHold } from "@noldova/teamrun.protocol";

import type { ClaudeDiagnostics } from "./claude-diagnostics.js";

export class ClaudeHiddenWake extends WakeTurn {
  readonly #turn: WakeTurn;
  readonly #hidden: ITurnListener;
  readonly #diagnostics: ClaudeDiagnostics;

  public constructor(turn: WakeTurn, hidden: ITurnListener, diagnostics: ClaudeDiagnostics) {
    super(turn.environment, turn.planFirst, t => turn.adoptSender(t), turn.mode, () => turn.reachAsync(), () => turn.plansFirstNowAsync(),
      () => turn.instructionEditsNowAsync(), turn.planAccount, turn.whenReplyEndsAsync);
    this.#turn = turn;
    this.#hidden = hidden;
    this.#diagnostics = diagnostics;
  }

  public override onInterrupt(interrupt: (reason?: unknown) => void): void {
    this.#turn.onInterrupt(interrupt);
  }

  public override onToolsAsync(handler: (tools: TurnTools) => Promise<void>): Promise<void> {
    return this.#turn.onToolsAsync(handler);
  }

  public override onFollowed(handler: () => void): void {
    this.#turn.onFollowed(handler);
  }

  public override useToolsAsync(tools: TurnTools | null): Promise<void> {
    return this.#turn.useToolsAsync(tools);
  }

  public override cancel(): void {
    this.#turn.cancel();
  }

  public override end(result: TurnResult): void {
    this.#turn.end(this.#diagnostics.hideResult(result));
  }

  public override follow(target: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    return this.#turn.follow(target, signal);
  }

  public override onStartedAsync(start: TurnStart): Promise<void> {
    return this.#hidden.onStartedAsync(start);
  }

  public override onDetailAsync(detail: TurnDetail): Promise<void> {
    return this.#hidden.onDetailAsync(detail);
  }

  public override onProgramExit(code: number | null, signal: string | null): void {
    this.#hidden.onProgramExit?.(code, signal);
  }

  public override onThinking(): void {
    this.#hidden.onThinking();
  }

  public override onCompacting(compacting: boolean): void {
    this.#hidden.onCompacting(compacting);
  }

  public override onRetrying(retry: TurnRetry | null): void {
    this.#hidden.onRetrying?.(retry);
  }

  public override onSteerable(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold: SteerHold | null = null): void {
    this.#hidden.onSteerable?.(steer, hold);
  }

  public override onModeSwitchable(switchTo: ((mode: string) => Promise<boolean>) | null): void {
    this.#hidden.onModeSwitchable?.(switchTo);
  }

  public override onCommandMovable(command: MovableCommand): void {
    this.#hidden.onCommandMovable?.(command);
  }

  public override onCommandSettled(toolUseId: string): void {
    this.#hidden.onCommandSettled?.(toolUseId);
  }

  public override onPlanLeavingAsync(): Promise<boolean> {
    return this.#hidden.onPlanLeavingAsync?.() ?? Promise.resolve(false);
  }

  public override onPlanLeft(): void {
    this.#hidden.onPlanLeft?.();
  }

  public override onPlanReturned(): void {
    if (!Object.isUndefined(this.#hidden.onPlanReturned))
      this.#hidden.onPlanReturned();
  }

  public override async onRemindersAsync(report: ReminderReport): Promise<void> {
    await this.#hidden.onRemindersAsync?.(report);
  }

  public override refusesReminderAsync(prompts: readonly string[]): Promise<boolean> {
    return this.#hidden.refusesReminderAsync?.(prompts) ?? Promise.resolve(false);
  }

  public override onWorkingMode(mode: string): void {
    this.#hidden.onWorkingMode?.(mode);
  }

  public override onWakeOwed(taskId: string | null): void {
    this.#hidden.onWakeOwed?.(taskId);
  }

  public override onWakeDropped(taskId: string | null): void {
    this.#hidden.onWakeDropped?.(taskId);
  }

  public override onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    return this.#hidden.onApprovalRequested(ask, signal);
  }

  public override onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null> {
    return this.#hidden.onQuestionsAsked(ask, signal);
  }

  public override onQuestionsPostedAsync(ask: QuestionAsk): Promise<void> {
    return this.#hidden.onQuestionsPostedAsync(ask);
  }

  public override onObservedAsync(observed: ObservedSettings): Promise<void> {
    return this.#hidden.onObservedAsync(observed);
  }

  public override onUsageAsync(usage: ReplyUsage): Promise<void> {
    return this.#hidden.onUsageAsync(usage);
  }

  public override onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    return this.#hidden.onPlanUsageAsync(windows, readAt);
  }

  public override onPlanLeftAsync(mode: string): Promise<void> {
    return this.#hidden.onPlanLeftAsync(mode);
  }

  public override onTaskStartedAsync(start: TaskStart): Promise<void> {
    return this.#hidden.onTaskStartedAsync(start);
  }

  public override onTaskOutput(taskId: string, text: string): void {
    this.#hidden.onTaskOutput(taskId, text);
  }

  public override onTaskEndedAsync(end: TaskEnd): Promise<void> {
    return this.#hidden.onTaskEndedAsync(end);
  }

  public override onWakeAsync(wake: TurnWake): Promise<WakeTurn | null> {
    return this.#hidden.onWakeAsync(wake);
  }

  public override onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    return this.#hidden.onSharedServerFailedAsync(failure);
  }
}
