/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  FastModeDisabledReason,
  FastModeState,
  PermissionResult,
  SDKAPIRetryMessage,
  SDKAssistantMessage,
  SDKMessage,
  SDKPartialAssistantMessage,
  SDKRateLimitInfo,
  SDKResultMessage,
  SDKSystemMessage,
  SDKUserMessage,
  SDKUserMessageReplay
} from "@anthropic-ai/claude-agent-sdk";
import type { BetaContentBlock } from "@anthropic-ai/sdk/resources/beta/messages/messages.mjs";
import type { ContentBlockParam, ToolResultBlockParam } from "@anthropic-ai/sdk/resources";

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ApprovalAsk, type ITurnListener, QuestionAsk, TimeoutException, TurnDetail, TurnOutcome, TurnResult, TurnRetry, TurnStart,
  UsageLimit } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, type ContextUsage, DetailKind, JsonDepth, ObservedSettings, type PlanWindow,
  ReplyPlan, ReplyUsage } from "@noldova/teamrun.protocol";
import { ApprovalQuestion, HiddenRequest, ProviderContextWindows, type QuestionAnswer, QuestionOption, ReplyAction,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ShellDialect } from "../../enums/shell-dialect.js";
import { EditPatch } from "../../models/edit-patch.js";
import { ReadStep } from "../../models/read-step.js";
import { RequestSummary } from "../../models/request-summary.js";
import { ShellStep } from "../../models/shell-step.js";
import type { TailBuffer } from "../../models/tail-buffer.js";
import { TerminalToolCall } from "../../models/terminal-tool-call.js";
import { TerminalToolResult } from "../../models/terminal-tool-result.js";
import { TypedCall } from "../../models/typed-call.js";
import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { Resources } from "../../resources.js";
import type { RoleApplication } from "@noldova/teamrun.protocol";
import { CommandOutputDecoder } from "../command-output-decoder.js";
import { CommandTitleReader } from "../command-title.reader.js";
import type { IClaudeSubAgent } from "../../interfaces/i-claude-sub-agent.js";
import { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudePlan } from "./claude-plan.js";
import { ClaudeSubAgents } from "./claude-sub-agents.js";
import { ClaudeTasks } from "./claude-tasks.js";
import { ClaudeUsageLedger } from "./claude-usage-ledger.js";
import { ClaudeUsageReader } from "./claude-usage.reader.js";
import type { DeltaStream } from "../delta-stream.js";
import { PlanDetails } from "../plan-details.js";
import { SummaryText } from "../summary-text.js";
import { TerminalSecrets } from "../terminal-secrets.js";
import { TerminalToolReader } from "../terminal-tool.reader.js";
import { ToolTitleReader } from "../tool-title.reader.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { WriteTargetReader } from "../write-target.reader.js";

export class ClaudeTurn {
  private static readonly noReplyUsage: ReplyUsage = new ReplyUsage(null, null, null, null);

  private readonly listener: ITurnListener;
  private readonly resumeNativeSessionId: string | null;
  private currentSessionId: string | null = null;
  private lastEntryId: string | null = null;
  private currentObserved: ObservedSettings = new ObservedSettings(Resources.claudeKindId, null, null, null);
  private currentOutcome: TurnOutcome | null = null;
  private currentError: string | null = null;
  private currentAction: ReplyAction | null = null;
  private rejected: UsageLimit | null = null;
  private limit: UsageLimit | null = null;
  private interrupted: boolean = false;
  private readonly stopped: AbortController = new AbortController();
  private started: boolean = false;
  private accountRefused: boolean = false;
  private sent: boolean = false;
  private heldAtExit: (() => Promise<void>) | null = null;
  private billed: boolean = false;
  private approvalCounter: number = 0;
  private readonly stream: DeltaStream;
  private readonly streamBlockIds: Map<number, string> = new Map();
  private readonly texts: Map<string, TurnDetail[]> = new Map();
  private readonly denied: Set<string> = new Set();
  private readonly allowed: Set<string> = new Set();
  private readonly terminalCalls: Map<string, TerminalToolCall> = new Map();
  private readonly moved: Map<string, () => Promise<void>> = new Map();
  private readonly unkeptResults: Map<string, TypedCall> = new Map();
  private streamOrdinal: number = 0;
  private deliveredBlocks: number = 0;
  private readonly roleApplied: RoleApplication | null;
  private readonly requestTimeout: number;
  private readonly tasks: ClaudeTasks;
  private readonly plan: ClaudePlan;
  private readonly subAgents: ClaudeSubAgents;
  private readonly terminalSecrets: TerminalSecrets;
  private readonly leavePlan: (() => Promise<string | null>) | null;
  private leaving: Promise<void> = Promise.resolve();
  private planned: { readonly windows: readonly PlanWindow[]; readonly readAt: string } | null = null;
  private readonly notes: string[] = [];
  private readonly chosenWindow: number | null;
  private readonly modelName: string;
  private readonly keyLabel: string | null;
  private readonly server: string | null;
  private readonly diagnostics: ClaudeDiagnostics;
  private readonly stepLimit: number | null;
  private readonly planAgainAsync: ((turn: ClaudeTurn) => Promise<void>) | null;
  private readonly workingModeOf: () => string | null;
  private readonly usage: ClaudeUsageLedger;
  private spent: ReplyUsage = ClaudeUsageLedger.none;
  private reportedWindow: number | null = null;
  private compactable: boolean = false;
  private compacting: boolean = false;
  private retrying: boolean = false;
  private leftAlone: boolean = false;

  public constructor(listener: ITurnListener, resumeNativeSessionId: string | null, stream: DeltaStream, roleApplied: RoleApplication | null = null,
    tasks: ClaudeTasks = new ClaudeTasks(), requestTimeout: number = Resources.claudeUsageTimeout, plan: ClaudePlan = new ClaudePlan(),
    subAgents: ClaudeSubAgents = new ClaudeSubAgents(), leavePlan: (() => Promise<string | null>) | null = null, chosenWindow: number | null = null,
    modelName: string = Resources.claudeDisplayName, terminalSecrets: TerminalSecrets = new TerminalSecrets(),
    keyLabel: string | null = null, server: string | null = null, diagnostics: ClaudeDiagnostics = new ClaudeDiagnostics(),
    stepLimit: number | null = null, planAgainAsync: ((turn: ClaudeTurn) => Promise<void>) | null = null,
    workingModeOf: () => string | null = () => null, usage: ClaudeUsageLedger = new ClaudeUsageLedger()) {
    this.listener = listener;
    this.resumeNativeSessionId = resumeNativeSessionId;
    this.stream = stream;
    this.roleApplied = roleApplied;
    this.tasks = tasks;
    this.requestTimeout = requestTimeout;
    this.plan = plan;
    this.subAgents = subAgents;
    this.leavePlan = leavePlan;
    this.chosenWindow = chosenWindow;
    this.modelName = modelName;
    this.terminalSecrets = terminalSecrets;
    this.keyLabel = keyLabel;
    this.server = server;
    this.diagnostics = diagnostics;
    this.stepLimit = stepLimit;
    this.planAgainAsync = planAgainAsync;
    this.workingModeOf = workingModeOf;
    this.usage = usage;
  }

  public get turnListener(): ITurnListener {
    return this.listener;
  }

  public get sessionId(): string | null {
    return this.currentSessionId;
  }

  public get observed(): ObservedSettings {
    return this.currentObserved;
  }

  public get outcome(): TurnOutcome | null {
    return this.currentOutcome;
  }

  public get isInterrupted(): boolean {
    return this.interrupted;
  }

  public get stopSignal(): AbortSignal {
    return this.stopped.signal;
  }

  public get isSent(): boolean {
    return this.sent;
  }

  public get modelWindow(): number | null {
    return this.reportedWindow;
  }

  public get compactsWhenIdle(): boolean {
    return this.compactable;
  }

  public get hasStarted(): boolean {
    return this.started;
  }

  public get isAccountRefused(): boolean {
    return this.accountRefused;
  }

  public get error(): string | null {
    return this.currentError;
  }

  public async readAccountRefusalAsync(stderr: TailBuffer, limit: number, signal: AbortSignal): Promise<void> {
    this.accountRefused = !this.started && this.currentOutcome === TurnOutcome.Failed
      && (Resources.claudeAccountRefusalPattern.test(String(this.currentError))
        || await stderr.holdsAsync(Resources.claudeAccountRefusalPattern, limit, signal));
    if (signal.aborted && this.currentOutcome === TurnOutcome.Failed)
      this.currentOutcome = TurnOutcome.Interrupted;
  }

  public async finishAsync(): Promise<void> {
    await this.stream.flushAsync(true);
    await this.leaving;
    await this.deliverNotesAsync();
    this.settle(TurnOutcome.Failed, Resources.claudeNoResult);
  }

  public async deliverNotesAsync(): Promise<void> {
    const planned = this.planned;
    this.planned = null;
    if (!Object.isNull(planned))
      try {
        await this.listener.onPlanUsageAsync(planned.windows, planned.readAt);
      }
      catch { }
    for (let note = this.notes.shift(); !Object.isUndefined(note); note = this.notes.shift())
      await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, this.diagnostics.hide(note), null, null));
  }

  public markInterrupted(): void {
    this.interrupted = true;
    this.stopped.abort();
  }

  public markHeldAtExit(wait: () => Promise<void>): void {
    this.heldAtExit = wait;
  }

  public async canSendAfterWakeAsync(signal: AbortSignal): Promise<boolean> {
    if (Object.isNull(this.heldAtExit) || this.sent || signal.aborted)
      return false;
    const stopped = Promise.withResolvers<void>();
    const stop = (): void => stopped.resolve();
    signal.addEventListener(Resources.abortEvent, stop, { once: true });
    try {
      await Promise.race([this.heldAtExit(), stopped.promise]);
      return !signal.aborted;
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
    }
  }

  public markSent(): void {
    this.sent = true;
  }

  public fail(error: string): void {
    this.settle(TurnOutcome.Failed, error);
  }

  public async endUnsentAsync(note: string | null): Promise<void> {
    this.currentSessionId ??= this.resumeNativeSessionId;
    if (Object.isNull(note))
      this.interrupted = true;
    else
      await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, this.diagnostics.hide(note), null, null));
    this.settle(this.interrupted ? TurnOutcome.Interrupted : TurnOutcome.Completed, null);
  }

  public async endWithAsync(note: string): Promise<void> {
    await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, this.diagnostics.hide(note), null, null));
    this.settle(this.interrupted ? TurnOutcome.Interrupted : TurnOutcome.Completed, null);
  }

  public async decide(toolName: string, input: Record<string, unknown>, signal: AbortSignal, toolUseId: string, subAgent: string | null = null,
    resultsIn: ClaudeTurn | null = null, reason: string | null = null, followsMode: boolean = false,
    allowsAll: () => boolean = () => false): Promise<PermissionResult> {
    const payload = JsonDepth.read(input, Resources.toolInputPath);
    this.approvalCounter += 1;
    const requestId = [this.currentSessionId ?? Resources.pendingSessionId, String(this.approvalCounter)].join(Resources.requestIdSeparator);
    if (toolName === Resources.claudeAskUserQuestionTool)
      return this.ask(requestId, input, payload, signal, subAgent);
    if (ClaudePlan.isPlanTool(toolName))
      return { behavior: Resources.allowBehavior, updatedInput: input };
    const asker = Object.isNull(subAgent) ? {} : { [Resources.subAgentField]: subAgent };
    const further = { ...asker, ...Object.isNull(reason) ? {} : { [Resources.askReasonField]: reason } };
    const ask = ClaudePlan.askOf(requestId, toolName, payload, further) ?? ClaudeTurn.askOf(requestId, toolName, payload, asker, further, followsMode);
    const decision = ask.followsMode && allowsAll() ? Resources.claudeAllowDecision : await this.listener.onApprovalRequested(ask, signal);
    if (decision === Resources.claudeAllowDecision) {
      (resultsIn ?? this).allowed.add(toolUseId);
      return { behavior: Resources.allowBehavior, updatedInput: input };
    }
    if (decision === Resources.claudeDenyDecision)
      (resultsIn ?? this).denied.add(toolUseId);

    return { behavior: Resources.denyBehavior, message: Resources.claudeDenied };
  }

  public toResult(): TurnResult {
    const outcome = this.currentOutcome ?? TurnOutcome.Failed;
    const error = outcome === TurnOutcome.Failed ? this.currentError ?? Resources.claudeNoResult : null;

    return new TurnResult(outcome, this.currentSessionId, this.currentObserved, error, this.lastEntryId, this.currentAction,
      outcome === TurnOutcome.Failed ? this.limit : null, null, this.sent);
  }

  public async handle(message: SDKMessage, query: IClaudeQuery): Promise<void> {
    await this.deliverNotesAsync();
    if (message.type === Resources.systemMessageType && message.subtype === Resources.apiRetrySubtype) {
      this.handleRetry(message, query);
      return;
    }
    this.endRetrying();
    if (message.type === Resources.systemMessageType) {
      if (message.subtype === Resources.initSubtype)
        await this.handleInit(message, query);
      else if (message.subtype === Resources.thinkingTokensSubtype)
        this.listener.onThinking();
      else if (message.subtype === Resources.statusSubtype) {
        this.reportCompacting(message.status === Resources.compactingStatus);
        if (this.leftAlone && !Object.isUndefined(message.permissionMode))
          this.reportMode();
      }
      else if (message.subtype === Resources.modelRefusalFallbackSubtype)
        await this.takeBackAsync(message.retracted_message_uuids);
      else if (message.subtype === Resources.compactBoundarySubtype) {
        await this.stream.flushAsync();
        await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatContextCompacted(Resources.claudeDisplayName), Resources.compactionPayload,
          message.uuid));
      }
      return;
    }
    if (message.type === Resources.streamEventType) {
      this.handleStreamEvent(message);
      return;
    }
    if (message.type === Resources.rateLimitEventType) {
      this.rejected = ClaudeTurn.limitOf(message.rate_limit_info);
      return;
    }
    await this.stream.flushAsync();
    if ((message.type === Resources.assistantMessageType || message.type === Resources.userMessageType) && Object.isNull(message.parent_tool_use_id)
      && !Object.isUndefined(message.uuid)) {
      this.lastEntryId = message.uuid;
      this.tasks.noteEntry(message.uuid);
    }
    if (message.type === Resources.assistantMessageType)
      await this.handleAssistantAsync(message);
    else if (message.type === Resources.userMessageType)
      await this.handleUserAsync(message);
    else if (message.type === Resources.resultMessageType)
      await this.handleResult(message, query);
  }

  private handleRetry(message: SDKAPIRetryMessage, query: IClaudeQuery): void {
    const refusable = !Object.isNull(this.keyLabel) || !Object.isNull(this.server) || message.attempt > 1;
    if (refusable && (message.error_status === Resources.unauthorizedStatus || message.error === Resources.authenticationFailedError)) {
      this.refuse();
      void query.interrupt().catch(() => undefined);
      return;
    }
    if (!Number.isInteger(message.attempt) || message.attempt < 1 || !Number.isInteger(message.max_retries) || message.max_retries < message.attempt)
      return;
    this.retrying = true;
    this.listener.onRetrying?.(new TurnRetry(message.attempt, message.max_retries, Resources.formatClaudeRetryReason(message.error_status, message.error)));
  }

  private endRetrying(): void {
    if (!this.retrying)
      return;
    this.retrying = false;
    this.listener.onRetrying?.(null);
  }

  private refuse(): void {
    if (!Object.isNull(this.server))
      this.settle(TurnOutcome.Failed, Resources.formatClaudeServerRefused(this.server));
    else if (Object.isNull(this.keyLabel))
      this.settle(TurnOutcome.Failed, Resources.claudeSignInRefused, ReplyAction.SignIn);
    else
      this.settle(TurnOutcome.Failed, Resources.formatClaudeKeyRefused(this.keyLabel));
  }

  private reportCompacting(compacting: boolean): void {
    if (compacting !== this.compacting)
      this.listener.onCompacting(compacting);
    this.compacting = compacting;
  }

  private handleStreamEvent(message: SDKPartialAssistantMessage): void {
    if (!Object.isNull(message.parent_tool_use_id))
      return;

    const event = message.event;
    if (event.type === Resources.messageStartEventType) {
      this.streamOrdinal += 1;
      this.streamBlockIds.clear();
      this.deliveredBlocks = 0;
      return;
    }
    if (event.type !== Resources.contentBlockDeltaEventType)
      return;

    const separator = Resources.requestIdSeparator;
    const id = `${message.session_id}${separator}${Resources.streamIdPrefix}${this.streamOrdinal}${separator}${event.index}`;
    if (event.delta.type === Resources.textDeltaType) {
      this.streamBlockIds.set(event.index, id);
      this.stream.append(id, DetailKind.Text, event.delta.text);
    }
    else if (event.delta.type === Resources.thinkingDeltaType) {
      this.streamBlockIds.set(event.index, id);
      this.stream.append(id, DetailKind.Reasoning, event.delta.thinking);
    }
  }

  private async handleInit(message: SDKSystemMessage, query: IClaudeQuery): Promise<void> {
    if (this.started)
      return;
    this.started = true;
    this.currentSessionId = message.session_id;
    this.billed = message.apiKeySource !== Resources.claudeApiKeySourceNone;
    this.currentObserved = new ObservedSettings(Resources.claudeKindId, message.model, message.effort ?? null, message.claude_code_version, false,
      ClaudeTurn.speedOf(message), ClaudeTurn.speedUnavailableOf(message));
    await this.listener.onStartedAsync(new TurnStart(message.session_id, message.session_id === this.resumeNativeSessionId, this.roleApplied));
    await this.listener.onObservedAsync(this.currentObserved);
    if (Object.isNullOrUndefined(message.effort))
      await this.readEffort(query);
    this.readPlan(query);
  }

  private readPlan(query: IClaudeQuery): void {
    const readAt = new Date().toISOString();
    void Promise.resolve()
      .then(() => query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }))
      .then(response => {
        const windows = ClaudeUsageReader.readPlan(response);
        if (!Object.isNull(windows))
          this.planned = { windows, readAt };
      })
      .catch(() => undefined);
  }

  private async readEffort(query: IClaudeQuery): Promise<void> {
    const effort = await Promise.resolve().then(() => query.getSettings()).then(t => t.applied?.effort, () => null);
    if (typeof effort !== "string")
      return;
    const observed = this.currentObserved;
    this.currentObserved = new ObservedSettings(observed.kind, observed.model, effort, observed.harnessVersion, observed.unavailableModel,
      observed.speed, observed.speedUnavailable);
    await this.listener.onObservedAsync(this.currentObserved);
  }

  private async takeBackAsync(messages: readonly string[] | undefined): Promise<void> {
    if (Object.isUndefined(messages))
      return;
    for (const id of messages) {
      const texts = this.texts.get(id);
      this.texts.delete(id);
      if (!Object.isUndefined(texts))
        for (const text of texts)
          await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.claudeAnswerTakenBack, null, text.providerItemId, text.parentItemId));
    }
  }

  private async handleAssistantAsync(message: SDKAssistantMessage): Promise<void> {
    await this.takeBackAsync(message.supersedes);
    if (!Object.isNull(message.parent_tool_use_id)) {
      await this.handleNestedAsync(message);
      return;
    }
    const isAtLimit = message.error === Resources.rateLimitAssistantError && !Object.isNull(this.rejected);
    if (isAtLimit)
      this.limit = this.rejected;
    if (message.error === Resources.authenticationFailedError)
      this.refuse();

    for (const [index, block] of message.message.content.entries()) {
      const position = this.deliveredBlocks + index;
      const streamed = this.streamBlockIds.get(position);
      if (!isAtLimit || message.message.model !== Resources.claudeNoticeModel)
        await this.handleBlockAsync(block, streamed ?? `${message.uuid}${Resources.requestIdSeparator}${index}`, message.uuid);
      if (!Object.isUndefined(streamed)) {
        this.stream.forget(streamed);
        this.streamBlockIds.delete(position);
      }
    }
    this.deliveredBlocks += message.message.content.length;
    if (message.message.model !== Resources.claudeNoticeModel && message.message.model !== this.currentObserved.model) {
      const observed = this.currentObserved;
      this.currentObserved = new ObservedSettings(observed.kind, message.message.model, observed.effort, observed.harnessVersion,
        observed.unavailableModel, observed.speed, observed.speedUnavailable);
      await this.listener.onObservedAsync(this.currentObserved);
    }
  }

  private async handleNestedAsync(message: SDKAssistantMessage): Promise<void> {
    const parent = this.subAgents.ofMessage(message);
    if (Object.isUndefined(parent))
      return;
    if (message.message.model !== Resources.claudeNoticeModel)
      await this.subAgents.noteModelAsync(parent.agent.toolUseId!, message.message.model);
    for (const [index, block] of message.message.content.entries())
      await this.handleBlockAsync(block, `${message.uuid}${Resources.requestIdSeparator}${index}`, message.uuid, parent);
  }

  private async handleBlockAsync(block: BetaContentBlock, id: string, messageId: string, parent: IClaudeSubAgent | null = null): Promise<void> {
    if (block.type === Resources.textBlockType) {
      if (String.isNullOrWhitespace(block.text))
        return;
      const text = new TurnDetail(Object.isNull(parent) ? DetailKind.Text : DetailKind.Note, block.text, null, id, parent?.itemId ?? null);
      this.texts.set(messageId, [...this.texts.get(messageId) ?? [], text]);
      await this.listener.onDetailAsync(text);
      return;
    }
    if (block.type === Resources.thinkingBlockType) {
      if (Object.isNull(parent) && !String.isNullOrWhitespace(block.thinking))
        await this.listener.onDetailAsync(new TurnDetail(DetailKind.Reasoning, this.diagnostics.hide(block.thinking).slice(0, Resources.maximumReasoningLength),
          null, id));
      return;
    }
    if (block.type === Resources.toolUseBlockType && ClaudePlan.tracks(block.name)) {
      await this.reportPlanAsync((parent?.plan ?? this.plan).noteToolUse(block.name, block.id, block.input), parent);
      return;
    }
    if (block.type === Resources.toolUseBlockType && ClaudeSubAgents.isAgentTool(block.name)) {
      await this.subAgents.startAsync(block.id, id, block.input, this, parent?.itemId ?? null);
      return;
    }
    if (block.type === Resources.toolUseBlockType) {
      const input = JsonDepth.read(block.input, Resources.toolInputPath);
      const parentItemId = parent?.itemId ?? null;
      const terminalTool = ClaudeTurn.terminalStepOf(block.name);
      if (!Object.isNull(terminalTool)) {
        const shown = this.terminalSecrets.inputOf(block.id, terminalTool, input);
        this.terminalCalls.set(block.id, new TerminalToolCall(terminalTool, shown, id, parentItemId));
        await this.listener.onDetailAsync(TerminalToolReader.read(terminalTool, shown, null,
          { toolUseId: block.id, ...TerminalToolReader.servedFieldsOf(terminalTool, shown) }, id, parentItemId));
        return;
      }
      const served = ClaudeTurn.servedToolOf(block.name);
      const call = Object.isNull(served) ? new TypedCall(null, input, null) : TypedCallReader.read(input, served);
      if (!TypedCallReader.keepsOutput(call))
        this.unkeptResults.set(block.id, call);
      const kind = ClaudeTurn.classify(block.name) === ApprovalKind.Tool ? DetailKind.Note : ClaudeTurn.toDetailKind(block.name);
      const command = ClaudeTurn.commandOf(block.name, input);
      if (!Object.isNull(command))
        this.tasks.noteCommand(block.id, command);
      const title = Object.isNull(command) ? ToolTitleReader.titleOf(block.name, call.input) : ClaudeTurn.titleOf(block.name, input, command);
      const writes = Object.isNull(command) ? null : WriteTargetReader.targetsOf(command, ClaudeTurn.dialectOf(block.name));
      const payload = { tool: block.name, input: call.input, toolUseId: block.id, ...(Object.isNull(title) ? {} : { [Resources.titleField]: title }),
        ...(Object.isNull(writes) ? {} : writes.toJson()),
        ...(Object.isNull(command) ? {} : new ShellStep(command, ClaudeTurn.dialectOf(block.name)).toJson()),
        ...(block.name === Resources.claudeReadTool ? ReadStep.fieldsOf(input, Resources.claudeReadPathField, true) : {}),
        ...(Object.isNull(served) || TypedCallReader.isUnreadPage(call) ? {}
          : { [ProtocolResources.servedToolField]: served, ...Object.isNull(call.input) ? {} : { [ProtocolResources.servedInputField]: call.input } }) };
      await this.listener.onDetailAsync(new TurnDetail(kind, ClaudeTurn.summarize(block.name, call.input).text, payload, id, parentItemId, call.text));
    }
  }

  private async handleUserAsync(message: SDKUserMessage | SDKUserMessageReplay): Promise<void> {
    const parent = Object.isNull(message.parent_tool_use_id) ? null : this.subAgents.ofMessage(message);
    if (Object.isUndefined(parent))
      return;

    const content = message.message.content;
    if (Object.isString(content))
      return;

    for (const [index, block] of content.entries())
      await this.handleUserBlockAsync(block, Object.isUndefined(message.uuid) ? null : `${message.uuid}${Resources.requestIdSeparator}${index}`,
        message.tool_use_result, parent);
  }

  private async handleUserBlockAsync(block: ContentBlockParam, id: string | null, structured: unknown, parent: IClaudeSubAgent | null): Promise<void> {
    if (block.type !== Resources.toolResultBlockType)
      return;
    this.terminalSecrets.note(ClaudeTurn.structuredContentOf(structured));
    const plan = parent?.plan ?? this.plan;
    if (plan.owns(block.tool_use_id)) {
      const allowed = this.allowed.has(block.tool_use_id);
      const detail = plan.noteResult(block.tool_use_id, block.is_error ?? false, structured, this.denied.has(block.tool_use_id), allowed);
      await this.reportPlanAsync(detail, parent);
      if (!allowed || Object.isNull(detail) || !Object.isNull(parent))
        return;
      if (await this.listener.onPlanLeavingAsync?.() === true)
        this.leavePlanMode();
      else {
        if (!this.interrupted)
          await this.planAgainAsync?.(this);
        await this.reportPlanAsync(PlanDetails.text(ReplyPlan.fromJson(detail.payload).text, true));
      }
      return;
    }

    const call = this.terminalCalls.get(block.tool_use_id);
    if (!Object.isUndefined(call)) {
      this.terminalCalls.delete(block.tool_use_id);
      const ended = new TerminalToolResult(this.diagnostics.hideReport(ClaudeTurn.structuredContentOf(structured)),
        this.diagnostics.hide(CommandOutputDecoder.decode(ClaudeTurn.readToolResult(block))),
        block.is_error ?? false);
      const isDenied = this.denied.has(block.tool_use_id);
      await this.reportMovableAsync(block.tool_use_id, structured, t => this.listener.onDetailAsync(TerminalToolReader.read(call.tool, call.input,
        Object.isNull(t) ? ended : null, { toolUseId: block.tool_use_id, ...TerminalToolReader.servedFieldsOf(call.tool, call.input),
          ...isDenied ? { [Resources.deniedField]: true } : {}, ...ClaudeTurn.detachedFieldsOf(t) }, call.itemId, call.parentItemId)));
      return;
    }

    const decoded = this.diagnostics.hide(CommandOutputDecoder.decode(ClaudeTurn.readToolResult(block)));
    const typed = this.unkeptResults.get(block.tool_use_id);
    this.unkeptResults.delete(block.tool_use_id);
    const isError = block.is_error ?? false;
    const result = Object.isUndefined(typed) ? decoded
      : TypedCallReader.outputOf(typed, decoded, isError, this.denied.has(block.tool_use_id));
    await this.subAgents.noteResultAsync(block.tool_use_id, isError, structured, this.interrupted, result);
    this.tasks.noteResult(block.tool_use_id, result);
    const text = result.slice(0, Resources.maximumToolResultLength);
    await this.reportMovableAsync(block.tool_use_id, structured, t => this.listener.onDetailAsync(new TurnDetail(DetailKind.Note,
      String.isNullOrWhitespace(text) ? String.empty : text, { toolUseId: block.tool_use_id, isError,
        ...this.denied.has(block.tool_use_id) ? { [Resources.deniedField]: true } : {},
        ...ClaudeTurn.detachedFieldsOf(t), ...EditPatch.fieldsOf(structured) }, id, parent?.itemId ?? null)), !Object.isNull(id));
  }

  private async reportMovableAsync(toolUseId: string, structured: unknown, reportAsync: (detached: boolean | null) => Promise<void>,
    isRepeatable: boolean = true): Promise<void> {
    const detached = this.detachedOf(toolUseId, structured);
    if (detached === true && isRepeatable)
      this.moved.set(toolUseId, () => reportAsync(false));
    await reportAsync(detached);
  }

  public async endMovedAsync(toolUseId: string): Promise<void> {
    const report = this.moved.get(toolUseId);
    this.moved.delete(toolUseId);
    await report?.();
  }

  private detachedOf(toolUseId: string, structured: unknown): boolean | null {
    if (ClaudeTurn.isDetached(structured) || this.subAgents.takeMoved(toolUseId))
      return true;
    return this.tasks.takeMoved(toolUseId) || ClaudeTurn.isMarked(structured, Resources.claudeMovedCommandField) ? this.tasks.isRunningCall(toolUseId) : null;
  }

  private async reportPlanAsync(plan: TurnDetail | null, parent: IClaudeSubAgent | null = null): Promise<void> {
    if (Object.isNull(plan))
      return;
    await this.listener.onDetailAsync(Object.isNull(parent) ? plan
      : new TurnDetail(plan.kind, plan.text, plan.payload, [plan.providerItemId, parent.itemId].join(Resources.requestIdSeparator), parent.itemId));
  }

  private reportMode(): void {
    const mode = this.workingModeOf();
    if (!Object.isNull(mode))
      this.listener.onWorkingMode?.(mode);
  }

  private leavePlanMode(): void {
    if (Object.isNull(this.leavePlan)) {
      this.listener.onPlanLeft?.();
      return;
    }
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new TimeoutException(Resources.formatClaudePlanModeTimedOut(this.requestTimeout))), this.requestTimeout);
    });
    this.leaving = Promise.race([this.leavePlan(), timeout]).then(async mode => {
      this.listener.onPlanLeft?.();
      if (!Object.isNull(mode)) {
        await this.listener.onPlanLeftAsync(mode);
        return;
      }
      this.leftAlone = true;
      this.reportMode();
    }, (error: unknown) => {
      this.notes.push(Resources.formatClaudePlanModeKept(this.diagnostics.describe(error)));
    }).finally(() => clearTimeout(timer));
  }

  public async continueAsync(): Promise<void> {
    await this.deliverNotesAsync();
    this.endRetrying();
    await this.stream.flushAsync();
    const reply = this.addUsage();
    if (!Object.isNull(reply))
      await this.listener.onUsageAsync(reply);
  }

  private addUsage(): ReplyUsage | null {
    const latest = this.usage.latestTurn;
    const spent = Object.isNull(latest) ? ClaudeTurn.noReplyUsage : ClaudeUsageLedger.add(this.spent, latest);
    this.spent = spent;
    const cost = this.billed ? spent.costUsd : null;
    return Object.isNull(spent.inputTokens) && Object.isNull(spent.outputTokens) && Object.isNull(cost) ? null
      : new ReplyUsage(spent.inputTokens, spent.outputTokens, cost, null, spent.cacheReadTokens, spent.cacheWriteTokens);
  }

  private async handleResult(message: SDKResultMessage, query: IClaudeQuery): Promise<void> {
    await this.leaving;
    await this.deliverNotesAsync();
    this.settleResult(message);
    await this.observeSpeedAsync(message);
    this.reportedWindow = ClaudeUsageReader.readWindow(message, this.currentObserved.model);
    const reply = this.addUsage();
    const context = await this.readContext(query);
    this.compactable = !Object.isNull(context) && context.usedTokens >= Resources.idleCompactionTokens && ClaudeUsageReader.readsHourCache(message);
    if (!Object.isNull(context) && !Object.isNull(this.chosenWindow) && this.chosenWindow > context.windowTokens)
      await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, this.windowNoteOf(context.windowTokens, this.chosenWindow), null, null));
    const reported = Object.isNull(context) ? reply : (reply ?? ClaudeTurn.noReplyUsage).merge(new ReplyUsage(null, null, null, context));
    if (!Object.isNull(reported))
      await this.listener.onUsageAsync(reported);
  }

  public static isDetached(structured: unknown): boolean {
    return ClaudeTurn.isMarked(structured, Resources.claudeDetachedCallField);
  }

  private static isMarked(structured: unknown, field: string): boolean {
    return Object.isObject(structured) && (structured as Readonly<Record<string, unknown>>)[field] === true;
  }

  private windowNoteOf(window: number, chosen: number): string {
    const shown = ProviderContextWindows.nameOf(window);
    const wanted = ProviderContextWindows.nameOf(chosen);
    return Object.isNull(this.reportedWindow) || this.reportedWindow > window ? Resources.formatClaudeWindowCappedNote(shown, wanted)
      : Resources.formatClaudeModelWindowNote(this.modelName, shown, wanted);
  }

  private async readContext(query: IClaudeQuery): Promise<ContextUsage | null> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const timeout = new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), this.requestTimeout);
      });
      return ClaudeUsageReader.readContext(await Promise.race([query.getContextUsage({ detail: Resources.claudeContextDetail }), timeout]),
        this.chosenWindow);
    }
    catch {
      return null;
    }
    finally {
      clearTimeout(timer);
    }
  }

  private static limitOf(info: SDKRateLimitInfo): UsageLimit | null {
    if (info.status !== Resources.rejectedRateLimitStatus || Resources.allowedRateLimitStatuses.includes(info.overageStatus ?? String.empty))
      return null;
    return new UsageLimit(Object.isUndefined(info.resetsAt) ? null : new Date(info.resetsAt * Resources.millisecondsPerSecond).toISOString());
  }

  private async observeSpeedAsync(message: SDKResultMessage): Promise<void> {
    if (Object.isUndefined(message.fast_mode_state))
      return;
    const observed = this.currentObserved;
    this.currentObserved = new ObservedSettings(observed.kind, observed.model, observed.effort, observed.harnessVersion, observed.unavailableModel,
      ClaudeTurn.speedOf(message), ClaudeTurn.speedUnavailableOf(message));
    await this.listener.onObservedAsync(this.currentObserved);
  }

  private static speedOf(message: { fast_mode_state?: FastModeState }): string | null {
    return message.fast_mode_state === Resources.claudeFastModeOn ? Resources.claudeFastSpeed : null;
  }

  private static speedUnavailableOf(message: { fast_mode_state?: FastModeState; fast_mode_disabled_reason?: FastModeDisabledReason }): string | null {
    return message.fast_mode_state === Resources.claudeFastModeCooldown ? message.fast_mode_state : message.fast_mode_disabled_reason ?? null;
  }

  public settleResult(message: SDKResultMessage): void {
    this.currentSessionId = message.session_id;
    if (message.terminal_reason === Resources.promptTooLongReason) {
      this.settle(TurnOutcome.Failed, Resources.formatContextFull(Resources.claudeDisplayName));
      return;
    }
    if (!Object.isNull(this.limit)) {
      this.settle(TurnOutcome.Failed, Resources.formatUsageLimitReached(Resources.claudeDisplayName));
      return;
    }
    if (message.subtype === Resources.successSubtype) {
      if (message.is_error)
        this.settle(TurnOutcome.Failed, String.isNullOrWhitespace(message.result) ? Resources.claudeNoResult : message.result);
      else
        this.settle(TurnOutcome.Completed, null);
      return;
    }

    if (message.subtype === Resources.claudeStepLimitSubtype && !Object.isNull(this.stepLimit)) {
      this.settle(TurnOutcome.Failed, Resources.formatStepLimitReached(Resources.claudeDisplayName, this.stepLimit), ReplyAction.RaiseStepLimit);
      return;
    }

    this.settle(TurnOutcome.Failed, Resources.formatClaudeFailure(message.subtype, message.errors));
  }

  private settle(outcome: TurnOutcome, error: string | null, action: ReplyAction | null = null): void {
    this.endRetrying();
    if (!Object.isNull(this.currentOutcome))
      return;
    if (outcome === TurnOutcome.Failed && this.interrupted) {
      this.currentOutcome = TurnOutcome.Interrupted;
      return;
    }

    this.currentOutcome = outcome;
    this.currentAction = action;
    this.currentError = Object.isNull(error) ? error : this.diagnostics.hide(error);
  }

  private async ask(requestId: string, input: Record<string, unknown>, payload: JsonValue, signal: AbortSignal, subAgent: string | null): Promise<PermissionResult> {
    const questions = ClaudeTurn.readQuestions(payload);
    if (Object.isNull(questions))
      return { behavior: Resources.denyBehavior, message: Resources.claudeQuestionsUnreadable };
    let answers: readonly QuestionAnswer[] | null;
    try {
      answers = await this.listener.onQuestionsAsked(new QuestionAsk(requestId, Resources.claudeAskUserQuestionTool, questions, subAgent), signal);
    }
    catch {
      return { behavior: Resources.denyBehavior, message: Resources.claudeQuestionsUnanswered };
    }
    if (Object.isNull(answers))
      return { behavior: Resources.denyBehavior, message: Resources.claudeQuestionsSkipped };

    const answered = answers.map(t => [t.questionId, [...t.choices, ...(Object.isNull(t.text) ? [] : [t.text])].join(Resources.claudeAnswerSeparator)]);
    return { behavior: Resources.allowBehavior, updatedInput: { ...input, [Resources.answersField]: Object.fromEntries(answered) } };
  }

  private static readToolResult(block: ToolResultBlockParam): string {
    const content = block.content;
    if (Object.isUndefined(content))
      return String.empty;
    if (Object.isString(content))
      return content;

    return content.map(t => t.type === Resources.textBlockType ? t.text : String.empty).join(Resources.lineSeparator);
  }

  private static terminalStepOf(toolName: string): string | null {
    const tool = ClaudeTurn.servedToolOf(toolName);
    return !Object.isNull(tool) && TerminalToolReader.isStepTool(tool) ? tool : null;
  }

  private static servedToolOf(toolName: string): string | null {
    const prefix = `${Resources.claudeMcpToolKind}${Resources.claudeMcpNameSeparator}${ProtocolResources.mcpServerName}${Resources.claudeMcpNameSeparator}`;
    return toolName.startsWith(prefix) ? toolName.slice(prefix.length) : null;
  }

  private static detachedFieldsOf(detached: boolean | null): JsonObject {
    return Object.isNull(detached) ? {} : { [ProtocolResources.detachedField]: detached };
  }

  private static structuredContentOf(structured: unknown): JsonObject | null {
    const content = Object.isObject(structured) && !Array.isArray(structured)
      ? (structured as Readonly<Record<string, unknown>>)[Resources.structuredContentField] : undefined;
    return Object.isObject(content) && !Array.isArray(content) ? JsonDepth.read(content, Resources.claudeStructuredContentPath) as JsonObject : null;
  }

  private static classify(toolName: string): ApprovalKind {
    if (Resources.claudeCommandTools.includes(toolName))
      return ApprovalKind.Command;

    return Resources.claudeEditToolPattern.test(toolName) ? ApprovalKind.FileChange : ApprovalKind.Tool;
  }

  private static commandOf(toolName: string, input: JsonValue): string | null {
    if (ClaudeTurn.classify(toolName) !== ApprovalKind.Command || !Object.isObject(input) || Array.isArray(input))
      return null;
    const reader = JsonReader.fromValue(input, Resources.toolInputPath);
    const command = reader.hasField(Resources.claudeInputCommandKey) ? reader.readValue(Resources.claudeInputCommandKey) : null;
    return Object.isString(command) && !String.isNullOrWhitespace(command) ? command : null;
  }

  private static titleOf(toolName: string, input: JsonValue, command: string): string | null {
    const reader = JsonReader.fromValue(input, Resources.toolInputPath);
    const description = reader.hasField(Resources.claudeInputDescriptionKey) ? reader.readValue(Resources.claudeInputDescriptionKey) : null;
    if (Object.isString(description) && !String.isNullOrWhitespace(description))
      return description.trim();
    return CommandTitleReader.titleOf(command, ClaudeTurn.dialectOf(toolName));
  }

  private static dialectOf(toolName: string): ShellDialect {
    return toolName === Resources.claudePowerShellTool ? ShellDialect.PowerShell : ShellDialect.Posix;
  }

  private static toDetailKind(toolName: string): DetailKind {
    return ClaudeTurn.classify(toolName) === ApprovalKind.Command ? DetailKind.Command : DetailKind.FileChange;
  }

  private static summarize(toolName: string, input: JsonValue): RequestSummary {
    if (!Object.isObject(input) || Array.isArray(input))
      return new RequestSummary(toolName, false);

    const reader = JsonReader.fromValue(input, Resources.toolInputPath);
    const command = reader.hasField(Resources.claudeInputCommandKey) ? reader.readValue(Resources.claudeInputCommandKey) : null;
    if (Object.isString(command))
      return RequestSummary.ofTarget(toolName, command, ClaudeTurn.withoutNote(toolName, input));

    for (const key of Resources.claudeInputPathKeys) {
      const path = reader.hasField(key) ? reader.readValue(key) : null;
      if (Object.isString(path))
        return RequestSummary.ofTarget(toolName, path, input);
    }

    return RequestSummary.ofInputs(toolName, reader, SummaryText.isSecretTool(toolName));
  }

  private static withoutNote(toolName: string, input: JsonObject | readonly JsonValue[]): JsonValue {
    return toolName !== Resources.claudeBashTool ? input
      : Object.fromEntries(Object.entries(input).filter(([key, value]) => key !== Resources.claudeInputDescriptionKey || !Object.isString(value)));
  }

  private static readQuestions(payload: JsonValue): readonly ApprovalQuestion[] | null {
    try {
      return JsonReader.fromValue(payload, Resources.toolInputPath).readObjectArray(Resources.questionsField).map(t => new ApprovalQuestion(
        t.readNonBlankString(Resources.questionField), t.readString(Resources.headerField), t.readNonBlankString(Resources.questionField),
        t.readObjectArray(Resources.optionsField).map(u => new QuestionOption(u.readNonBlankString(Resources.labelField), u.readString(Resources.descriptionField))),
        t.readBoolean(Resources.multiSelectField), true, false));
    }
    catch {
      return null;
    }
  }

  private static askOf(requestId: string, toolName: string, payload: JsonValue, asker: JsonObject, further: JsonObject,
    followsMode: boolean): ApprovalAsk {
    const summary = ClaudeTurn.summarize(toolName, payload);
    const typed = TypedCallReader.read(payload, toolName);
    return new ApprovalAsk(requestId, ClaudeTurn.classify(toolName), toolName, summary.text, { tool: toolName, input: payload, ...further },
      ClaudeTurn.decisions(), summary.isWhole && Object.keys(further).length === 0,
      typed.isTyped ? new HiddenRequest(toolName, { tool: toolName, input: typed.endedInput, ...asker }) : null, followsMode);
  }

  private static decisions(): readonly ApprovalOption[] {
    return [
      new ApprovalOption(Resources.claudeAllowDecision, Resources.allowLabel, ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(Resources.claudeDenyDecision, Resources.denyLabel, ApprovalOutcome.Denied, ApprovalScope.Once)
    ];
  }
}
