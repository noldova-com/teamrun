/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  ApprovalOutcome,
  ApprovalScope,
  BackgroundTaskStatus,
  DetailKind,
  type ApprovalOption,
  type ObservedSettings,
  type PlanWindow,
  HiddenRequest,
  type QuestionAnswer,
  type ReplyUsage,
  SubAgent,
  SubAgentStatus
} from "@noldova/teamrun.protocol";

import { DenyingTurn } from "../../enums/denying-turn.js";
import { TurnOutcome } from "../../enums/turn-outcome.js";
import { ApprovalNotDeniableException } from "../../exceptions/approval-not-deniable.exception.js";
import type { ICeilingWatcher } from "../../interfaces/i-ceiling-watcher.js";
import type { ILaunchGate } from "../../interfaces/i-launch-gate.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ISecretWait } from "../../interfaces/i-secret-wait.js";
import type { ITrackedSubAgent } from "../../interfaces/i-tracked-sub-agent.js";
import type { ITurnListener } from "../../interfaces/i-turn-listener.js";
import { ApprovalAsk } from "../../models/approval-ask.js";
import type { HandedTeammate } from "../../models/handed-teammate.js";
import { HelperPlanner } from "../../models/helper-planner.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { ModeCeiling } from "../../models/mode-ceiling.js";
import { QuestionAsk } from "../../models/question-ask.js";
import type { SharedMcpFailure } from "../../models/shared-mcp-failure.js";
import { TaskEnd } from "../../models/task-end.js";
import { TaskStart } from "../../models/task-start.js";
import { TurnDetail } from "../../models/turn-detail.js";
import type { TurnRequest } from "../../models/turn-request.js";
import type { TurnStart } from "../../models/turn-start.js";
import type { WakeTurn } from "../../models/wake-turn.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { ProviderUseGate } from "../provider-kinds/provider-use-gate.js";
import type { ReplyRun } from "./reply-run.js";

export class SubAgentRun implements ITurnListener, ICeilingWatcher, ITrackedSubAgent {
  private static readonly toolKinds: ReadonlySet<DetailKind> = new Set([DetailKind.Command, DetailKind.FileChange, DetailKind.SubAgent]);
  private static readonly reserved: ReadonlySet<string> = new Set([Resources.subAgentField, Resources.subAgentTeammateField, Resources.subAgentModeField,
    Resources.subAgentCappedFromField, Resources.subAgentNativeField, Resources.subAgentPayloadField]);

  private readonly controller: AbortController = new AbortController();
  private readonly ending: PromiseWithResolvers<SubAgent> = Promise.withResolvers();
  private readonly finishing: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly tools: Set<string> = new Set();
  private readonly owned: Map<string, TaskStart> = new Map();
  private readonly startedAt: number = Date.now();
  private readonly parent: ReplyRun;
  private readonly explorer: boolean;
  private readonly log: ILog | null;
  private readonly type: string;
  private readOnly: boolean;
  private lowered: boolean = false;
  private planning: boolean;
  private releasing: PromiseWithResolvers<void> = Promise.withResolvers();
  private rewatching: PromiseWithResolvers<void> = Promise.withResolvers();
  private isReleased: boolean = false;
  private uses: ProviderUseGate = new ProviderUseGate();
  private usedKind: string = String.empty;
  private level: number;
  private mode: string;
  private handed: HandedTeammate | null;
  private planAccount: number = 0;
  private launched: string | null = null;
  private launchGate: ILaunchGate | null = null;
  private row: SubAgent;
  private started: boolean = false;
  private begun: Promise<void> = Promise.resolve();
  private text: string | null = null;
  private session: string | null = null;
  private tokens: number | null = null;
  private instructionEdits: ReadonlyMap<string, string> = Resources.noInstructionEdits;

  public readonly id: string;
  public readonly messageId: string;

  public constructor(id: string, type: string, description: string, model: string | null, messageId: string, parent: ReplyRun, explorer: boolean,
    level: number, mode: string, planning: boolean, handed: HandedTeammate | null = null, log: ILog | null = null) {
    this.row = Object.isNull(handed) ? new SubAgent(id, type, description, model, SubAgentStatus.Running, true, null, null, null, null, true)
      : new SubAgent(id, type, description, model, SubAgentStatus.Running, true, null, null, null, null, true, handed.teammate.name, handed.mode, handed.cappedFrom);
    this.id = id;
    this.messageId = messageId;
    this.parent = parent;
    this.explorer = explorer;
    this.log = log;
    this.type = type;
    this.level = Object.isNull(handed) ? level : handed.level;
    this.mode = Object.isNull(handed) ? mode : handed.mode;
    this.readOnly = explorer || this.level === Resources.handOffReadOnlyLevel;
    this.planning = !explorer && planning;
    this.handed = handed;
    parent.ceiling.watch(this);
    parent.trackHelper(this);
  }

  public get released(): Promise<void> {
    return this.releasing.promise;
  }

  public get rewatched(): Promise<void> {
    return this.rewatching.promise;
  }

  public get finished(): Promise<void> {
    return this.finishing.promise;
  }

  public get current(): SubAgent {
    return this.row;
  }

  public get ended(): Promise<SubAgent> {
    return this.ending.promise;
  }

  public get wasStopped(): boolean {
    return this.controller.signal.aborted;
  }

  public get nativeSessionId(): string | null {
    return this.session;
  }

  public get signal(): AbortSignal {
    return this.controller.signal;
  }

  public get ceiling(): ModeCeiling {
    return this.parent.ceiling;
  }

  public get kind(): string | null {
    return this.launched;
  }

  public get parentKind(): string {
    return this.parent.requested.kind;
  }

  public get teammate(): HandedTeammate | null {
    return this.handed;
  }

  public get secretWait(): ISecretWait {
    return this.parent.secretWaitOn(this.controller.signal);
  }

  public get planner(): HelperPlanner | null {
    const handed = this.handed;
    return Object.isNull(handed) ? null : new HelperPlanner(handed.teammate.id, handed.requested.kind, this.planning);
  }

  public get isLowered(): boolean {
    return this.lowered;
  }

  public async beginAsync(): Promise<void> {
    this.begun = this.reportBeginAsync();
    await this.begun;
  }

  public async abandonAsync(error: unknown): Promise<void> {
    this.controller.abort();
    this.row = this.row.with({ status: SubAgentStatus.Failed, summary: SubAgentRun.messageOf(error), durationMs: Date.now() - this.startedAt });
    this.release();
    try {
      try {
        await this.parent.recordDetailAsync(new TurnDetail(DetailKind.SubAgent, this.row.description, this.row.toJson(), this.id));
      }
      finally {
        await this.parent.onTaskEndedAsync(new TaskEnd(this.id, BackgroundTaskStatus.Failed));
      }
    }
    catch (failure) {
      this.write(Resources.formatSubAgentNotSaved(this.id, Resources.formatFailureKind(failure)));
    }
    finally {
      this.ending.resolve(this.row);
    }
  }

  public async executeAsync(registry: ProviderKindRegistry, request: () => Promise<TurnRequest>): Promise<void> {
    if (!this.row.isRunning)
      return;
    this.started = true;
    let status: SubAgentStatus;
    let summary: string | null;
    try {
      const prepared = await request();
      const kind = prepared.requested.kind;
      const adapter = registry.get(kind);
      if (registry.uses.isHeld(kind))
        await this.parent.recordDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatWaitsForUpdate(adapter.descriptor.displayName), null, null, this.id));
      this.uses = registry.uses;
      this.usedKind = kind;
      this.keepUse(await registry.uses.enterAsync(kind, this.controller.signal));
      await this.restrictedAsync();
      if (this.controller.signal.aborted) {
        await this.endAsync(SubAgentStatus.Stopped, null);
        return;
      }
      this.launched = kind;
      if (!Object.isNull(this.handed))
        this.planAccount = this.parent.planAccountOf(this.handed.provider.id);
      const result = await adapter.runTurn(prepared, this, this.controller.signal);
      this.session = result.nativeSessionId;
      status = result.outcome === TurnOutcome.Failed ? SubAgentStatus.Failed
        : result.outcome === TurnOutcome.Completed && !this.controller.signal.aborted ? SubAgentStatus.Completed : SubAgentStatus.Stopped;
      summary = result.outcome === TurnOutcome.Failed ? result.error : this.result();
    }
    catch (error) {
      status = this.controller.signal.aborted ? SubAgentStatus.Stopped : SubAgentStatus.Failed;
      summary = SubAgentRun.messageOf(error);
    }
    await this.endAsync(status, summary);
  }

  public async stopAsync(): Promise<void> {
    this.controller.abort();
    await Promise.allSettled([this.begun]);
    if (!this.started && this.row.isRunning)
      await this.endAsync(SubAgentStatus.Stopped, null);
    await this.ending.promise;
  }

  public guardLaunch(gate: ILaunchGate): void {
    this.launchGate = gate;
  }

  public useInstructionEdits(edits: ReadonlyMap<string, string>): void {
    this.instructionEdits = edits;
  }

  public async restrictedAsync(): Promise<boolean> {
    const gate = this.launchGate;
    let restricted = false;
    while (!restricted && !Object.isNull(gate) && !gate.isCurrent())
      restricted = await gate.restrictsAsync();
    if (restricted)
      this.planFirst();
    return restricted;
  }

  public async adoptAsync(handed: HandedTeammate): Promise<void> {
    const changed = Object.isNull(this.handed) || this.handed.mode !== handed.mode || this.handed.cappedFrom !== handed.cappedFrom;
    this.handed = handed;
    this.level = handed.level;
    this.mode = handed.mode;
    this.readOnly = this.lowered || handed.level === Resources.handOffReadOnlyLevel;
    this.planning = handed.requested.planFirst;
    if (!changed)
      return;
    const row = this.row;
    this.row = new SubAgent(row.toolUseId, row.type, row.description, handed.requested.model, row.status, row.isBackground, row.toolUses, row.tokens,
      row.durationMs, row.summary, row.isTeamRun, handed.teammate.name, handed.mode, handed.cappedFrom);
    await this.parent.recordDetailAsync(new TurnDetail(DetailKind.SubAgent, this.row.description, this.row.toJson(), this.id));
  }

  public onStartedAsync(start: TurnStart): Promise<void> {
    this.session = start.nativeSessionId;
    return Promise.resolve();
  }

  public onCeilingLowered(): void {
    if (!this.readOnly)
      this.planFirst();
  }

  public planFirst(): void {
    const first = !this.lowered;
    const running = first && this.row.isRunning;
    this.readOnly = true;
    this.lowered = true;
    this.controller.abort();
    for (const task of this.owned.values())
      this.stopOwned(task);
    if (!first)
      return;
    void this.stopAsync().catch((error: unknown) => this.write(Resources.formatSubAgentNotStopped(this.id, Resources.formatFailureKind(error))));
    if (running)
      void this.parent.recordDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatSubAgentStoppedByCeiling(this.row.description), null, null, this.id))
        .catch((error: unknown) => this.write(Resources.formatSubAgentNoteNotSaved(this.id, Resources.formatFailureKind(error))));
  }

  public async onDetailAsync(detail: TurnDetail): Promise<void> {
    if (detail.kind === DetailKind.Text)
      this.text = detail.text;
    if (SubAgentRun.toolKinds.has(detail.kind) && !Object.isNull(detail.providerItemId))
      this.tools.add(detail.providerItemId);
    await this.parent.onDetailAsync(new TurnDetail(detail.kind === DetailKind.Text ? DetailKind.Note : detail.kind, detail.text, detail.payload,
      this.itemOf(detail.providerItemId), Object.isNull(detail.parentItemId) ? this.id : this.idOf(detail.parentItemId), detail.typed));
  }

  public onThinking(): void { }

  public onCompacting(): void { }

  public async onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string> {
    const options = this.asksThrough ? this.allowedOf(ask) : [];
    if (!this.asksThrough || (!options.some(t => t.outcome === ApprovalOutcome.Approved) && ask.options.some(t => t.outcome === ApprovalOutcome.Approved)))
      return await this.denyAsync(ask);
    const answer = await this.parent.onApprovalRequested(
      new ApprovalAsk(ask.providerRequestId, ask.kind, ask.nativeKind, ask.summary, this.named(ask.payload), options, false,
        Object.isNull(ask.hidden) ? null : new HiddenRequest(ask.hidden.summary, this.named(ask.hidden.payload))), this.signalOf(signal), this.id);
    return !this.asksThrough || this.controller.signal.aborted ? SubAgentRun.deniedOf(ask) : answer;
  }

  public onPlanLeavingAsync(): Promise<boolean> {
    return this.parent.onPlanLeavingAsync(this.id);
  }

  public onPlanLeft(): void {
    this.parent.onPlanLeft(this.id);
  }

  public onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null> {
    return this.parent.onQuestionsAsked(new QuestionAsk(ask.providerRequestId, ask.nativeKind, ask.questions, ask.subAgent ?? this.row.description),
      this.signalOf(signal), this.id);
  }

  public onQuestionsPostedAsync(): Promise<void> {
    return Promise.resolve();
  }

  public onObservedAsync(observed: ObservedSettings): Promise<void> {
    this.row = this.row.with({ model: observed.model });
    return Promise.resolve();
  }

  public onUsageAsync(usage: ReplyUsage): Promise<void> {
    this.tokens = (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
    return Promise.resolve();
  }

  public async onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    if (Object.isNull(this.handed))
      await this.parent.onPlanUsageAsync(windows, readAt);
    else
      this.parent.notePlanUsage(this.handed.provider.kind, this.handed.provider.id, this.planAccount, windows, readAt);
  }

  public onPlanLeftAsync(): Promise<void> {
    return Promise.resolve();
  }

  public async onTaskStartedAsync(start: TaskStart): Promise<void> {
    if (start.isLeft)
      return this.parent.onTaskStartedAsync(new TaskStart(this.idOf(start.taskId), start.command, start.stop, null, true, start.description, start.leftSince));
    this.owned.set(start.taskId, start);
    if (this.isReleased)
      this.rewatch();
    const reported = this.parent.onTaskStartedAsync(
      new TaskStart(this.idOf(start.taskId), start.command, start.stop, this.itemOf(start.subAgentId), start.hasOwnStop));
    if (this.lowered)
      this.stopOwned(start);
    else if (!this.readOnly && this.parent.ceiling.isPlanning)
      this.planFirst();
    await reported;
  }

  public onTaskOutput(taskId: string, text: string): void {
    this.parent.onTaskOutput(this.idOf(taskId), text);
  }

  public async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    this.owned.delete(end.taskId);
    if (this.owned.size === 0 && !this.row.isRunning)
      this.release();
    await this.parent.onTaskEndedAsync(new TaskEnd(this.idOf(end.taskId), end.status, end.exitCode, end.reason));
  }

  public onWakeAsync(): Promise<WakeTurn | null> {
    return Promise.resolve(null);
  }

  public async onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    await this.parent.onSharedServerFailedAsync(failure);
  }

  private async reportBeginAsync(): Promise<void> {
    await this.parent.recordDetailAsync(new TurnDetail(DetailKind.SubAgent, this.row.description, this.row.toJson(), this.id));
    await this.parent.onTaskStartedAsync(new TaskStart(this.id, this.row.description, () => this.stopAsync(), this.id));
  }

  private async endAsync(status: SubAgentStatus, summary: string | null): Promise<void> {
    this.row = this.row.with({ status, summary, toolUses: this.tools.size, tokens: this.tokens, durationMs: Date.now() - this.startedAt });
    this.finishing.resolve();
    if (this.owned.size === 0)
      this.release();
    try {
      try {
        await this.parent.recordDetailAsync(new TurnDetail(DetailKind.SubAgent, this.row.description, this.row.toJson(), this.id));
      }
      finally {
        await this.parent.onTaskEndedAsync(new TaskEnd(this.id, SubAgentRun.taskStatusOf(status)));
      }
    }
    finally {
      this.ending.resolve(this.row);
    }
  }

  private async denyAsync(ask: ApprovalAsk): Promise<string> {
    const option = SubAgentRun.deniedOf(ask);
    const note = this.explorer ? Resources.formatExplorerDenied(ask.summary) : Resources.formatTeammateSubAgentDenied(this.type, this.mode, ask.summary);
    await this.parent.recordDetailAsync(new TurnDetail(DetailKind.Note, note, null, null, this.id));
    return option;
  }

  private stopOwned(task: TaskStart): void {
    void task.stop().catch((error: unknown) => this.noteNotStopped(task, error));
  }

  private noteNotStopped(task: TaskStart, error: unknown): void {
    const reason = Resources.formatFailureKind(error);
    this.write(Resources.formatSubAgentNotStopped(this.id, reason));
    const note = Resources.formatSubAgentTaskNotStopped(this.row.description, task.command, reason);
    void this.parent.recordDetailAsync(new TurnDetail(DetailKind.Note, note, null, null, this.id))
      .catch((failure: unknown) => this.write(Resources.formatSubAgentNoteNotSaved(this.id, Resources.formatFailureKind(failure))));
  }

  private write(line: string): void {
    if (!Object.isNull(this.log))
      this.log.write(line);
  }

  private release(): void {
    this.parent.ceiling.unwatch(this);
    this.isReleased = true;
    this.releasing.resolve();
  }

  private keepUse(use: Disposable): void {
    void this.released.then(() => use[Symbol.dispose]());
  }

  private rewatch(): void {
    const rewatching = this.rewatching;
    this.isReleased = false;
    this.releasing = Promise.withResolvers();
    this.rewatching = Promise.withResolvers();
    this.keepUse(this.uses.use(this.usedKind));
    this.parent.ceiling.watch(this);
    rewatching.resolve();
  }

  private signalOf(signal: AbortSignal | undefined): AbortSignal {
    return Object.isUndefined(signal) ? this.controller.signal : AbortSignal.any([signal, this.controller.signal]);
  }

  private get asksThrough(): boolean {
    return !this.lowered && (!this.readOnly || this.planning);
  }

  private allowedOf(ask: ApprovalAsk): readonly ApprovalOption[] {
    if (this.level >= Resources.handOffUnrestrictedLevel)
      return ask.options;
    return ask.options.filter(t => t.outcome === ApprovalOutcome.Denied || t.scope === ApprovalScope.Once);
  }

  private result(): string | null {
    if (Object.isNull(this.text) || this.text.length <= Resources.subAgentResultLimit)
      return this.text;
    return `${this.text.slice(0, Resources.subAgentResultLimit)}${Resources.formatSubAgentResultCut(this.text.length - Resources.subAgentResultLimit, this.instructionEdits)}`;
  }

  private named(payload: JsonValue): JsonValue {
    if (Object.isNull(this.handed))
      return JsonObjects.is(payload) ? { [Resources.subAgentField]: this.row.description, ...payload } : payload;
    const names: JsonObject = {
      [Resources.subAgentField]: this.row.description,
      [Resources.subAgentTeammateField]: this.handed.teammate.name,
      [Resources.subAgentModeField]: this.handed.mode,
      ...Object.isNull(this.handed.cappedFrom) ? {} : { [Resources.subAgentCappedFromField]: this.handed.cappedFrom }
    };
    if (!JsonObjects.is(payload))
      return Object.isNull(payload) ? names : { [Resources.subAgentPayloadField]: payload, ...names };
    const own = Object.fromEntries(Object.entries(payload).filter(t => !SubAgentRun.reserved.has(t[0])));
    const native = payload[Resources.subAgentField];
    return { ...own, ...Object.isUndefined(native) ? {} : { [Resources.subAgentNativeField]: native }, ...names };
  }

  private itemOf(id: string | null): string | null {
    return Object.isNull(id) ? null : this.idOf(id);
  }

  private idOf(id: string): string {
    return `${this.id}${Resources.subAgentItemSeparator}${id}`;
  }

  private static deniedOf(ask: ApprovalAsk): string {
    const option = ask.options.find(t => t.outcome === ApprovalOutcome.Denied);
    if (Object.isUndefined(option))
      throw new ApprovalNotDeniableException(DenyingTurn.Explorer, ask.summary);
    return option.id;
  }

  private static messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private static taskStatusOf(status: SubAgentStatus): BackgroundTaskStatus {
    return status === SubAgentStatus.Completed ? BackgroundTaskStatus.Completed
      : status === SubAgentStatus.Failed ? BackgroundTaskStatus.Failed : BackgroundTaskStatus.Stopped;
  }
}
