/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { ApprovalAsk, type ISecretWait, type ITurnListener, MovableCommand, QuestionAsk, ReminderReport, SharedMcpFailure, TaskStart, TurnDetail,
  TurnReminder, TurnRetry,
  type TurnStart, type TurnSteer, type SteerOutcome, TurnWake, type TaskEnd, type WakeTurn } from "@noldova/teamrun.core";
import { ApprovalOption, HiddenRequest, type ObservedSettings, type PlanWindow, type QuestionAnswer, type ReplyUsage, type SteerHold } from "@noldova/teamrun.protocol";

import { ClaudeOutputScope } from "../../models/claude-output-scope.js";
import { ClaudeShownQuestions } from "../../models/claude-shown-questions.js";
import type { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudeHiddenWake } from "./claude-hidden-wake.js";

export class ClaudeHiddenListener implements ITurnListener {
  readonly #listener: ITurnListener;
  readonly #diagnostics: ClaudeDiagnostics;
  readonly #outputScope: ClaudeOutputScope;

  public constructor(listener: ITurnListener, diagnostics: ClaudeDiagnostics, outputScope: ClaudeOutputScope = new ClaudeOutputScope()) {
    this.#listener = listener;
    this.#diagnostics = diagnostics;
    this.#outputScope = outputScope;
  }

  public get secretWait(): ISecretWait | null {
    return this.#listener.secretWait ?? null;
  }

  public onStartedAsync(start: TurnStart): Promise<void> {
    return this.#listener.onStartedAsync(start);
  }

  public onDetailAsync(detail: TurnDetail): Promise<void> {
    return this.#listener.onDetailAsync(new TurnDetail(detail.kind, this.#diagnostics.hide(detail.text), this.#diagnostics.hideValue(detail.payload),
      detail.providerItemId, detail.parentItemId, detail.typed));
  }

  public onThinking(): void {
    this.#listener.onThinking();
  }

  public onCompacting(compacting: boolean): void {
    this.#listener.onCompacting(compacting);
  }

  public onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    const summary = this.#diagnostics.hide(ask.summary);
    return this.#listener.onApprovalRequested(new ApprovalAsk(ask.providerRequestId, ask.kind, this.#diagnostics.hide(ask.nativeKind),
      summary, this.#diagnostics.hideValue(ask.payload),
      ask.options.map(t => ApprovalOption.fromJson(this.#diagnostics.hideValue(t.toJson()))), ask.isSummaryWhole && summary === ask.summary,
      Object.isNull(ask.hidden) ? null : new HiddenRequest(this.#diagnostics.hide(ask.hidden.summary),
        this.#diagnostics.hideValue(ask.hidden.payload)), ask.followsMode), signal);
  }

  public async onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null> {
    const shown = new ClaudeShownQuestions(ask.questions, t => this.#diagnostics.hide(t));
    if (shown.isAmbiguous)
      return null;
    const answers = await this.#listener.onQuestionsAsked(this.hiddenAsk(ask, shown), signal);
    return Object.isNull(answers) ? null : shown.answersOf(answers);
  }

  public async onQuestionsPostedAsync(ask: QuestionAsk): Promise<void> {
    const shown = new ClaudeShownQuestions(ask.questions, t => this.#diagnostics.hide(t));
    if (!shown.isAmbiguous)
      await this.#listener.onQuestionsPostedAsync(this.hiddenAsk(ask, shown));
  }

  public onObservedAsync(observed: ObservedSettings): Promise<void> {
    return this.#listener.onObservedAsync(this.#diagnostics.hideObserved(observed));
  }

  public onUsageAsync(usage: ReplyUsage): Promise<void> {
    return this.#listener.onUsageAsync(usage);
  }

  public onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    return this.#listener.onPlanUsageAsync(windows, readAt);
  }

  public onPlanLeftAsync(mode: string): Promise<void> {
    return this.#listener.onPlanLeftAsync(mode);
  }

  public onTaskStartedAsync(start: TaskStart): Promise<void> {
    return this.#listener.onTaskStartedAsync(new TaskStart(start.taskId, this.#diagnostics.hide(start.command), () => this.stopAsync(start),
      start.subAgentId, start.hasOwnStop, Object.isNull(start.description) ? null : this.#diagnostics.hide(start.description), start.leftSince));
  }

  public onTaskOutput(taskId: string, text: string): void {
    const shown = this.#diagnostics.outputOf(taskId, text, this.#outputScope);
    if (shown.length > 0)
      this.#listener.onTaskOutput(taskId, shown);
  }

  public onTaskEndedAsync(end: TaskEnd): Promise<void> {
    const rest = this.#diagnostics.endOutput(end.taskId, this.#outputScope);
    if (rest.length > 0)
      this.#listener.onTaskOutput(end.taskId, rest);
    return this.#listener.onTaskEndedAsync(end);
  }

  public async onWakeAsync(wake: TurnWake): Promise<WakeTurn | null> {
    const hidden = new TurnWake(wake.taskId, this.hiddenOrNull(wake.command), wake.compaction, this.hiddenOrNull(wake.description), wake.precedesReply,
      wake.waitsItsTurn, wake.endedTaskIds, wake.followsStop, wake.endedSubAgentIds,
      new Map([...wake.endedTaskNames].map(([id, name]) => [id, this.hiddenOrNull(name)])), wake.exceeds);
    const turn = await this.#listener.onWakeAsync(hidden);
    return Object.isNull(turn) ? null : new ClaudeHiddenWake(turn, new ClaudeHiddenListener(turn, this.#diagnostics, this.#outputScope), this.#diagnostics);
  }

  public onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    return this.#listener.onSharedServerFailedAsync(new SharedMcpFailure(failure.providerId, failure.providerLabel, failure.server, failure.kind,
      this.hiddenOrNull(failure.reason)));
  }

  public async onTitleAsync(title: string): Promise<void> {
    await this.#listener.onTitleAsync?.(this.#diagnostics.hide(title));
  }

  public onSteerable(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold: SteerHold | null = null): void {
    this.#listener.onSteerable?.(Object.isNull(steer) ? null : t => this.steerAsync(steer, t), hold);
  }

  public onModeSwitchable(switchTo: ((mode: string) => Promise<boolean>) | null): void {
    this.#listener.onModeSwitchable?.(switchTo);
  }

  public onProgramExit(code: number | null, signal: string | null): void {
    this.#listener.onProgramExit?.(code, signal);
  }

  public onRetrying(retry: TurnRetry | null): void {
    this.#listener.onRetrying?.(Object.isNull(retry) ? null : new TurnRetry(retry.attempt, retry.maximum, this.#diagnostics.hide(retry.reason)));
  }

  public onCommandMovable(command: MovableCommand): void {
    this.#listener.onCommandMovable?.(new MovableCommand(command.toolUseId, () => this.moveAsync(command)));
  }

  public onCommandSettled(toolUseId: string): void {
    this.#listener.onCommandSettled?.(toolUseId);
  }

  public onPlanLeavingAsync(): Promise<boolean> {
    return this.#listener.onPlanLeavingAsync?.() ?? Promise.resolve(false);
  }

  public onPlanLeft(): void {
    this.#listener.onPlanLeft?.();
  }

  public onPlanReturned(): void {
    if (!Object.isUndefined(this.#listener.onPlanReturned))
      this.#listener.onPlanReturned();
  }

  public async onRemindersAsync(report: ReminderReport): Promise<void> {
    await this.#listener.onRemindersAsync?.(new ReminderReport(report.sessionId, report.openedAt, report.reportedAt, report.reminders.map(t =>
      new TurnReminder(t.id, t.schedule, t.repeats, this.#diagnostics.hide(t.prompt), t.isRestored, t.dueAt, t.lifetime)),
      report.readyAt, report.isWhole, report.removedIds));
  }

  public refusesReminderAsync(prompts: readonly string[]): Promise<boolean> {
    return this.#listener.refusesReminderAsync?.(prompts.map(t => this.#diagnostics.hide(t))) ?? Promise.resolve(false);
  }

  public onWorkingMode(mode: string): void {
    this.#listener.onWorkingMode?.(mode);
  }

  public onCommandAlone(): void {
    this.#listener.onCommandAlone?.();
  }

  public onWakeOwed(taskId: string | null): void {
    this.#listener.onWakeOwed?.(taskId);
  }

  public onWakeDropped(taskId: string | null): void {
    this.#listener.onWakeDropped?.(taskId);
  }

  private async stopAsync(start: TaskStart): Promise<void> {
    try {
      await start.stop();
    }
    catch (error) {
      throw this.#diagnostics.hiddenFailure(error);
    }
  }

  private async moveAsync(command: MovableCommand): Promise<boolean> {
    try {
      return await command.move();
    }
    catch (error) {
      throw this.#diagnostics.hiddenFailure(error);
    }
  }

  private async steerAsync(steer: (steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>, turn: TurnSteer): Promise<boolean | SteerOutcome.Held> {
    try {
      return await steer(turn);
    }
    catch (error) {
      throw this.#diagnostics.hiddenFailure(error);
    }
  }

  private hiddenAsk(ask: QuestionAsk, shown: ClaudeShownQuestions): QuestionAsk {
    return new QuestionAsk(ask.providerRequestId, this.#diagnostics.hide(ask.nativeKind), shown.questions, this.hiddenOrNull(ask.subAgent));
  }

  private hiddenOrNull(text: string | null): string | null {
    return this.#diagnostics.hideOrNull(text);
  }
}
