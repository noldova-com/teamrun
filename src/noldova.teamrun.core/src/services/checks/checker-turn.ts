/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { ApprovalOutcome, DetailKind, type PlanWindow, type QuestionAnswer } from "@noldova/teamrun.protocol";

import { DenyingTurn } from "../../enums/denying-turn.js";
import { ApprovalNotDeniableException } from "../../exceptions/approval-not-deniable.exception.js";
import type { ITurnListener } from "../../interfaces/i-turn-listener.js";
import type { ApprovalAsk } from "../../models/approval-ask.js";
import type { TurnDetail } from "../../models/turn-detail.js";
import type { WakeTurn } from "../../models/wake-turn.js";

export class CheckerTurn implements ITurnListener {
  private readonly recordPlan: (windows: readonly PlanWindow[], readAt: string) => void;
  private text: string = String.empty;

  public constructor(recordPlan: (windows: readonly PlanWindow[], readAt: string) => void) {
    this.recordPlan = recordPlan;
  }

  public get answer(): string {
    return this.text;
  }

  public onStartedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onDetailAsync(detail: TurnDetail): Promise<void> {
    if (detail.kind === DetailKind.Text)
      this.text = detail.text;
    return Promise.resolve();
  }

  public onThinking(): void { }

  public onCompacting(): void { }

  public onApprovalRequested(ask: ApprovalAsk): Promise<string> {
    const denied = ask.options.find(t => t.outcome === ApprovalOutcome.Denied);
    return Object.isUndefined(denied) ? Promise.reject(new ApprovalNotDeniableException(DenyingTurn.Explorer, ask.summary)) : Promise.resolve(denied.id);
  }

  public onQuestionsAsked(): Promise<readonly QuestionAnswer[] | null> {
    return Promise.resolve(null);
  }

  public onQuestionsPostedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onObservedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onUsageAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    this.recordPlan(windows, readAt);
    return Promise.resolve();
  }

  public onPlanLeftAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onTaskStartedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onTaskOutput(): void { }

  public onTaskEndedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onWakeAsync(): Promise<WakeTurn | null> {
    return Promise.resolve(null);
  }

  public onSharedServerFailedAsync(): Promise<void> {
    return Promise.resolve();
  }
}
