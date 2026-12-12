/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { ApprovalAsk, type ITurnListener, QuestionAsk, SharedMcpFailure, TaskStart, TurnDetail, TurnRetry, type TurnStart, type TurnSteer, TurnWake,
  type TaskEnd, type WakeTurn } from "@noldova/teamrun.core";
import { ApprovalOption, ApprovalQuestion, type ObservedSettings, type PlanWindow, type QuestionAnswer, type ReplyUsage } from "@noldova/teamrun.protocol";

import type { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudeHiddenWake } from "./claude-hidden-wake.js";

export class ClaudeHiddenListener implements ITurnListener {
  readonly #listener: ITurnListener;
  readonly #diagnostics: ClaudeDiagnostics;

  public constructor(listener: ITurnListener, diagnostics: ClaudeDiagnostics) {
    this.#listener = listener;
    this.#diagnostics = diagnostics;
  }

  public onStartedAsync(start: TurnStart): Promise<void> {
    return this.#listener.onStartedAsync(start);
  }

  public onDetailAsync(detail: TurnDetail): Promise<void> {
    return this.#listener.onDetailAsync(new TurnDetail(detail.kind, this.#diagnostics.hide(detail.text), this.#diagnostics.hideValue(detail.payload),
      detail.providerItemId, detail.parentItemId));
  }

  public onThinking(): void {
    this.#listener.onThinking();
  }

  public onCompacting(compacting: boolean): void {
    this.#listener.onCompacting(compacting);
  }

  public onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    return this.#listener.onApprovalRequested(new ApprovalAsk(ask.providerRequestId, ask.kind, ask.nativeKind, this.#diagnostics.hide(ask.summary),
      this.#diagnostics.hideValue(ask.payload), ask.options.map(t => ApprovalOption.fromJson(this.#diagnostics.hideValue(t.toJson())))), signal);
  }

  public onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null> {
    return this.#listener.onQuestionsAsked(this.hiddenAsk(ask), signal);
  }

  public onQuestionsPostedAsync(ask: QuestionAsk): Promise<void> {
    return this.#listener.onQuestionsPostedAsync(this.hiddenAsk(ask));
  }

  public onObservedAsync(observed: ObservedSettings): Promise<void> {
    return this.#listener.onObservedAsync(observed);
  }

  public onUsageAsync(usage: ReplyUsage): Promise<void> {
    return this.#listener.onUsageAsync(usage);
  }

  public onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    return this.#listener.onPlanUsageAsync(windows, readAt);
  }

  public onTaskStartedAsync(start: TaskStart): Promise<void> {
    return this.#listener.onTaskStartedAsync(new TaskStart(start.taskId, this.#diagnostics.hide(start.command), () => this.stopAsync(start),
      start.subAgentId, start.hasOwnStop));
  }

  public onTaskOutput(taskId: string, text: string): void {
    this.#listener.onTaskOutput(taskId, this.#diagnostics.hide(text));
  }

  public onTaskEndedAsync(end: TaskEnd): Promise<void> {
    return this.#listener.onTaskEndedAsync(end);
  }

  public async onWakeAsync(wake: TurnWake): Promise<WakeTurn | null> {
    const hidden = new TurnWake(wake.taskId, this.hiddenOrNull(wake.command), wake.compaction, this.hiddenOrNull(wake.description), wake.precedesReply);
    const turn = await this.#listener.onWakeAsync(hidden);
    return Object.isNull(turn) ? null : new ClaudeHiddenWake(turn, new ClaudeHiddenListener(turn, this.#diagnostics));
  }

  public onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    return this.#listener.onSharedServerFailedAsync(new SharedMcpFailure(failure.providerId, failure.providerLabel, failure.server, failure.kind,
      this.hiddenOrNull(failure.reason)));
  }

  public async onTitleAsync(title: string): Promise<void> {
    await this.#listener.onTitleAsync?.(this.#diagnostics.hide(title));
  }

  public onSteerable(steer: ((steer: TurnSteer) => Promise<boolean>) | null): void {
    this.#listener.onSteerable?.(Object.isNull(steer) ? null : t => this.steerAsync(steer, t));
  }

  public onRetrying(retry: TurnRetry | null): void {
    this.#listener.onRetrying?.(Object.isNull(retry) ? null : new TurnRetry(retry.attempt, retry.maximum, this.#diagnostics.hide(retry.reason)));
  }

  private async stopAsync(start: TaskStart): Promise<void> {
    try {
      await start.stop();
    }
    catch (error) {
      throw this.#diagnostics.hiddenFailure(error);
    }
  }

  private async steerAsync(steer: (steer: TurnSteer) => Promise<boolean>, turn: TurnSteer): Promise<boolean> {
    try {
      return await steer(turn);
    }
    catch (error) {
      throw this.#diagnostics.hiddenFailure(error);
    }
  }

  private hiddenAsk(ask: QuestionAsk): QuestionAsk {
    return new QuestionAsk(ask.providerRequestId, ask.nativeKind, ask.questions.map(t => ApprovalQuestion.fromJson(this.#diagnostics.hideValue(t.toJson()))),
      ask.subAgent);
  }

  private hiddenOrNull(text: string | null): string | null {
    return Object.isNull(text) ? null : this.#diagnostics.hide(text);
  }
}
