/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ObservedSettings, PlanWindow, QuestionAnswer, ReplyUsage, SteerHold } from "@noldova/teamrun.protocol";

import type { ApprovalAsk } from "../models/approval-ask.js";
import type { MovableCommand } from "../models/movable-command.js";
import type { QuestionAsk } from "../models/question-ask.js";
import type { ReminderReport } from "../models/reminder-report.js";
import type { SharedMcpFailure } from "../models/shared-mcp-failure.js";
import type { TaskEnd } from "../models/task-end.js";
import type { TaskStart } from "../models/task-start.js";
import type { TurnDetail } from "../models/turn-detail.js";
import type { TurnRetry } from "../models/turn-retry.js";
import type { TurnStart } from "../models/turn-start.js";
import type { SteerOutcome } from "../enums/steer-outcome.js";
import type { TurnSteer } from "../models/turn-steer.js";
import type { TurnWake } from "../models/turn-wake.js";
import type { WakeTurn } from "../models/wake-turn.js";
import type { ISecretWait } from "./i-secret-wait.js";

export interface ITurnListener {
  readonly secretWait?: ISecretWait | null;
  onStartedAsync(start: TurnStart): Promise<void>;
  onDetailAsync(detail: TurnDetail): Promise<void>;
  onThinking(): void;
  onCompacting(compacting: boolean): void;
  onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string>;
  onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null>;
  onQuestionsPostedAsync(ask: QuestionAsk): Promise<void>;
  onObservedAsync(observed: ObservedSettings): Promise<void>;
  onUsageAsync(usage: ReplyUsage): Promise<void>;
  onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void>;
  onPlanLeftAsync(mode: string): Promise<void>;
  onPlanReturned?(): void;
  onWorkingMode?(mode: string): void;
  onCommandAlone?(): void;
  onTaskStartedAsync(start: TaskStart): Promise<void>;
  onTaskOutput(taskId: string, text: string): void;
  onTaskEndedAsync(end: TaskEnd): Promise<void>;
  onRemindersAsync?(report: ReminderReport): Promise<void>;
  refusesReminderAsync?(prompts: readonly string[]): Promise<boolean>;
  onWakeOwed?(taskId: string | null): void;
  onWakeDropped?(taskId: string | null): void;
  onWakeAsync(wake: TurnWake): Promise<WakeTurn | null>;
  onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void>;
  onTitleAsync?(title: string): Promise<void>;
  onSteerable?(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold?: SteerHold | null): void;
  onModeSwitchable?(switchTo: ((mode: string) => Promise<boolean>) | null): void;
  onSteerQueued?(steer: TurnSteer, read: Promise<void>): void;
  onCommandMovable?(command: MovableCommand): void;
  onCommandSettled?(toolUseId: string): void;
  onProgramExit?(code: number | null, signal: string | null): void;
  onRetrying?(retry: TurnRetry | null): void;
  onPlanLeavingAsync?(): Promise<boolean>;
  onPlanLeft?(): void;
}
