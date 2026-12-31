/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import type { McpServerConfig, PermissionMode, PermissionResult, PostToolUseHookInput, SDKAssistantMessage, SDKMessage, SDKPartialAssistantMessage,
  SDKResultMessage, SDKSystemMessage, SDKUserMessage, SlashCommand, StopHookInput } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type ILog, type ITimer, type ITurnListener, type McpEndpoint, NodeTimer, ReminderReport, Resources as CoreResources, TimeoutException,
  TurnDetail, type TurnReminder, type TurnTools, TurnWake, type WakeTurn } from "@noldova/teamrun.core";
import { DetailKind, InstructionKey, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { IClaudeMessageStateFrame } from "../../interfaces/i-claude-message-state-frame.js";
import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { ClaudeMessageState } from "../../models/claude-message-state.js";
import { EndedClaudeTask } from "../../models/ended-claude-task.js";
import type { ClaudeLaunch } from "../../models/claude-launch.js";
import { LaunchReach } from "../../models/launch-reach.js";
import { TailBuffer } from "../../models/tail-buffer.js";
import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ClaudeVersion } from "../../models/claude-version.js";
import { Resources } from "../../resources.js";
import { Deadline } from "../deadline.js";
import { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { TerminalSecrets } from "../terminal-secrets.js";
import { ClaudeCheckGate } from "./claude-check-gate.js";
import { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudeInput } from "./claude-input.js";
import { ClaudeModes } from "./claude-modes.js";
import { ClaudePendingRun } from "./claude-pending-run.js";
import { ClaudePlan } from "./claude-plan.js";
import { ClaudePrompt } from "./claude-prompt.js";
import { ClaudeReminders } from "./claude-reminders.js";
import { ClaudeSteering } from "./claude-steering.js";
import { ClaudeSubAgents } from "./claude-sub-agents.js";
import { ClaudeTasks } from "./claude-tasks.js";
import { ClaudeToolServer } from "./claude-tool-server.js";
import { ClaudeTurn } from "./claude-turn.js";
import { ClaudeUsageLedger } from "./claude-usage-ledger.js";
import { ClaudeWakeRun } from "./claude-wake-run.js";

export class ClaudeChat {
  public readonly launch: ClaudeLaunch;
  public readonly stepLimit: number | null;
  public readonly input: ClaudeInput = new ClaudeInput();
  public readonly abort: AbortController = new AbortController();
  public readonly stderr: TailBuffer = new TailBuffer(Resources.maximumStderrChunks);
  private keyHandoff: ClaudeKeyHandoff = ClaudeKeyHandoff.none;
  public readonly terminalSecrets: TerminalSecrets = new TerminalSecrets();
  public readonly tasks: ClaudeTasks;
  public readonly plan: ClaudePlan;
  public readonly subAgents: ClaudeSubAgents;
  public readonly usage: ClaudeUsageLedger = new ClaudeUsageLedger();
  private readonly wait: number;
  private readonly streamInterval: number;
  private readonly wakeGrace: number;
  private readonly onClosed: (chat: ClaudeChat) => void;
  private readonly live: Set<string> = new Set();
  private readonly steering: ClaudeSteering;
  private query: IClaudeQuery | null = null;
  private hasDetached: boolean = false;
  private pumping: boolean = false;
  private pumped: Promise<void> = Promise.resolve();
  private pending: ClaudePendingRun | null = null;
  private replying: ClaudeTurn | null = null;
  private applied: ClaudeTurn | null = null;
  private waking: boolean = false;
  private waker: ClaudeWakeRun | null = null;
  private rateLimit: Extract<SDKMessage, { type: "rate_limit_event" }> | null = null;
  private ended: EndedClaudeTask[] = [];
  private notified: boolean = false;
  private stamped: boolean = false;
  private tellsStates: boolean = false;
  private routed: number = 0;
  private routing: Promise<void> = Promise.resolve();
  private early: SDKMessage[] = [];
  private idleReported: boolean = false;
  private hasRunEnded: boolean = false;
  private hasStopped: boolean = false;
  private running: boolean = false;
  private discarding: boolean = false;
  private init: SDKSystemMessage | null = null;
  private commands: readonly string[] | null = null;
  private aliases: ReadonlyMap<string, readonly string[]> = new Map();
  private listener: ITurnListener | null = null;
  private currentSessionId: string | null = null;
  private closed: boolean = false;
  private retiredFor: string | null = null;
  private outdated: boolean = false;
  private graceTimer: NodeJS.Timeout | null = null;
  private reserved: boolean = false;
  private refused: boolean = false;
  private deniesUnowned: boolean = false;
  private admitted: boolean = false;
  private toolGate: PromiseWithResolvers<void> = Promise.withResolvers();
  private renewing: WakeTurn | null = null;
  private turnTools: TurnTools | null = null;
  private wakeTools: TurnTools | null = null;
  private mode: PermissionMode | null = null;
  private mayBeIn: readonly PermissionMode[] = [];
  private placedIn: PermissionMode | null = null;
  private leaving: Promise<void> | null = null;
  private readonly switches: Set<Promise<void>> = new Set();
  private switchable: ITurnListener | null = null;
  private chosenMode: PermissionMode | null = null;
  private planReturns: number = 0;
  private readonly requestTimeout: number;
  private token: string | null;
  private servers: Record<string, McpServerConfig> = {};
  private readonly diagnostics: ClaudeDiagnostics;
  private readonly ownServersStarted: ((query: IClaudeQuery, named: readonly string[], signal: AbortSignal) => Promise<boolean>) | null;
  private readonly refreshMasks: () => Promise<void>;
  private readonly reach: LaunchReach | undefined;
  private readonly silence: Deadline;
  private readonly idle: Deadline;
  private readonly unstarted: Deadline;
  private readonly timer: ITimer;
  private compaction: Deadline | null = null;
  private reminding: Deadline | null = null;
  private readonly reminders: ClaudeReminders = new ClaudeReminders();
  public readonly checkGate: ClaudeCheckGate = new ClaudeCheckGate();
  private readonly sentPrompts: Set<string> = new Set();
  private refusedReminders: number = 0;
  public readonly openedAt: number;
  private readyAt: number;
  private readonly resumedId: string | null;
  private compactsWhenIdle: boolean = false;
  private compactable: ITurnListener | null = null;
  private compactBy: number = 0;
  private stopping: Promise<void> | null = null;
  private givenUp: PromiseWithResolvers<void> = Promise.withResolvers();
  private stoppedAgents: Promise<void> = Promise.resolve();
  private compacting: Promise<void> = Promise.resolve();

  public constructor(launch: ClaudeLaunch, wait: number, streamInterval: number, wakeGrace: number, onClosed: (chat: ClaudeChat) => void,
    refreshMasks: () => Promise<void>, tasks: ClaudeTasks = new ClaudeTasks(), plan: ClaudePlan = new ClaudePlan(),
    subAgents: ClaudeSubAgents = new ClaudeSubAgents(), token: string | null = null,
    log: ILog | null = null, requestTimeout: number = Resources.claudeUsageTimeout,
    ownServersStarted: ((query: IClaudeQuery, named: readonly string[], signal: AbortSignal) => Promise<boolean>) | null = null, timer: ITimer = new NodeTimer(),
    silenceLimit: number = Resources.silenceLimit, idleLimit: number = Resources.idleLimit, reach?: LaunchReach,
    stepLimit: number | null = null, resumedId: string | null = null) {
    this.launch = launch;
    this.resumedId = resumedId;
    this.stepLimit = stepLimit;
    this.refreshMasks = refreshMasks;
    this.reach = reach;
    this.requestTimeout = requestTimeout;
    this.token = token;
    this.diagnostics = ClaudeDiagnostics.of(log);
    this.ownServersStarted = ownServersStarted;
    this.wait = wait;
    this.streamInterval = streamInterval;
    this.wakeGrace = wakeGrace;
    this.onClosed = onClosed;
    this.tasks = tasks;
    this.plan = plan;
    this.subAgents = subAgents;
    this.silence = new Deadline(timer, silenceLimit, () => void this.stop());
    this.idle = new Deadline(timer, idleLimit, () => this.endIdle());
    this.openedAt = timer.now();
    this.readyAt = this.openedAt;
    this.unstarted = new Deadline(timer, wakeGrace, () => this.endUnstartedWake(Resources.claudeWakeUnanswered));
    this.timer = timer;
    this.steering = new ClaudeSteering(t => this.send(t), timer, requestTimeout);
    tasks.watch(() => this.silence.extend());
  }

  public get sessionId(): string | null {
    return this.currentSessionId;
  }

  public get heldSessionId(): string | null {
    return this.currentSessionId ?? this.resumedId;
  }

  public get isClosed(): boolean {
    return this.closed || !Object.isNull(this.stopping);
  }

  public get closing(): Promise<void> {
    return this.stopping ?? Promise.resolve();
  }

  public get isServed(): boolean {
    return !Object.isNull(this.token);
  }

  public adopts(tools: TurnTools | null): boolean {
    const isTaken = this.takes(tools);
    this.turnTools = tools;
    this.lendToWake();
    return isTaken;
  }

  private takes(tools: TurnTools | null): boolean {
    if (this.refused)
      return false;
    return Object.isNull(this.token) ? Object.isNullOrUndefined(tools?.endpoint) : tools?.adopt(this.token) === true;
  }

  private lendToWake(): void {
    if (!Object.isNull(this.token))
      this.wakeTools?.adopt(this.token);
  }

  private returnFromWake(): void {
    if (Object.isNull(this.wakeTools))
      return;
    this.wakeTools = null;
    if (!Object.isNull(this.token))
      this.turnTools?.adopt(this.token);
  }

  public async renewAsync(tools: TurnTools, signal: AbortSignal): Promise<boolean> {
    const query = this.query;
    const token = this.token;
    const endpoint = tools.endpoint;
    if (this.refused || Object.isNull(query) || Object.isNull(token) || Object.isNull(endpoint))
      return false;
    const renewed = endpoint.renew(token);
    if (Object.isNull(renewed))
      return false;
    const isPassed = await this.passToolsAsync(query, ClaudeToolServer.of(endpoint.url, renewed), signal);
    if (isPassed) {
      this.token = renewed;
      this.lendToWake();
    }
    endpoint.revoke(isPassed ? token : renewed);
    return isPassed;
  }

  public revokeToken(endpoint: McpEndpoint): void {
    if (!Object.isNull(this.token))
      endpoint.revoke(this.token);
  }

  public get isPlanning(): boolean {
    return this.mode === Resources.planPermissionMode;
  }

  public get workingMode(): string | null {
    return this.mode;
  }

  private get hasUnansweredSwitch(): boolean {
    return this.mayBeIn.length > 1;
  }

  public get isLeavingPlan(): boolean {
    return !Object.isNull(this.leaving);
  }

  public allowIdleCompaction(allowed: boolean): void {
    this.compactsWhenIdle = allowed;
  }

  public get isRunningTasks(): boolean {
    return this.tasks.hasRunning || this.subAgents.hasRunning || this.live.size > 0 || this.hasDetached;
  }

  public get retirement(): string | null {
    return this.retiredFor;
  }

  public get isBusy(): boolean {
    return !Object.isNull(this.pending);
  }

  private get isWakeOpen(): boolean {
    return this.waking && this.waker?.turn.isInterrupted === false;
  }

  private get isTaken(): boolean {
    return this.closed || this.reserved || this.waking || !Object.isNull(this.pending) || !Object.isNull(this.stopping);
  }

  public get isReserved(): boolean {
    return this.reserved;
  }

  public attach(query: IClaudeQuery, mode: PermissionMode, isSaved: boolean = false): void {
    this.query = query;
    if (isSaved)
      this.readSavedUsage(query);
    this.place(mode);
    this.rateLimit = null;
  }

  private readSavedUsage(query: IClaudeQuery): void {
    this.usage.resume(this.resumedId);
    void Promise.resolve()
      .then(() => query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }))
      .then(response => this.usage.noteSaved(response))
      .catch(() => undefined);
  }

  public async setPermissionMode(mode: PermissionMode): Promise<void> {
    this.leaving = this.switchTo(mode);
    try {
      await this.leaving;
    }
    catch (error) {
      if (error instanceof TimeoutException)
        this.retire(Resources.claudeModeUnknownCause);
      throw error;
    }
    finally {
      this.leaving = null;
    }
  }

  public async modeSettledAsync(): Promise<void> {
    while (this.switches.size > 0)
      await Promise.allSettled(this.switches);
  }

  public workModeOf(asked: PermissionMode): PermissionMode {
    return this.chosenMode ?? asked;
  }

  private offerModes(listener: ITurnListener): void {
    if (this.switchable === listener)
      return;
    this.withdrawModes(this.switchable);
    this.switchable = listener;
    listener.onModeSwitchable?.(mode => this.switchModeAsync(listener, ClaudeModes.of(mode)));
  }

  private withdrawModes(listener: ITurnListener | null): void {
    if (Object.isNull(listener) || this.switchable !== listener)
      return;
    this.switchable = null;
    this.chosenMode = null;
    listener.onModeSwitchable?.(null);
  }

  private async switchModeAsync(listener: ITurnListener, mode: PermissionMode): Promise<boolean> {
    if (this.switchable !== listener || this.planReturns > 0 || [mode, ...this.mayBeIn].includes(Resources.autoPermissionMode))
      return false;
    try {
      await this.setPermissionMode(this.sentModeOf(mode));
    }
    catch (error) {
      if (error instanceof TimeoutException)
        throw error;
      this.diagnostics.write(Resources.formatClaudeModeRefused(ClaudeModes.nameOf(mode), this.diagnostics.describe(error)));
      return false;
    }
    if (this.switchable !== listener)
      return false;
    this.chosenMode = mode;
    return true;
  }

  private sentModeOf(mode: PermissionMode): PermissionMode {
    return mode === Resources.bypassPermissionMode && !this.launch.isUnrestricted ? Resources.acceptEditsPermissionMode : mode;
  }

  public async leavePlan(mode: PermissionMode): Promise<string> {
    await this.setPermissionMode(this.sentModeOf(mode));
    return mode;
  }

  public async leaveReturnedPlan(mode: PermissionMode): Promise<string | null> {
    if (this.placedIn === Resources.planPermissionMode && mode !== Resources.planPermissionMode)
      return await this.leavePlan(mode);
    if (this.isPlanning) {
      this.mode = null;
      this.mayBeIn = [Resources.defaultPermissionMode];
    }
    return null;
  }

  public async returnToPlan(): Promise<void> {
    this.planReturns += 1;
    try {
      await Promise.allSettled([this.leaving]);
      await this.switchTo(Resources.planPermissionMode);
    }
    finally {
      this.planReturns -= 1;
    }
    const listener = this.listener;
    if (this.placedIn === Resources.planPermissionMode && !Object.isNull(listener) && !Object.isUndefined(listener.onPlanReturned))
      listener.onPlanReturned();
  }

  public async planAgainAsync(turn: ClaudeTurn): Promise<void> {
    this.mode = null;
    try {
      await this.returnToPlan();
    }
    catch (error) {
      await this.abandonTurnAsync(turn, Resources.formatClaudePlanModeRefused(this.diagnostics.describe(error)));
    }
  }

  public async ensureMode(mode: PermissionMode, listener: ITurnListener, signal: AbortSignal | null = null): Promise<string | null> {
    await this.modeSettledAsync();
    const narrower = this.mayBeIn.every(t => t === mode || t === Resources.planPermissionMode);
    try {
      if (this.mode !== mode)
        await (Object.isNull(signal) ? this.switchTo(mode) : this.unlessGivenUp(this.switchTo(mode)));
      return null;
    }
    catch (error) {
      const reason = this.diagnostics.describe(error);
      if (!narrower || signal?.aborted === true)
        return reason;
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatClaudePlanModeStayed(reason), null, null));
      return null;
    }
  }

  public async prepare(environment: Readonly<Record<string, string>>, listener: ITurnListener,
    signal: AbortSignal = new AbortController().signal): Promise<boolean> {
    this.reserved = true;
    this.clearGrace();
    this.keepOpen();
    if (this.waking)
      return true;
    const query = this.query;
    if (Object.isNull(query))
      return false;
    try {
      await this.unlessAborted(this.changeSender(query, environment, listener, signal));
      return true;
    }
    catch {
      return false;
    }
  }

  public async finishWakeAsync(signal: AbortSignal): Promise<void> {
    this.reserved = true;
    const aborted = Promise.withResolvers<void>();
    const end = (): void => aborted.resolve();
    signal.addEventListener(Resources.abortEvent, end, { once: true });
    try {
      while (this.waking && !this.closed && !signal.aborted)
        await Promise.race([this.toolGate.promise, aborted.promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, end);
    }
  }

  public async listedCommands(signal: AbortSignal): Promise<readonly string[]> {
    const query = this.query;
    if (!Object.isNull(this.commands) || Object.isNull(query))
      return this.commands ?? [];
    const waited = new AbortController();
    try {
      const listed = await Promise.race([query.supportedCommands(),
        this.timer.delayAsync(this.requestTimeout, AbortSignal.any([signal, waited.signal])).then(() => null, () => null)]);
      if (Object.isNull(this.commands) && !Object.isNull(listed))
        this.commands = this.namesOf(listed);
    }
    catch { }
    finally {
      waited.abort();
    }
    return this.commands ?? [];
  }

  public endUnused(): void {
    this.reserved = false;
    if (Object.isNull(this.currentSessionId))
      this.close();
    else
      this.closeWhenIdle();
  }

  public async setSender(query: IClaudeQuery, environment: Readonly<Record<string, string>>, listener: ITurnListener,
    signal: AbortSignal = new AbortController().signal): Promise<void> {
    await this.unlessAborted(this.applySender(query, environment, listener, signal));
  }

  public async setServersAsync(query: IClaudeQuery, servers: Record<string, McpServerConfig>): Promise<Readonly<Record<string, string>> | null> {
    this.servers = servers;
    return (await this.unlessGivenUp(query.setMcpServers(servers)))?.errors ?? null;
  }

  public async run(turn: ClaudeTurn, message: SDKUserMessage, environment: Readonly<Record<string, string>>, interrupted: () => void,
    confirm: (() => Promise<void>) | null = null): Promise<void> {
    const query = this.query;
    if (Object.isNull(query))
      throw new InvalidOperationException(Resources.claudeChatNotStarted);
    const uuid = message.uuid;
    if (Object.isUndefined(uuid))
      throw new InvalidOperationException(Resources.claudeMessageWithoutId);
    const done = Promise.withResolvers<boolean>();
    const pending = new ClaudePendingRun(turn, uuid, done, environment, interrupted, confirm);
    this.pending = pending;
    this.reserved = false;
    this.clearGrace();
    if (!this.pumping) {
      this.pumping = true;
      this.pumped = this.pump(query);
    }
    if (!Object.isNull(this.init))
      await this.unlessGivenUp(turn.handle(this.init, query));
    if (!Object.isNull(confirm))
      await this.confirmAsync(pending, confirm);
    if (this.closed)
      await this.settleAsync(Resources.claudeNoResult);
    else if (turn.isInterrupted) {
      await this.settleAsync(null);
      this.closeWhenIdle();
    }
    else if (this.waking)
      pending.held = message;
    else {
      this.listener = turn.turnListener;
      this.applied = turn;
      this.rateLimit = null;
      pending.ranAfterWrite = this.running ? false : null;
      this.sendPending(pending, message);
    }
    if (await done.promise)
      await turn.finishAsync();
  }

  public decide(toolName: string, input: Record<string, unknown>, signal: AbortSignal, toolUseId: string, agentId?: string,
    reason: string | null = null, followsMode: boolean = false): Promise<PermissionResult> {
    return this.steering.whileAskingAsync(() => this.askAsync(toolName, input, signal, toolUseId, agentId, reason, followsMode));
  }

  private async askAsync(toolName: string, input: Record<string, unknown>, signal: AbortSignal, toolUseId: string, agentId: string | undefined,
    reason: string | null, followsMode: boolean): Promise<PermissionResult> {
    const subAgent = this.subAgents.ofTask(agentId);
    const owner = subAgent?.owner;
    const asked = new Set<ClaudeTurn>();
    for (;;) {
      const turn = this.askingTurn(owner, asked);
      if (Object.isUndefined(turn)) {
        if (!Object.isUndefined(subAgent))
          await this.subAgents.noteUnaskedAsync(subAgent, toolName, toolUseId);
        return { behavior: Resources.denyBehavior, message: Object.isUndefined(agentId) ? Resources.claudeDenied : Resources.claudeSubAgentUnasked };
      }
      asked.add(turn);
      try {
        return await turn.decide(toolName, input, signal, toolUseId, subAgent?.agent.description ?? null, owner ?? null, reason,
          followsMode && !this.isPlanning);
      }
      catch (error) {
        if (Object.isUndefined(subAgent) || signal.aborted || !FailureDescriber.isClosedRun(error))
          throw error;
      }
    }
  }

  public async admitsToolAsync(subAgent: boolean, signal: AbortSignal): Promise<boolean> {
    const waited = new AbortController();
    const limit = this.timer.delayAsync(Resources.claudeToolGateLimit, AbortSignal.any([signal, waited.signal])).then(() => false, () => false);
    try {
      for (;;) {
        if (this.closed || signal.aborted)
          return false;
        if (Object.isNull(this.renewing) && (subAgent || this.admitted || (!Object.isNull(this.pending) && !this.waking)))
          return true;
        if (this.deniesUnowned || !await Promise.race([this.toolGate.promise.then(() => true), limit]))
          return false;
      }
    }
    finally {
      waited.abort();
    }
  }

  public interrupt(turn: ClaudeTurn): void {
    turn.markInterrupted();
    const pending = this.pending;
    if (pending?.turn !== turn)
      return;
    if (!this.waking)
      this.steering.stop();
    if (!Object.isNull(pending.held))
      this.settleHeld(pending);
    else if (pending.isGoing)
      this.stopPending(pending);
  }

  public abortStopped(turn: ClaudeTurn): void {
    if (this.pending?.turn === turn && this.isWakeOpen)
      return;
    this.abort.abort();
  }

  public giveUpUnsent(): void {
    const given = this.givenUp;
    this.givenUp = Promise.withResolvers();
    given.resolve();
    if (!this.isWakeOpen)
      this.abandon();
  }

  private abandon(): void {
    this.stopping ??= this.abortAsync();
  }

  public stop(reason: string | null = null): Promise<void> {
    this.stopping ??= this.end(reason);
    return this.stopping;
  }

  private async end(reason: string | null): Promise<void> {
    await this.closeStepAsync(this.tasks.endAllAsync(this.wait, this.diagnostics, reason));
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([this.query?.interrupt(), new Promise<void>(resolve => timer = setTimeout(resolve, this.wait))]);
    }
    catch { }
    clearTimeout(timer);
    this.abort.abort();
    this.close();
  }

  public retire(cause: string): void {
    this.retiredFor ??= cause;
    this.closeWhenIdle();
  }

  public outdate(): void {
    this.outdated = true;
    this.closeWhenIdle();
  }

  public onProgramExit(code: number | null, signal: string | null): void {
    if (this.closed)
      return;
    if (this.waking && !Object.isNull(this.waker) && !Object.isNull(this.pending) && !Object.isNull(this.pending.held))
      this.pending.turn.markHeldAtExit(this.waker.wake.whenReplyEndsAsync);
    const active = this.waking ? this.waker?.turn : this.pending?.turn;
    active?.turnListener.onProgramExit?.(code, signal);
  }

  public close(): void {
    if (this.closed)
      return;
    this.closed = true;
    this.steering.close();
    this.changeToolGate();
    this.dropEnded();
    this.clearGrace();
    this.unstarted.end();
    this.keepOpen();
    this.silence.end();
    this.idle.end();
    this.stoppedAgents = this.closeStepAsync(this.subAgents.stopAllAsync());
    this.input.end();
    this.onClosed(this);
    try {
      this.query?.close();
    }
    catch { }
  }

  private askingTurn(owner: ClaudeTurn | undefined, asked: ReadonlySet<ClaudeTurn>): ClaudeTurn | undefined {
    return [owner, this.waking ? this.waker?.turn : this.pending?.turn].find(t => !Object.isUndefined(t) && (t === owner || Object.isNull(t.outcome)) && !asked.has(t));
  }

  private async pump(query: IClaudeQuery): Promise<void> {
    let failure: string | null = null;
    try {
      for await (const message of query) {
        this.routed += 1;
        this.routing = this.route(message, query);
        await this.routing;
      }
      await this.compacting;
    }
    catch (error) {
      failure = this.describe(error);
    }
    this.close();
    await this.stoppedAgents;
    await this.closeStepAsync(this.settleAsync(failure));
    await this.closeStepAsync(this.endWakeAsync(failure));
    await this.closeStepAsync(this.tasks.endAllAsync(this.wait, this.diagnostics));
  }

  private async closeStepAsync(step: Promise<void>): Promise<void> {
    try {
      await step;
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeChatCloseFailed(this.currentSessionId, this.diagnostics.describe(error)));
    }
  }

  private async route(message: SDKMessage | IClaudeMessageStateFrame, query: IClaudeQuery): Promise<void> {
    await this.compacting;
    this.silence.extend();
    if (message.type === Resources.claudeMessageStateType) {
      await this.followMessageAsync(ClaudeMessageState.of(message), query);
      return;
    }
    if (message.type === Resources.systemMessageType) {
      await this.routeSystem(message, query);
      this.closeWhenIdle();
      return;
    }
    if (message.type === Resources.rateLimitEventType) {
      const bound = this.waking ? this.waker?.turn : this.replying;
      if (Object.isNullOrUndefined(bound))
        this.rateLimit = message;
      else
        await bound.handle(message, query);
      return;
    }
    if (message.type !== Resources.streamEventType && message.type !== Resources.assistantMessageType && message.type !== Resources.userMessageType
      && message.type !== Resources.resultMessageType)
      return;
    if (message.type === Resources.resultMessageType) {
      this.hasRunEnded = true;
      this.usage.noteResult(message.session_id, message);
    }
    else if (message.type !== Resources.userMessageType)
      this.usage.noteWork();
    this.clearGrace();
    if (message.type !== Resources.resultMessageType && !Object.isNull(message.parent_tool_use_id)) {
      await this.subAgents.ofMessage(message)?.owner.handle(message, query);
      return;
    }
    const unstamped = message.type === Resources.userMessageType || ClaudeChat.stampsOf(message).length === 0;
    if (this.discarding && unstamped) {
      this.discarding = message.type !== Resources.resultMessageType;
      return;
    }
    this.discarding = false;
    this.unstarted.stop();
    if (this.refusedReminders > 0 && unstamped && message.type === Resources.resultMessageType && ClaudeChat.isEmpty(message)
      && Object.isNull(this.replying) && !this.waking) {
      this.refusedReminders -= 1;
      this.currentSessionId = message.session_id;
      await this.afterTurnAsync(query);
      return;
    }
    if (message.type !== Resources.resultMessageType)
      this.steering.noteFrame(message);
    if (message.type === Resources.userMessageType && ClaudeTurn.isDetached(message.tool_use_result))
      this.hasDetached = true;
    if (message.type === Resources.userMessageType && this.stamped && Object.isNull(this.replying) && !this.waking && !Object.isNull(this.pending)) {
      this.early.push(message);
      return;
    }
    const wasWaking = this.waking;
    const bound = this.bind(message.type === Resources.userMessageType ? [] : ClaudeChat.stampsOf(message));
    if (!Object.isNull(bound) && message.type === Resources.resultMessageType)
      bound.isStopSent = true;
    if (wasWaking && !this.waking)
      await this.endTurnlessWakeAsync();
    if (this.waking && !Object.isNull(this.pending))
      this.pending.isOwnTurn = false;
    if (this.waking && !wasWaking && !Object.isNull(this.pending) && message.type === Resources.resultMessageType && ClaudeChat.isEmpty(message)) {
      await this.skipOwnTurnAsync(message, query);
      return;
    }
    if (this.waking && !wasWaking)
      await this.startWake(query, message.type === Resources.resultMessageType);
    else if (!Object.isNull(bound) && this.applied !== bound.turn)
      await this.resume(query, bound);
    else
      this.sendStop();
    if (message.type !== Resources.resultMessageType && !Object.isNull(this.pending))
      this.pending.noteWork();
    const turn = this.replying ?? this.waker?.turn ?? null;
    const rateLimit = this.rateLimit;
    this.rateLimit = null;
    if (!Object.isNull(turn) && !Object.isNull(rateLimit))
      await turn.handle(rateLimit, query);
    if (!Object.isNull(turn) && message.type === Resources.resultMessageType && await this.continueAsync(turn, message))
      return;
    if (!Object.isNull(turn) && message.type !== Resources.resultMessageType) {
      this.steering.follow(turn.turnListener, query);
      this.offerModes(turn.turnListener);
    }
    if (!Object.isNull(turn) && message.type === Resources.streamEventType && message.event.type === Resources.messageStartEventType)
      this.dropEnded();
    const refusal = message.type === Resources.resultMessageType && !Object.isNull(this.pending) && this.pending.turn === turn
      ? this.refusalOf(this.pending, message) : null;
    if (Object.isNull(refusal))
      await this.handOutAsync(turn, message, query);
    else
      await this.settleAsync(refusal);
    if (message.type !== Resources.resultMessageType)
      return;
    this.currentSessionId = message.session_id;
    if (!Object.isNull(turn))
      this.hasStopped = turn.isInterrupted;
    this.compactable = this.compactsWhenIdle && turn?.compactsWhenIdle === true ? turn.turnListener : null;
    this.compactBy = this.timer.now() + Resources.idleCompactionDelay;
    if (this.waking)
      await this.endWakeAsync(null);
    else if (!Object.isNull(turn) && this.pending?.turn === turn)
      await this.settleAsync(null);
    await this.afterTurnAsync(query);
  }

  private static isEmpty(result: SDKResultMessage): boolean {
    return result.subtype === Resources.successSubtype && result.result.length === 0;
  }

  private async skipOwnTurnAsync(result: SDKResultMessage, query: IClaudeQuery): Promise<void> {
    this.currentSessionId = result.session_id;
    this.early = [];
    this.notified = false;
    this.dropEnded();
    await this.afterTurnAsync(query);
  }

  private async continueAsync(turn: ClaudeTurn, message: SDKResultMessage): Promise<boolean> {
    const next = await this.steering.nextTurnAsync();
    if (Object.isNull(next) || turn.isInterrupted || !Object.isNull(turn.outcome))
      return false;
    await turn.continueAsync();
    this.currentSessionId = message.session_id;
    if (this.pending?.turn === turn)
      this.pending.continueWith(next, message);
    else if (this.waker?.turn === turn)
      this.waker.continueWith(next, message);
    return true;
  }

  private async handOutAsync(turn: ClaudeTurn | null, message: SDKMessage, query: IClaudeQuery): Promise<void> {
    const frames = [...this.early, message];
    this.early = [];
    if (!Object.isNull(turn))
      for (const frame of frames)
        await turn.handle(frame, query);
  }

  private async afterTurnAsync(query: IClaudeQuery | null): Promise<void> {
    this.replying = null;
    this.waking = false;
    this.deniesUnowned = false;
    this.admitted = false;
    this.renewing = null;
    this.changeToolGate();
    this.rateLimit = null;
    const pending = this.pending;
    if (Object.isNull(pending))
      this.sentPrompts.clear();
    if (!Object.isNull(pending) && !Object.isNull(pending.held) && !Object.isNull(query)) {
      const held = pending.held;
      pending.held = null;
      await this.release(query, pending, held);
    }
    else
      this.restartStop();
    this.closeWhenIdle();
  }

  private async routeSystem(message: Extract<SDKMessage, { type: "system" }>, query: IClaudeQuery): Promise<void> {
    if (message.subtype === Resources.statusSubtype && !Object.isUndefined(message.permissionMode))
      this.noteMode(message.permissionMode);
    if (message.subtype === Resources.taskStartedSubtype) {
      this.steering.noteReported(message.tool_use_id);
      if (await this.subAgents.handleStartedAsync(message, query, this.askingTurn(undefined, new Set())))
        return;
      const listener = this.waking && Object.isNull(this.waker) ? null : this.listener;
      if (!Object.isNull(listener))
        await this.tasks.handleStartedAsync(message, query, listener);
      return;
    }
    if (message.subtype === Resources.taskUpdatedSubtype) {
      if (!await this.subAgents.handleUpdatedAsync(message))
        await this.tasks.handleUpdatedAsync(message, query);
      return;
    }
    if (message.subtype === Resources.taskProgressSubtype) {
      await this.subAgents.handleProgressAsync(message);
      return;
    }
    if (message.subtype === Resources.taskNotificationSubtype) {
      if (this.subAgents.endOwnedTask(message.task_id))
        return;
      const subAgent = await this.subAgents.handleNotificationAsync(message);
      const call = this.tasks.callOf(message.task_id);
      const wake = Object.isNull(subAgent) ? await this.tasks.handleNotificationAsync(message) : TurnWake.subAgent(message.task_id, subAgent);
      if (!Object.isNull(call))
        await (this.waking ? this.waker?.turn : this.pending?.turn)?.endMovedAsync(call);
      this.ended.push(new EndedClaudeTask(wake, message));
      this.notified = true;
      if (this.pending?.hadWork === false)
        this.pending.followsTask = true;
      return;
    }
    if (message.subtype === Resources.sessionStateChangedSubtype) {
      this.idleReported = message.state === Resources.idleSessionState;
      this.running = message.state === Resources.runningSessionState;
      this.hasRunEnded = this.hasRunEnded && !this.running || this.idleReported;
      if (this.idleReported) {
        this.hasDetached = false;
        await this.endOpenWakeAsync(Resources.claudeWakeWentIdle, query);
        if (this.waking && Object.isNull(this.waker))
          await this.afterTurnAsync(query);
      }
      else
        this.unstarted.stop();
      await this.followAsync(message.state, query);
      return;
    }
    if (message.subtype === Resources.backgroundTasksChangedSubtype) {
      this.live.clear();
      for (const task of message.tasks.filter(t => t.ambient !== true))
        this.live.add(task.task_id);
      return;
    }
    if (message.subtype === Resources.commandsChangedSubtype) {
      this.commands = this.namesOf(message.commands);
      return;
    }
    if (message.subtype === Resources.initSubtype) {
      if (Object.isNull(this.init))
        this.readyAt = this.timer.now();
      this.init = message;
      if (ClaudeVersion.isAtLeast(message.claude_code_version, Resources.claudeStampingVersion))
        this.stamped = true;
      if (ClaudeVersion.isAtLeast(message.claude_code_version, Resources.claudeMessageStatesVersion))
        this.tellsStates = true;
      this.steering.noteVersion(message.claude_code_version);
      this.reminders.noteVersion(message.claude_code_version);
      this.commands = message.slash_commands.map(t => ClaudeChat.nameOf(t)).flatMap(t => [t, ...this.aliases.get(t) ?? []]);
      this.currentSessionId = message.session_id;
      this.sendStop();
    }
    await (this.waking ? this.waker?.turn : this.pending?.turn)?.handle(message, query);
  }

  private async followAsync(state: string, query: IClaudeQuery): Promise<void> {
    const pending = this.pending;
    if (Object.isNull(pending) || !Object.isNull(pending.held) || (state === Resources.idleSessionState && pending.awaitsRun))
      return;
    if (state === Resources.runningSessionState) {
      pending.noteRun(this.ended.length > 0);
      this.sendStop();
    }
    else if (state === Resources.idleSessionState && pending.isDropped)
      await this.settleAsync(Resources.claudeMessageDropped);
    else if (state === Resources.idleSessionState && (this.replying === pending.turn || pending.isOwnTurn))
      await this.settleAsync(Resources.claudeNoResult);
    else if (state === Resources.idleSessionState && pending.isTaken)
      await this.settleInOwnTurnAsync(pending);
    else if (state === Resources.idleSessionState) {
      this.restartStop();
      void this.closeStepAsync(this.checkTakenAsync(pending, query));
    }
  }

  private async followMessageAsync(state: ClaudeMessageState | null, query: IClaudeQuery): Promise<void> {
    this.tellsStates = true;
    this.steering.noteState(state);
    await this.followWakeMessageAsync(state, query);
    const pending = this.pending;
    if (Object.isNull(pending) || pending.uuid !== state?.uuid)
      return;
    const awaitedRun = pending.awaitsRun;
    pending.isReceived = !state.isDropped;
    pending.awaitsRun = state.isStarted && this.hasRunEnded;
    if (state.isCompleted && awaitedRun && this.idleReported) {
      await this.followAsync(Resources.idleSessionState, query);
      this.closeWhenIdle();
      return;
    }
    if (state.isStarted) {
      pending.isTaken = true;
      pending.ended = null;
      pending.isOwnTurn = !this.waking && Object.isNull(this.replying);
      this.sendStop();
    }
    if (!state.isDropped)
      return;
    pending.isDropped = true;
    if (pending.isTaken && !awaitedRun)
      return;
    await this.settleAsync(Resources.claudeMessageDropped);
    this.closeWhenIdle();
  }

  private async followWakeMessageAsync(state: ClaudeMessageState | null, query: IClaudeQuery): Promise<void> {
    const waker = this.waker;
    if (Object.isNull(waker) || Object.isNull(waker.ended) || waker.uuid !== state?.uuid)
      return;
    if (state.isStarted)
      waker.ended = null;
    else if (state.isDropped)
      await this.endOpenWakeAsync(null, query);
  }

  private async checkTakenAsync(pending: ClaudePendingRun, query: IClaudeQuery): Promise<void> {
    await pending.written.promise;
    await ClaudeChat.answeredAsync(query);
    await this.routedAsync();
    if (this.pending !== pending || this.closed || !this.idleReported || pending.isReceived)
      return;
    if (!this.tellsStates && (pending.hadWork || (pending.ranAfterWrite === true && !pending.followsTask)))
      await this.settleInOwnTurnAsync(pending);
    else
      await this.settleAsync(this.tellsStates ? Resources.claudeMessageNotTaken : Resources.claudeMessageUnclear);
    this.closeWhenIdle();
  }

  private refusalOf(pending: ClaudePendingRun, result: SDKResultMessage): string | null {
    if (result.subtype !== Resources.successSubtype)
      return null;
    if (pending.isDropped)
      return Resources.claudeMessageDropped;
    return !this.tellsStates && !pending.isTaken && !pending.hadWork && (pending.ranAfterWrite === false || pending.followsTask) && result.result.length === 0
      ? Resources.claudeMessageUnclear : null;
  }

  private async settleInOwnTurnAsync(pending: ClaudePendingRun): Promise<void> {
    if (pending.isEnding)
      return;
    pending.isEnding = true;
    try {
      await pending.turn.endWithAsync(Resources.claudeAnsweredInOwnTurn);
    }
    catch (error) {
      pending.turn.fail(this.diagnostics.describe(error));
    }
    if (this.pending === pending)
      await this.settleAsync(null);
  }

  private runsPending(pending: ClaudePendingRun): boolean {
    return pending.isSent && (pending.isOwnTurn || (this.replying === pending.turn && (this.stamped || this.tellsStates)) || this.infersPending(pending));
  }

  private infersPending(pending: ClaudePendingRun): boolean {
    return (!Object.isNull(this.init) || this.replying === pending.turn) && !this.tellsStates && !this.waking && this.applied === pending.turn
      && (!this.running || (pending.ranAfterWrite === true && !pending.followsTask));
  }

  private async routedAsync(): Promise<void> {
    for (;;) {
      const routed = this.routed;
      await Promise.allSettled([this.routing]);
      await new Promise<void>(resolve => setImmediate(resolve));
      if (routed === this.routed)
        return;
    }
  }

  private static async answeredAsync(query: IClaudeQuery): Promise<void> {
    try {
      await query.getSettings();
    }
    catch { }
  }

  private async startWake(query: IClaudeQuery, hasEnded: boolean): Promise<void> {
    await this.openStartedWake(query, hasEnded);
    this.deniesUnowned = !this.admitted;
    this.changeToolGate();
  }

  private admit(): void {
    this.admitted = true;
    this.changeToolGate();
  }

  private denyUnadmitted(): void {
    this.deniesUnowned = true;
    this.changeToolGate();
  }

  private changeToolGate(): void {
    const gate = this.toolGate;
    this.toolGate = Promise.withResolvers();
    gate.resolve();
  }

  private async openStartedWake(query: IClaudeQuery, hasEnded: boolean): Promise<void> {
    const cause = ClaudeChat.causeOf(this.ended);
    const reason = new TurnWake(cause.taskId, cause.command, cause.compaction, cause.description, !Object.isNull(this.pending), false,
      cause.endedTaskIds, this.hasStopped, cause.endedSubAgentIds, cause.endedTaskNames, LaunchReach.checkOf(this.reach));
    const isCutFirst = reason.precedesReply && reason.followsStop;
    if (isCutFirst)
      this.interruptOwnTurn(hasEnded);
    if (!Object.isNull(this.stopping))
      this.dropEnded();
    const wake = (Object.isNull(this.stopping) ? await this.listener?.onWakeAsync(reason) : null) ?? null;
    this.ended = [];
    this.notified = false;
    this.keepOpen();
    if (isCutFirst || Object.isNull(wake) || !Object.isNull(this.stopping)) {
      if (!Object.isNull(wake))
        await this.endUnsentWakeAsync(wake);
      if (!isCutFirst)
        this.interruptOwnTurn(hasEnded);
      return;
    }
    const stop = await LaunchReach.stopNoteAsync(this.reach, wake, this.diagnostics);
    if (!Object.isNull(stop)) {
      await this.endExceededWakeAsync(wake, stop);
      return;
    }
    if (!await this.openWakeAsync(wake, query, hasEnded) && !hasEnded)
      this.endUnstartedWake(null);
  }

  private interruptOwnTurn(hasEnded: boolean): void {
    if (!hasEnded)
      this.interruptQuery();
  }

  private static causeOf(ended: readonly EndedClaudeTask[]): TurnWake {
    const [first, ...others] = ended;
    return !Object.isUndefined(first) && others.length === 0 ? first.wake
      : new TurnWake(null, null, false, null, false, false, ended.map(t => t.notification.task_id), false,
        ended.flatMap(t => t.wake.endedSubAgentIds), new Map(ended.map(t => [t.notification.task_id, t.wake.description ?? t.wake.command])));
  }

  private dropEnded(): void {
    for (const ended of this.ended.splice(0))
      this.listener?.onWakeDropped?.(ended.wake.taskId);
  }

  private async wakeForEndedAsync(ended: readonly EndedClaudeTask[]): Promise<void> {
    this.diagnostics.write(Resources.formatClaudeUnreadTaskWake(this.currentSessionId, ended.map(t => t.notification.task_id).join(Resources.listSeparator)));
    let wake: WakeTurn | null;
    try {
      wake = await this.listener?.onWakeAsync(ClaudeChat.causeOf(ended).launchedWith(LaunchReach.checkOf(this.reach))) ?? null;
    }
    catch (error) {
      this.failEndedWake(error);
      return;
    }
    const query = this.query;
    if (Object.isNull(wake) || Object.isNull(query) || this.isTaken) {
      await (Object.isNull(wake) ? Promise.resolve() : this.endUnsentWakeAsync(wake));
      this.closeWhenIdle();
      return;
    }
    const stop = await LaunchReach.stopNoteAsync(this.reach, wake, this.diagnostics);
    if (!Object.isNull(stop)) {
      await this.endExceededWakeAsync(wake, stop);
      return;
    }
    if (this.isTaken || this.query !== query) {
      await this.endUnsentWakeAsync(wake);
      this.closeWhenIdle();
      return;
    }
    this.keepOpen();
    this.waking = true;
    let edits = CoreResources.noInstructionEdits;
    try {
      if (!await this.openWakeAsync(wake, query, false, async () => { edits = await wake.instructionEditsNowAsync(); })) {
        await this.closeStepAsync(this.endWakeAsync(null));
        this.waking = false;
        this.denyUnadmitted();
        this.closeWhenIdle();
        return;
      }
    }
    catch (error) {
      await this.closeStepAsync(this.endWakeAsync(this.diagnostics.describe(error)));
      this.waking = false;
      this.denyUnadmitted();
      this.failEndedWake(error);
      return;
    }
    const prompt = ended.map(t => CoreResources.formatInstruction(InstructionKey.ClaudeTaskEnded, edits, new Map([
      [CoreResources.taskVariable, t.shown], [CoreResources.statusVariable, t.notification.status], [CoreResources.outputFileVariable, t.notification.output_file]])))
      .join(Resources.lineSeparator);
    this.send(ClaudePrompt.of(prompt, [], randomUUID()));
  }

  private failEndedWake(error: unknown): void {
    this.diagnostics.write(Resources.formatClaudeUnreadTaskWakeFailed(this.currentSessionId, this.diagnostics.describe(error)));
    this.closeWhenIdle();
  }

  private async openWakeAsync(wake: WakeTurn, query: IClaudeQuery, hasEnded: boolean,
    prepareAsync: () => Promise<void> = () => Promise.resolve()): Promise<boolean> {
    const asked = ClaudeModes.of(wake.mode);
    const turn = this.beginWake(wake, wake.planFirst ? () => this.leavePlan(this.workModeOf(asked))
      : () => this.leaveReturnedPlan(this.workModeOf(asked)), hasEnded);
    await this.modeSettledAsync();
    const planning = this.isPlanning;
    if (this.retiredFor === Resources.claudeModeUnknownCause) {
      await this.abandonTurnAsync(turn, Resources.formatClaudeWakeModeRefused(ClaudeModes.nameOf(asked), Resources.claudeModeUnknownCause));
      return false;
    }
    if (!await this.refreshedAsync(turn))
      return false;
    if (!Object.isNull(this.token))
      await this.renewForWakeAsync(wake);
    await turn.deliverNotesAsync();
    const kept = wake.planFirst ? planning || await this.planWake(turn) : await this.switchWake(turn, wake, asked);
    if (!kept)
      return false;
    await this.applySender(query, wake.environment, wake);
    if (!Object.isNull(this.init))
      await turn.handle(this.init, query);
    await prepareAsync();
    if (!this.isOpenWake(turn))
      return false;
    this.admit();
    return true;
  }

  private async renewForWakeAsync(wake: WakeTurn): Promise<void> {
    this.renewing = wake;
    await wake.onToolsAsync(async t => {
      try {
        if (!this.takes(t) && !await this.renewAsync(t, this.abort.signal))
          await this.refuseAsync(wake);
        else if (this.waker?.wake === wake)
          this.wakeTools = t;
      }
      finally {
        this.settleRenewal(wake);
      }
    });
    wake.onFollowed(() => this.settleRenewal(wake));
  }

  private settleRenewal(wake: WakeTurn): void {
    if (this.renewing !== wake)
      return;
    this.renewing = null;
    this.changeToolGate();
  }

  private isOpenWake(turn: ClaudeTurn): boolean {
    return !Object.isNull(this.waker) && this.waker.turn === turn && !turn.isInterrupted;
  }

  private async refreshedAsync(turn: ClaudeTurn): Promise<boolean> {
    try {
      await this.refreshMasks();
      return true;
    }
    catch (error) {
      turn.fail(this.diagnostics.describe(error));
      return false;
    }
  }

  private async switchTo(mode: PermissionMode): Promise<void> {
    const switching = this.sendMode(mode);
    this.switches.add(switching);
    try {
      await switching;
    }
    finally {
      this.switches.delete(switching);
    }
  }

  private async sendMode(mode: PermissionMode): Promise<void> {
    const query = this.query;
    if (Object.isNull(query))
      return;
    const timeout = Promise.withResolvers<never>();
    const timer = setTimeout(() => {
      this.mode = null;
      this.placedIn = null;
      this.mayBeIn = [...this.mayBeIn, mode];
      timeout.reject(new TimeoutException(Resources.formatClaudeModeSwitchTimedOut(ClaudeModes.nameOf(mode), this.requestTimeout)));
    }, this.requestTimeout);
    try {
      await Promise.race([query.setPermissionMode(mode), timeout.promise]);
    }
    finally {
      clearTimeout(timer);
    }
    this.place(mode);
  }

  private place(mode: PermissionMode): void {
    this.mode = mode;
    this.placedIn = mode;
    this.mayBeIn = [mode];
  }

  private noteMode(mode: PermissionMode): void {
    if (this.hasUnansweredSwitch) {
      this.mayBeIn = [...this.mayBeIn, mode];
      return;
    }
    this.mode = mode;
    this.mayBeIn = [mode];
  }

  private async switchWake(turn: ClaudeTurn, wake: WakeTurn, mode: PermissionMode): Promise<boolean> {
    const refusal = await this.ensureMode(mode, wake);
    if (Object.isNull(refusal))
      return true;
    await this.abandonTurnAsync(turn, Resources.formatClaudeWakeModeRefused(ClaudeModes.nameOf(mode), refusal));
    return false;
  }

  private async planWake(turn: ClaudeTurn): Promise<boolean> {
    try {
      await this.returnToPlan();
      return true;
    }
    catch (error) {
      await this.abandonTurnAsync(turn, Resources.formatClaudePlanModeRefused(this.diagnostics.describe(error)));
      return false;
    }
  }

  private async abandonTurnAsync(turn: ClaudeTurn, note: string): Promise<void> {
    turn.markInterrupted();
    this.abandon();
    await turn.turnListener.onDetailAsync(new TurnDetail(DetailKind.Note, note, null, null));
  }

  private async abortAsync(): Promise<void> {
    this.abort.abort();
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([this.pumped, new Promise<void>(resolve => timer = setTimeout(resolve, this.wait))]);
    clearTimeout(timer);
    this.close();
  }

  private async passToolsAsync(query: IClaudeQuery, server: McpServerConfig, signal: AbortSignal): Promise<boolean> {
    const name = ProtocolResources.mcpServerName;
    const waited = new AbortController();
    const limit = this.timer.delayAsync(this.requestTimeout, AbortSignal.any([signal, waited.signal])).then(() => {
      throw new TimeoutException(Resources.formatClaudeServersTimedOut(this.requestTimeout));
    }, () => null);
    try {
      const errors = await Promise.race([this.setServersAsync(query, { ...this.servers, [name]: server }), limit]);
      if (Object.isNull(errors) || this.closed)
        return false;
      const error = errors[name];
      if (!Object.isUndefined(error))
        this.diagnostics.write(Resources.formatClaudeServerNotSet(name, error));
      return Object.isUndefined(error);
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeServerNotSet(name, this.diagnostics.describe(error)));
      return false;
    }
    finally {
      waited.abort();
    }
  }

  private async refuseAsync(wake: WakeTurn): Promise<void> {
    this.refused = true;
    this.diagnostics.write(Resources.formatClaudeWakeTokenRefused(this.currentSessionId));
    await wake.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.claudeWakeToolsRefused, null, null));
  }

  private async release(query: IClaudeQuery, pending: ClaudePendingRun, message: SDKUserMessage): Promise<void> {
    pending.isReleasing = true;
    this.listener = pending.turn.turnListener;
    this.applied = pending.turn;
    await this.unlessAborted(this.applySender(query, pending.environment, pending.turn.turnListener, pending.turn.stopSignal));
    this.rateLimit = null;
    if (!Object.isNull(pending.confirm))
      await this.confirmAsync(pending, pending.confirm);
    if (pending.turn.isInterrupted)
      await this.settleAsync(null);
    else if (!this.closed)
      this.sendPending(pending, message);
  }

  private async confirmAsync(pending: ClaudePendingRun, confirm: () => Promise<void>): Promise<void> {
    try {
      await this.unlessGivenUp(confirm());
    }
    catch (error) {
      this.pending = null;
      pending.done.reject(error);
      this.close();
    }
  }

  private async unlessGivenUp<T>(step: Promise<T>): Promise<T | null> {
    return await Promise.race([step, this.givenUp.promise.then(() => null)]);
  }

  private async unlessAborted(step: Promise<void>): Promise<void> {
    const aborted = Promise.withResolvers<void>();
    const end = (): void => aborted.resolve();
    this.abort.signal.addEventListener(Resources.abortEvent, end, { once: true });
    try {
      await this.unlessGivenUp(Promise.race([step, aborted.promise]));
    }
    finally {
      this.abort.signal.removeEventListener(Resources.abortEvent, end);
    }
  }

  private async resume(query: IClaudeQuery, pending: ClaudePendingRun): Promise<void> {
    this.applied = pending.turn;
    this.listener = pending.turn.turnListener;
    this.sendStop();
    await this.applySender(query, pending.environment, pending.turn.turnListener);
  }

  private senderOf(environment: Readonly<Record<string, string>>): Record<string, string> {
    return Object.fromEntries(Object.entries(environment).filter(([name]) => !this.isServed || name !== ProtocolResources.senderTokenVariable));
  }

  private async checkedSenderOf(query: IClaudeQuery, environment: Readonly<Record<string, string>>, listener: ITurnListener,
    signal: AbortSignal): Promise<Record<string, string> | null> {
    const sender = this.senderOf(environment);
    if (!Object.hasOwn(sender, ProtocolResources.senderTokenVariable) || Object.isNull(this.ownServersStarted))
      return sender;
    const started = await this.ownServersStarted(query, this.init?.mcp_servers.map(t => t.name) ?? [], signal);
    if (signal.aborted)
      return null;
    if (started)
      return sender;
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.claudeSenderLeftOut, null, null));
    return { ...sender, [ProtocolResources.senderTokenVariable]: String.empty };
  }

  private async changeSender(query: IClaudeQuery, environment: Readonly<Record<string, string>>, listener: ITurnListener, signal: AbortSignal): Promise<void> {
    const sender = await this.checkedSenderOf(query, environment, listener, signal);
    if (!Object.isNull(sender))
      await query.applyFlagSettings({ env: sender });
  }

  private async applySender(query: IClaudeQuery, environment: Readonly<Record<string, string>>, listener: ITurnListener,
    signal: AbortSignal = new AbortController().signal): Promise<void> {
    try {
      await this.changeSender(query, environment, listener, signal);
    }
    catch (error) {
      if (this.abort.signal.aborted || signal.aborted)
        return;
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatClaudeSenderRefused(this.diagnostics.describe(error)), null, null));
    }
  }

  private stopPending(pending: ClaudePendingRun): void {
    if (this.runsPending(pending)) {
      pending.isStopSent = true;
      this.interruptQuery();
    }
    pending.interrupted();
  }

  private restartStop(): void {
    const pending = this.pending;
    if (!Object.isNull(pending) && pending.isGoing && pending.turn.isInterrupted)
      pending.interrupted();
  }

  private sendStop(): void {
    const pending = this.pending;
    if (!Object.isNull(pending) && pending.turn.isInterrupted && !pending.isStopSent && this.runsPending(pending))
      this.stopPending(pending);
  }

  private interruptQuery(): void {
    this.hasDetached = false;
    void this.query?.interrupt().catch(() => undefined);
  }

  private async endWakeAsync(failure: string | null): Promise<void> {
    const waker = this.waker;
    if (Object.isNull(waker))
      return;
    this.waker = null;
    this.returnFromWake();
    this.steering.release(waker.wake);
    this.withdrawModes(waker.wake);
    this.admitted = false;
    this.renewing = null;
    this.rateLimit = null;
    if (!Object.isNull(waker.ended))
      waker.turn.settleResult(waker.ended);
    else if (!Object.isNull(failure))
      waker.turn.fail(failure);
    try {
      await waker.turn.finishAsync();
    }
    catch (error) {
      waker.turn.fail(this.diagnostics.describe(error));
      throw error;
    }
    finally {
      waker.wake.end(waker.turn.toResult());
    }
  }

  private namesOf(commands: readonly SlashCommand[]): readonly string[] {
    this.aliases = new Map(commands.map(t => [ClaudeChat.nameOf(t.name), (t.aliases ?? []).map(u => ClaudeChat.nameOf(u))]));
    return [...this.aliases].flatMap(([name, aliases]) => [name, ...aliases]);
  }

  private static nameOf(command: string): string {
    return command.replace(Resources.acpCommandPrefixPattern, String.empty);
  }

  private static stampsOf(message: SDKAssistantMessage | SDKPartialAssistantMessage | SDKResultMessage): readonly string[] {
    return message.user_message_uuids ?? (Object.isUndefined(message.user_message_uuid) ? [] : [message.user_message_uuid]);
  }

  private bind(stamps: readonly string[]): ClaudePendingRun | null {
    const pending = this.pending;
    if (stamps.length > 0) {
      const bound = !Object.isNull(pending) && stamps.includes(pending.uuid) ? pending : null;
      this.stamped = true;
      if (!Object.isNull(bound))
        bound.isTaken = true;
      this.replying = bound?.turn ?? null;
      this.waking = Object.isNull(bound);
      return bound;
    }
    if (!Object.isNull(this.replying) || this.waking)
      return null;
    const bound = this.stamped || (this.tellsStates && pending?.isTaken !== true) ? null : pending;
    this.waking = Object.isNull(bound);
    this.replying = bound?.turn ?? null;
    return bound;
  }

  private async settleAsync(failure: string | null): Promise<void> {
    const pending = this.pending;
    if (Object.isNull(pending))
      return;
    this.pending = null;
    this.steering.release(pending.turn.turnListener);
    this.withdrawModes(pending.turn.turnListener);
    if (this.replying === pending.turn)
      this.replying = null;
    if (!Object.isNull(pending.ended))
      pending.turn.settleResult(pending.ended);
    else if (!Object.isNull(failure))
      pending.turn.fail(failure);
    try {
      await pending.turn.finishAsync();
    }
    catch (error) {
      pending.done.reject(error);
      return;
    }
    pending.done.resolve(false);
  }

  private settleHeld(pending: ClaudePendingRun): void {
    this.pending = null;
    pending.done.resolve(true);
  }

  private closeWhenIdle(): void {
    if (this.closed) {
      this.dropEnded();
      return;
    }
    if (!Object.isNull(this.pending) || this.reserved || this.waking)
      return;
    if (this.isRunningTasks) {
      this.stopIdle();
      this.silence.start();
      return;
    }
    if (!this.notified) {
      this.silence.stop();
      if (this.outdated || !Object.isNull(this.retiredFor))
        this.close();
      else
        this.waitToCompact();
      return;
    }
    this.graceTimer ??= setTimeout(() => {
      this.graceTimer = null;
      this.notified = false;
      const ended = this.ended;
      this.ended = [];
      if (ended.length === 0)
        this.closeWhenIdle();
      else
        void this.wakeForEndedAsync(ended);
    }, this.wakeGrace);
  }

  private keepOpen(): void {
    this.silence.stop();
    this.stopIdle();
  }

  private stopIdle(): void {
    this.idle.stop();
    this.compaction?.stop();
    this.compaction = null;
    this.reminding?.stop();
    this.reminding = null;
  }

  private endIdle(): void {
    const left = this.reminders.openFor(this.timer.now());
    if (left <= 0) {
      this.close();
      return;
    }
    this.reminding = new Deadline(this.timer, left, () => this.endIdle());
    this.reminding.start();
  }

  public waitForReminder(sessionId: string, reminder: TurnReminder, listener: ITurnListener): void {
    const query = this.query;
    if (Object.isNull(query))
      return;
    this.currentSessionId = sessionId;
    this.reminders.expect(reminder);
    this.listener = listener;
    this.pumping = true;
    this.pumped = this.pump(query);
    this.closeWhenIdle();
  }

  public async noteReminderToolAsync(input: PostToolUseHookInput): Promise<void> {
    await this.keepRemindersAsync(input.session_id, false,
      () => this.reminders.noteTool(input.tool_name, input.tool_input, input.tool_response, this.timer.now()));
  }

  public async noteRemindersAsync(input: StopHookInput): Promise<void> {
    const crons = input.session_crons;
    if (!Object.isUndefined(crons))
      await this.keepRemindersAsync(input.session_id, true, () => {
        this.reminders.read(crons, this.timer.now());
        return true;
      });
  }

  public async refusesPromptAsync(sessionId: string, prompt: string): Promise<boolean> {
    if (this.sentPrompts.has(prompt.trim()))
      return false;
    try {
      const isRefused = await this.listener?.refusesReminderAsync?.(ClaudeReminders.promptsOf(prompt)) ?? false;
      if (isRefused)
        this.refusedReminders += 1;
      return isRefused;
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeReminderNotChecked(sessionId, this.diagnostics.describe(error)));
      return false;
    }
  }

  private async keepRemindersAsync(sessionId: string, isWhole: boolean, note: () => boolean): Promise<void> {
    try {
      if (note())
        await this.listener?.onRemindersAsync?.(new ReminderReport(sessionId, this.openedAt, this.timer.now(), this.reminders.waiting,
          this.readyAt, isWhole, this.reminders.takeRemoved()));
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeRemindersNotKept(sessionId, this.diagnostics.describe(error)));
    }
  }

  private waitToCompact(): void {
    const compactable = this.compactable;
    const left = this.compactBy - this.timer.now();
    if (Object.isNull(compactable) || left <= 0)
      this.idle.start();
    else if (Object.isNull(this.compaction)) {
      this.compaction = new Deadline(this.timer, left, () => this.compactIdle(compactable));
      this.compaction.start();
    }
  }

  private compactIdle(listener: ITurnListener): void {
    this.compactable = null;
    this.compacting = this.compactIdleAsync(listener);
  }

  private async compactIdleAsync(listener: ITurnListener): Promise<void> {
    let wake: WakeTurn | null;
    try {
      wake = await listener.onWakeAsync(new TurnWake(null, null, true));
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeCompactionWakeFailed(this.currentSessionId, this.diagnostics.describe(error)));
      this.closeWhenIdle();
      return;
    }
    const taken = this.closed || this.reserved || !Object.isNull(this.pending);
    if (Object.isNull(wake)) {
      if (!taken)
        this.endIdle();
      return;
    }
    if (taken) {
      await this.endUnsentWakeAsync(wake);
      return;
    }
    this.keepOpen();
    this.waking = true;
    const turn = this.beginWake(wake, null, false);
    if (!await this.refreshedAsync(turn) || !this.isOpenWake(turn)) {
      await this.closeStepAsync(this.endWakeAsync(null));
      this.waking = false;
      this.denyUnadmitted();
      this.closeWhenIdle();
      return;
    }
    this.admit();
    this.send(ClaudePrompt.of(CoreResources.compactCommand, [], randomUUID()));
    this.unstarted.start();
  }

  private async endTurnlessWakeAsync(): Promise<void> {
    await this.endWakerAsync(Resources.claudeWakeRanNoTurn);
  }

  private async endOpenWakeAsync(note: string | null, query: IClaudeQuery | null): Promise<void> {
    if (await this.endWakerAsync(note))
      await this.afterTurnAsync(query);
  }

  private endUnstartedWake(note: string | null): void {
    this.interruptQuery();
    this.discarding = true;
    void this.closeStepAsync(this.endOpenWakeAsync(note, this.query));
  }

  private async endWakerAsync(note: string | null): Promise<boolean> {
    const waker = this.waker;
    if (Object.isNull(waker))
      return false;
    if (!Object.isNull(waker.ended)) {
      this.unstarted.stop();
      await this.closeStepAsync(this.endWakeAsync(null));
      return true;
    }
    this.waker = null;
    this.returnFromWake();
    this.steering.release(waker.wake);
    this.withdrawModes(waker.wake);
    this.admitted = false;
    this.renewing = null;
    this.unstarted.stop();
    try {
      await waker.turn.endUnsentAsync(note);
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeWakeNoteFailed(this.currentSessionId, this.diagnostics.describe(error)));
    }
    finally {
      waker.wake.end(waker.turn.toResult());
    }
    return true;
  }

  private noteSent(message: SDKUserMessage): void {
    const content = message.message.content;
    const texts = typeof content === "string" ? [content] : content.flatMap(t => t.type === Resources.textBlockType ? [t.text] : []);
    for (const text of texts)
      this.sentPrompts.add(text.trim());
  }

  private send(message: SDKUserMessage): void {
    this.idleReported = false;
    this.noteSent(message);
    this.input.push(message);
  }

  private sendPending(pending: ClaudePendingRun, message: SDKUserMessage): void {
    this.idleReported = false;
    pending.isSent = true;
    pending.turn.markSent();
    pending.followsTask = this.ended.length > 0;
    this.noteSent(message);
    this.input.push(message, () => pending.markWritten());
  }

  private async endExceededWakeAsync(wake: WakeTurn, note: string): Promise<void> {
    this.diagnostics.write(Resources.formatClaudeWakeExceedsLaunch(this.currentSessionId));
    this.retiredFor ??= Resources.claudeClosedCause;
    this.abort.abort();
    this.close();
    await this.endUnsentWakeAsync(wake, note);
  }

  private async endUnsentWakeAsync(wake: WakeTurn, note: string | null = null): Promise<void> {
    const stream = new DeltaStream(wake, this.streamInterval, this.diagnostics);
    const turn = new ClaudeTurn(wake, this.currentSessionId, stream, null, undefined, undefined, undefined, undefined, null, null, undefined, undefined, null,
      null, this.diagnostics);
    turn.markSent();
    try {
      await turn.endUnsentAsync(note);
    }
    finally {
      wake.end(turn.toResult());
    }
  }

  private beginWake(wake: WakeTurn, leave: (() => Promise<string | null>) | null, hasEnded: boolean): ClaudeTurn {
    const stream = new DeltaStream(wake, this.streamInterval, this.diagnostics);
    const turn = new ClaudeTurn(wake, this.currentSessionId, stream, null, this.tasks, this.requestTimeout, this.plan, this.subAgents, leave, null,
      Resources.claudeDisplayName, this.terminalSecrets, null, null, this.diagnostics, this.stepLimit, t => this.planAgainAsync(t),
      () => this.workingMode, this.usage);
    turn.markSent();
    const waker = new ClaudeWakeRun(turn, wake, hasEnded);
    this.waker = waker;
    this.admitted = false;
    this.listener = wake;
    this.applied = turn;
    wake.onInterrupt(() => {
      turn.markInterrupted();
      this.restartStop();
      const current = this.waker === waker;
      if (current)
        this.steering.stop();
      if (current && !this.admitted)
        this.denyUnadmitted();
      if (current && this.unstarted.isRunning)
        this.endUnstartedWake(null);
      else if (current && this.idleReported)
        void this.closeStepAsync(this.endOpenWakeAsync(null, this.query));
      else if (current && !waker.isTurnOver)
        this.interruptQuery();
    });
    return turn;
  }

  private clearGrace(): void {
    if (Object.isNull(this.graceTimer))
      return;
    clearTimeout(this.graceTimer);
    this.graceTimer = null;
  }

  public keepKeyHandoff(handoff: ClaudeKeyHandoff): void {
    this.keyHandoff = handoff;
  }

  private describe(error: unknown): string {
    const description = FailureDescriber.describe(error);
    const stderr = this.stderr;
    return this.diagnostics.hide(stderr.isEmpty || this.keyHandoff.isKeyed ? description
      : `${description}${Resources.lineSeparator}${Resources.stderrHeading}${Resources.lineSeparator}${stderr.toString()}`);
  }
}
