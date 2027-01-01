/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type {
  ApprovalAsk, ISecretWait, ITurnListener, MovableCommand, QuestionAsk, ReminderReport, SharedMcpFailure, TaskEnd, TaskStart, TurnDetail, TurnRetry, TurnStart, TurnSteer,
  TurnWake, WakeTurn
} from "@noldova/teamrun.core";
import { ApprovalOutcome, type ObservedSettings, type PlanWindow, type QuestionAnswer, type ReplyUsage, type SteerHold } from "@noldova/teamrun.protocol";

import { ProcessExit } from "../../src/models/process-exit.js";
import { ListenerWait } from "./listener-wait.fixture.js";
import { TextWait } from "./text-wait.fixture.js";

export class RecordingTurnListener implements ITurnListener {
  public secretWait: ISecretWait | null = null;
  public readonly starts: TurnStart[] = [];
  public readonly titles: string[] = [];
  public readonly compactions: boolean[] = [];
  public readonly programExits: ProcessExit[] = [];
  public readonly retries: (TurnRetry | null)[] = [];
  public readonly timeline: string[] = [];
  public readonly details: TurnDetail[] = [];
  public readonly observations: ObservedSettings[] = [];
  public readonly asks: ApprovalAsk[] = [];
  public readonly decisions: string[] = [];
  public readonly questionAsks: QuestionAsk[] = [];
  public readonly postedQuestions: QuestionAsk[] = [];
  public readonly answers: (readonly QuestionAnswer[] | null)[] = [];
  public readonly signals: (AbortSignal | undefined)[] = [];
  public readonly usages: ReplyUsage[] = [];
  public readonly planUsages: (readonly PlanWindow[])[] = [];
  public readonly leftPlans: string[] = [];
  public readonly workingModes: string[] = [];
  public planReturns: number = 0;
  public commandsAlone: number = 0;
  public readonly taskStarts: TaskStart[] = [];
  public readonly taskOutputs: { readonly taskId: string; readonly text: string }[] = [];
  public readonly taskEnds: TaskEnd[] = [];
  public readonly wakes: TurnWake[] = [];
  public readonly reminders: ReminderReport[] = [];
  public readonly askedReminders: string[] = [];
  public readonly cancelledReminders: string[] = [];
  public reminderFailure: Error | null = null;
  public readonly owedWakes: number[] = [];
  public droppedWakes: number = 0;
  public readonly owedTasks: (string | null)[] = [];
  public readonly droppedTasks: (string | null)[] = [];
  public readonly sharedFailures: SharedMcpFailure[] = [];
  public readonly movables: MovableCommand[] = [];
  public readonly settledCommands: string[] = [];
  public readonly settledAfter: (TurnDetail | undefined)[] = [];
  public wakeTurn: WakeTurn | null = null;
  public readonly wakeTurns: WakeTurn[] = [];
  public heldWake: Promise<WakeTurn | null> | null = null;
  public readonly wakeFailures: Error[] = [];
  public thinking: number = 0;
  public defaultDecision: string | null = null;
  public leavesPlan: boolean = true;
  public planLeavings: number = 0;
  public planLefts: number = 0;
  public decisionFailure: Error | null = null;
  public heldDecision: Promise<string> | null = null;
  public readonly heldDecisions: Promise<string>[] = [];
  public heldAnswer: Promise<readonly QuestionAnswer[] | null> | null = null;
  public sharedFailureError: Error | null = null;
  public taskStartFailure: Error | null = null;
  public heldDetail: Promise<void> | null = null;
  public heldDetailText: string | null = null;
  public refusedDetail: string | null = null;
  public refusedResult: string | null = null;
  public readonly finishedDetails: TurnDetail[] = [];
  private readonly permitted = new Map<string, string>();
  private readonly textWaits: TextWait[] = [];
  private readonly waits: ListenerWait[] = [];

  public onSteerQueued?: (steer: TurnSteer, read: Promise<void>) => void;

  public onSteerable?: (steer: ((steer: TurnSteer) => Promise<boolean>) | null, hold?: SteerHold | null) => void;

  public onModeSwitchable?: (switchTo: ((mode: string) => Promise<boolean>) | null) => void;

  public onTitleAsync(title: string): Promise<void> {
    this.titles.push(title);
    return Promise.resolve();
  }

  public get texts(): readonly string[] {
    return this.details.map(t => t.text);
  }

  public textAsync(text: string): Promise<void> {
    return this.texts.includes(text) ? Promise.resolve() : new Promise<void>(resolve => this.textWaits.push(new TextWait(text, resolve)));
  }

  public untilAsync(condition: () => boolean): Promise<void> {
    return condition() ? Promise.resolve() : new Promise<void>(resolve => this.waits.push(new ListenerWait(condition, resolve)));
  }

  public get lastObserved(): ObservedSettings | undefined {
    return this.observations.at(-1);
  }

  public onStartedAsync(start: TurnStart): Promise<void> {
    this.starts.push(start);
    this.settle();
    return Promise.resolve();
  }

  public async onDetailAsync(detail: TurnDetail): Promise<void> {
    if (!Object.isNull(this.refusedDetail) && detail.text.startsWith(this.refusedDetail))
      throw new Error("The listener refused the detail.");
    if (detail.text === this.refusedResult && JSON.stringify(detail.payload).includes('"output":'))
      throw new Error("The listener refused the result.");
    this.details.push(detail);
    this.timeline.push(detail.text);
    for (const wait of this.textWaits.filter(t => t.text === detail.text))
      wait.resolve();
    this.settle();
    const held = Object.isNull(this.heldDetailText) || detail.text.includes(this.heldDetailText) ? this.heldDetail : null;
    if (!Object.isNull(held)) {
      this.heldDetail = null;
      await held;
    }
    this.finishedDetails.push(detail);
  }

  public onRemindersAsync(report: ReminderReport): Promise<void> {
    this.reminders.push(report);
    return Object.isNull(this.reminderFailure) ? Promise.resolve() : Promise.reject(this.reminderFailure);
  }

  public refusesReminderAsync(prompts: readonly string[]): Promise<boolean> {
    this.askedReminders.push(prompts.join());
    return Object.isNull(this.reminderFailure) ? Promise.resolve(prompts.some(t => this.cancelledReminders.includes(t))) : Promise.reject(this.reminderFailure);
  }

  public onThinking(): void {
    this.thinking += 1;
    this.settle();
  }

  public onCompacting(compacting: boolean): void {
    this.compactions.push(compacting);
    this.timeline.push(compacting ? "compacting" : "compacted");
  }

  public onProgramExit(code: number | null, signal: string | null): void {
    this.programExits.push(new ProcessExit(code, signal));
  }

  public onRetrying(retry: TurnRetry | null): void {
    this.retries.push(retry);
  }

  public onPlanLeavingAsync(): Promise<boolean> {
    this.planLeavings++;
    return Promise.resolve(this.leavesPlan);
  }

  public onPlanReturned(): void {
    this.planReturns += 1;
  }

  public onWorkingMode(mode: string): void {
    this.workingModes.push(mode);
  }

  public onCommandAlone(): void {
    this.commandsAlone += 1;
  }

  public onPlanLeft(): void {
    this.planLefts++;
  }

  public allowOnce(nativeKind: string, payload: ApprovalAsk["payload"], decision: string): void {
    this.permitted.set(JSON.stringify([nativeKind, payload]), decision);
  }

  public onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    this.asks.push(ask);
    this.signals.push(signal);
    if (!Object.isNull(this.decisionFailure))
      return Promise.reject(this.decisionFailure);
    const held = this.heldDecisions.shift() ?? this.heldDecision;
    if (!Object.isNull(held))
      return held;

    const key = JSON.stringify([ask.nativeKind, ask.payload]);
    const permitted = this.permitted.get(key);
    this.permitted.delete(key);
    return Promise.resolve(permitted ?? this.decisions.shift() ?? this.defaultDecision
      ?? ask.options.find(t => t.outcome === ApprovalOutcome.Denied)?.id ?? "decline");
  }

  public onQuestionsPostedAsync(ask: QuestionAsk): Promise<void> {
    this.postedQuestions.push(ask);
    return Promise.resolve();
  }

  public onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null> {
    this.questionAsks.push(ask);
    this.signals.push(signal);
    if (!Object.isNull(this.decisionFailure))
      return Promise.reject(this.decisionFailure);

    return this.heldAnswer ?? Promise.resolve(this.answers.shift() ?? null);
  }

  public onObservedAsync(observed: ObservedSettings): Promise<void> {
    this.observations.push(observed);
    return Promise.resolve();
  }

  public onUsageAsync(usage: ReplyUsage): Promise<void> {
    this.usages.push(usage);
    return Promise.resolve();
  }

  public onPlanUsageAsync(windows: readonly PlanWindow[]): Promise<void> {
    this.planUsages.push(windows);
    return Promise.resolve();
  }

  public onPlanLeftAsync(mode: string): Promise<void> {
    this.leftPlans.push(mode);
    return Promise.resolve();
  }

  public onTaskStartedAsync(start: TaskStart): Promise<void> {
    this.taskStarts.push(start);
    return Object.isNull(this.taskStartFailure) ? Promise.resolve() : Promise.reject(this.taskStartFailure);
  }

  public onTaskOutput(taskId: string, text: string): void {
    this.taskOutputs.push({ taskId, text });
  }

  public onTaskEndedAsync(end: TaskEnd): Promise<void> {
    this.taskEnds.push(end);
    this.settle();
    return Promise.resolve();
  }

  public onCommandMovable(command: MovableCommand): void {
    this.movables.push(command);
  }

  public onCommandSettled(toolUseId: string): void {
    this.settledCommands.push(toolUseId);
    this.settledAfter.push(this.details.at(-1));
  }

  public onWakeOwed(taskId: string | null): void {
    this.owedWakes.push(this.taskEnds.length);
    this.owedTasks.push(taskId);
  }

  public onWakeDropped(taskId: string | null): void {
    this.droppedWakes += 1;
    this.droppedTasks.push(taskId);
  }

  public onWakeAsync(wake: TurnWake): Promise<WakeTurn | null> {
    this.wakes.push(wake);
    this.settle();
    const failure = this.wakeTurns.length === 0 ? this.wakeFailures.shift() : undefined;
    if (!Object.isUndefined(failure))
      return Promise.reject(failure);
    return this.heldWake ?? Promise.resolve(this.wakeTurns.shift() ?? this.wakeTurn);
  }

  public onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    if (!Object.isNull(this.sharedFailureError))
      return Promise.reject(this.sharedFailureError);
    this.sharedFailures.push(failure);
    return Promise.resolve();
  }

  private settle(): void {
    for (const wait of this.waits.filter(t => t.condition())) {
      this.waits.splice(this.waits.indexOf(wait), 1);
      wait.resolve();
    }
  }
}
