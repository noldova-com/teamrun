/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ApprovalAsk, type ITurnListener, QuestionAsk, TurnDetail, TurnOutcome, TurnResult, UsageLimit } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, type ApprovalQuestion, ApprovalScope, DetailKind, ObservedSettings, PlanStepStatus,
  HiddenRequest, type QuestionAnswer, ReplyAction, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { UnsupportedServerRequestException } from "../../exceptions/unsupported-server-request.exception.js";
import type { INotificationHandler } from "../../interfaces/i-notification-handler.js";
import type { IServerRequestHandler } from "../../interfaces/i-server-request-handler.js";
import { RequestSummary } from "../../models/request-summary.js";
import { Resources } from "../../resources.js";
import type { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { PlanDetails } from "../plan-details.js";
import { SummaryText } from "../summary-text.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { UsageValues } from "../usage-values.js";
import { CodexItemReader } from "./codex-item.reader.js";
import { CodexServedSpeed } from "./codex-served-speed.js";
import { CodexSteers } from "./codex-steers.js";

export class CodexTurn implements INotificationHandler, IServerRequestHandler {
  public readonly threadId: string;
  public readonly keyLabel: string | null;
  public readonly serverAddress: string | null;
  public readonly modelProvider: string | null;
  public readonly steers: CodexSteers = new CodexSteers();
  private readonly speed: string | null;
  private readonly isTextOnly: boolean;
  private readonly listener: ITurnListener;
  private readonly declined: Set<string> = new Set();
  private readonly toolCalls: Map<string, string> = new Map();
  private readonly toolNames: Map<string, string> = new Map();
  private readonly fileChanges: Map<string, readonly JsonObject[]> = new Map();
  private readonly itemReader: CodexItemReader;
  private readonly stream: DeltaStream;
  private readonly completion: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly start: PromiseWithResolvers<string> = Promise.withResolvers<string>();
  private currentObserved: ObservedSettings;
  private currentSettings: ObservedSettings;
  private currentTurnId: string | null = null;
  private rootTurnId: string | null = null;
  private currentOutcome: TurnOutcome | null = null;
  private currentError: string | null = null;
  private currentAction: ReplyAction | null = null;
  private streamFailure: string | null = null;
  private full: boolean = false;
  private limited: boolean = false;
  private providerRefused: boolean = false;
  private approvalCounter: number = 0;
  private stopping: boolean = false;
  private interrupting: boolean = false;
  private followUps: number = 0;
  private samples: number = 0;
  private lastTotal: string | null = null;
  private asks: number = 0;
  private asksChanged: (() => void) | null = null;
  private held: PromiseWithResolvers<boolean> | null = null;

  public constructor(threadId: string, listener: ITurnListener, observed: ObservedSettings, itemReader: CodexItemReader, stream: DeltaStream,
    keyLabel: string | null = null, serverAddress: string | null = null, modelProvider: string | null = null, speed: string | null = null,
    isTextOnly: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(threadId, Resources.threadIdParameterName);

    this.threadId = threadId;
    this.listener = listener;
    this.currentObserved = observed;
    this.currentSettings = observed;
    this.itemReader = itemReader;
    this.stream = stream;
    this.keyLabel = keyLabel;
    this.serverAddress = serverAddress;
    this.modelProvider = modelProvider;
    this.speed = speed;
    this.isTextOnly = isTextOnly;
  }

  public get turnId(): string | null {
    return this.currentTurnId;
  }

  public get observed(): ObservedSettings {
    return this.currentObserved;
  }

  public get settings(): ObservedSettings {
    return this.currentSettings;
  }

  public get outcome(): TurnOutcome | null {
    return this.currentOutcome;
  }

  public get error(): string | null {
    return this.currentError;
  }

  public get isComplete(): boolean {
    return !Object.isNull(this.currentOutcome);
  }

  public get followUpItems(): number {
    return this.followUps;
  }

  public get answeredSamples(): number {
    return this.samples;
  }

  public get isAsking(): boolean {
    return this.asks > 0;
  }

  public get stopsCodex(): boolean {
    return this.stopping;
  }

  public get isModelProviderRefused(): boolean {
    return this.providerRefused;
  }

  public begin(turnId: string): void {
    ArgumentException.throwIfNullOrWhitespace(turnId, Resources.turnIdParameterName);

    this.currentTurnId = turnId;
    this.start.resolve(turnId);
  }

  public beginWithin(rootTurnId: string): void {
    ArgumentException.throwIfNullOrWhitespace(rootTurnId, Resources.turnIdParameterName);

    this.rootTurnId = rootTurnId;
  }

  public requestInterrupt(): Promise<string> | null {
    if (this.interrupting)
      return null;
    this.interrupting = true;
    return this.waitForId();
  }

  public waitForId(): Promise<string> {
    return Object.isNull(this.currentTurnId) ? this.start.promise : Promise.resolve(this.currentTurnId);
  }

  public watchAsks(changed: () => void): void {
    this.asksChanged = changed;
  }

  public hold(): Promise<boolean> {
    this.held = Promise.withResolvers<boolean>();
    return this.held.promise;
  }

  public letGo(isInterrupted: boolean = false): void {
    this.held?.resolve(isInterrupted);
    this.held = null;
  }

  public waitForCompletion(): Promise<void> {
    return this.completion.promise;
  }

  public fail(error: string): void {
    this.settle(TurnOutcome.Failed, error);
  }

  public offerSignIn(): void {
    this.currentError = Resources.codexSignInRefused;
    this.currentAction = ReplyAction.SignIn;
  }

  public interrupt(): void {
    this.settle(TurnOutcome.Interrupted, null);
  }

  public toResult(aborted: boolean, isSent: boolean = true): TurnResult {
    if (Object.isNull(this.currentOutcome))
      throw new InvalidOperationException(Resources.turnNotSettled);

    const outcome = aborted && this.currentOutcome !== TurnOutcome.Completed ? TurnOutcome.Interrupted : this.currentOutcome;
    const failed = outcome === TurnOutcome.Failed;
    return new TurnResult(outcome, this.threadId, this.currentObserved, failed ? this.currentError : null, this.currentTurnId, failed ? this.currentAction : null,
      failed && this.limited ? new UsageLimit(null) : null, null, isSent);
  }

  public async handleNotificationAsync(method: string, params: JsonReader): Promise<void> {
    if (!this.belongsToThread(params))
      return;

    switch (method) {
      case Resources.itemStartedNotification:
        await this.handleItemAsync(params, t => this.handleStartedAsync(t));
        break;
      case Resources.itemCompletedNotification:
        await this.handleItemAsync(params, async t => {
          await this.flushAsync();
          await this.handleCompletedItemAsync(t);
        });
        break;
      case Resources.agentMessageDeltaNotification:
        this.stream.append(params.readNonBlankString(Resources.itemIdField), DetailKind.Text, params.readString(Resources.deltaField));
        break;
      case Resources.modelReroutedNotification:
        await this.handleRerouteAsync(params);
        break;
      case Resources.threadSettingsUpdatedNotification:
        await this.handleSettingsAsync(params.readObject(Resources.codexThreadSettingsField));
        break;
      case Resources.errorNotification:
        await this.handleErrorAsync(params);
        break;
      case Resources.turnPlanUpdatedNotification:
        this.endCheck(Resources.codexUsedTool);
        await this.flushAsync();
        await this.handlePlanAsync(params);
        break;
      case Resources.tokenUsageUpdatedNotification:
        this.noteSample(params);
        break;
      case Resources.turnStartedNotification:
        this.handleTurnStarted(params.readObject(Resources.turnField));
        break;
      case Resources.turnCompletedNotification:
        await this.flushAsync();
        this.handleCompleted(params.readObject(Resources.turnField));
        break;
      default:
        break;
    }
  }

  public async handleServerRequest(method: string, params: JsonReader, signal: AbortSignal): Promise<JsonValue> {
    if (this.isTextOnly) {
      this.endCheck(Resources.codexUsedTool);
      throw new UnsupportedServerRequestException(method);
    }
    this.countAsks(1);
    try {
      return await this.ask(method, params, signal, null);
    }
    finally {
      this.countAsks(-1);
    }
  }

  public async ask(method: string, params: JsonReader, signal: AbortSignal, subAgent: string | null): Promise<JsonValue> {
    switch (method) {
      case Resources.commandApprovalRequest:
        return { decision: await this.decide(params, this.createCommandAsk(params, subAgent), signal) };
      case Resources.fileChangeApprovalRequest:
        return { decision: await this.decide(params, this.createFileChangeAsk(params, subAgent), signal) };
      case Resources.userInputRequest:
        return this.askUser(params, signal, subAgent);
      case Resources.mcpElicitationRequest:
        return this.elicit(params, signal, subAgent);
      default:
        throw new UnsupportedServerRequestException(method);
    }
  }

  public keepFileChange(item: JsonReader): void {
    if (item.readNonBlankString(Resources.typeField) === Resources.fileChangeItemType && item.hasField(Resources.changesField))
      this.fileChanges.set(item.readNonBlankString(Resources.idField), CodexItemReader.changesOf(item));
  }

  public dropFileChange(item: JsonReader): void {
    this.fileChanges.delete(item.readNonBlankString(Resources.idField));
  }

  public hasDeclined(itemId: string): boolean {
    return this.declined.has(itemId);
  }

  public async flushAsync(): Promise<void> {
    try {
      await this.stream.flushAsync();
    }
    catch (error) {
      this.streamFailure ??= FailureDescriber.describe(error);
    }
  }

  private async handleItemAsync(params: JsonReader, handle: (item: JsonReader) => Promise<void>): Promise<void> {
    try {
      const item = params.readObject(Resources.itemField);
      if (!Resources.codexTextItemTypes.includes(item.readNonBlankString(Resources.typeField)))
        this.endCheck(Resources.codexUsedTool);
      await handle(item);
    }
    catch (error) {
      this.endCheck(Resources.codexItemUnreadable);
      throw error;
    }
  }

  private endCheck(error: string): void {
    if (!this.isTextOnly)
      return;
    this.stopping = true;
    this.settle(TurnOutcome.Failed, error);
  }

  private countAsks(change: number): void {
    this.asks += change;
    this.asksChanged?.();
  }

  private noteSample(params: JsonReader): void {
    const total = JSON.stringify(UsageValues.fieldOf(params.toJson(), Resources.tokenUsageField, Resources.totalField) ?? null);
    if (total === this.lastTotal)
      return;
    this.lastTotal = total;
    this.samples += 1;
  }

  private belongsToThread(params: JsonReader): boolean {
    return params.hasField(Resources.threadIdField) && params.readValue(Resources.threadIdField) === this.threadId;
  }

  private async handlePlanAsync(params: JsonReader): Promise<void> {
    const json = params.toJson();
    const steps = params.readObjectArray(Resources.planField).map(t => t.toJson())
      .map(t => PlanDetails.step(t[Resources.stepField], PlanDetails.statusOf(Resources.codexPlanStatuses, t[Resources.statusField], PlanStepStatus.Pending), undefined));
    await this.listener.onDetailAsync(PlanDetails.detail(steps, json[Resources.explanationField], Resources.planDetailId));
  }

  private async handleStartedAsync(item: JsonReader): Promise<void> {
    const type = item.readNonBlankString(Resources.typeField);
    if (type === Resources.mcpToolCallItemType) {
      this.toolCalls.set(item.readNonBlankString(Resources.idField), item.readString(Resources.serverField));
      this.toolNames.set(item.readNonBlankString(Resources.idField), item.readString(Resources.toolField));
    }
    this.keepFileChange(item);
    if (type === Resources.reasoningItemType)
      this.listener.onThinking();
    else if (type === Resources.contextCompactionItemType)
      this.listener.onCompacting(true);
    else
      await this.reportAsync(this.itemReader.readStarted(item));
  }

  private async handleCompletedItemAsync(item: JsonReader): Promise<void> {
    this.toolCalls.delete(item.readNonBlankString(Resources.idField));
    this.toolNames.delete(item.readNonBlankString(Resources.idField));
    this.dropFileChange(item);
    await this.reportAsync(this.itemReader.readCompleted(item, this.declined.has(item.readNonBlankString(Resources.idField))));
    const posted = await this.readPostedQuestionsAsync(item);
    if (posted.length > 0)
      await this.listener.onQuestionsPostedAsync(new QuestionAsk(item.readNonBlankString(Resources.idField), Resources.codexAsyncInputTool, posted));
    const json = item.toJson();
    const clientId = json[Resources.clientIdField];
    if (Object.isString(clientId))
      this.steers.noteRead(clientId);
    if (Resources.codexFollowUpItemTypes.includes(item.readNonBlankString(Resources.typeField)))
      this.followUps += 1;
    const output = json[Resources.aggregatedOutputField];
    if (item.readNonBlankString(Resources.typeField) !== Resources.commandExecutionItemType || json[Resources.statusField] !== Resources.failedItemStatus
      || json[Resources.exitCodeField] !== Resources.codexSandboxExitCode || !Object.isString(output)
      || !output.startsWith(Resources.codexUnifiedExecFailure) || !output.includes(Resources.codexSandboxSetupFailure))
      return;
    this.stopping = true;
    this.settle(TurnOutcome.Failed, CodexTurn.hasSandboxFix(this.currentObserved.harnessVersion)
      ? Resources.codexSandboxSetupFailedOnFixedVersion : Resources.codexSandboxSetupFailed);
  }

  private static hasSandboxFix(version: string | null): boolean {
    const match = Resources.codexMinorVersionPattern.exec(version ?? String.empty);
    return !Object.isNull(match) && (Number(match[1]) > 0 || Number(match[2]) >= Resources.codexSandboxFixedMinor);
  }

  private async reportAsync(detail: TurnDetail | null): Promise<void> {
    if (!Object.isNull(detail))
      await this.listener.onDetailAsync(detail);
  }

  private async handleRerouteAsync(params: JsonReader): Promise<void> {
    const fromModel = params.readString(Resources.fromModelField);
    const toModel = params.readString(Resources.toModelField);
    const reason = params.readString(Resources.reasonField);
    const observed = this.currentObserved;
    this.currentObserved = new ObservedSettings(observed.kind, toModel, observed.effort, observed.harnessVersion, observed.unavailableModel,
      observed.speed, observed.speedUnavailable);
    await this.listener.onObservedAsync(this.currentObserved);
    await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatModelRerouted(fromModel, toModel, reason), null, null));
  }

  private async handleSettingsAsync(settings: JsonReader): Promise<void> {
    if (Object.isNull(this.speed))
      return;
    const served = CodexServedSpeed.of(this.speed, settings.readNullableString(Resources.codexServiceTierField));
    this.currentSettings = served.applyTo(this.currentSettings);
    this.currentObserved = served.applyTo(this.currentObserved);
    await this.listener.onObservedAsync(this.currentObserved);
  }

  private async handleErrorAsync(params: JsonReader): Promise<void> {
    const error = params.readObject(Resources.errorField);
    if (CodexTurn.isUnauthorized(error)) {
      this.stopping = true;
      this.refuse(error);
      return;
    }
    this.full ||= CodexTurn.isContextFull(error);
    const message = Object.isNull(this.keyLabel) ? error.readString(Resources.messageField) : CodexTurn.keyedTextOf(error);
    const willRetry = params.readBoolean(Resources.willRetryField);
    this.limited ||= !willRetry && CodexTurn.isUsageLimit(error);
    const text = `${willRetry ? Resources.retryableErrorPrefix : Resources.errorPrefix}${message}`;
    await this.listener.onDetailAsync(new TurnDetail(willRetry ? DetailKind.Note : DetailKind.Error, text, null, null));
  }

  private handleTurnStarted(turn: JsonReader): void {
    const id = turn.readNonBlankString(Resources.idField);
    const root = turn.toJson()[Resources.rootTurnIdField];
    this.begin(id);
    this.rootTurnId = Object.isString(root) && root !== id ? root : null;
  }

  private handleCompleted(turn: JsonReader): void {
    const id = turn.readString(Resources.idField);
    if (!Object.isNull(this.currentTurnId) && id !== this.currentTurnId && id !== this.rootTurnId)
      return;
    if (id === this.rootTurnId)
      this.currentTurnId = id;

    const status = turn.readString(Resources.statusField);
    if (status === Resources.completedTurnStatus) {
      this.settle(Object.isNull(this.streamFailure) ? TurnOutcome.Completed : TurnOutcome.Failed, this.streamFailure);
      return;
    }
    if (status === Resources.interruptedTurnStatus) {
      if (Object.isNull(this.held))
        this.settle(TurnOutcome.Interrupted, null);
      else
        this.letGo(true);
      return;
    }

    const error = turn.hasField(Resources.errorField) ? turn.readNullableObject(Resources.errorField) : null;
    this.limited ||= !Object.isNull(error) && CodexTurn.isUsageLimit(error);
    if (this.full || (!Object.isNull(error) && CodexTurn.isContextFull(error)))
      this.settle(TurnOutcome.Failed, Resources.formatContextFull(Resources.codexDisplayName));
    else if (Object.isNull(error))
      this.settle(TurnOutcome.Failed, Resources.formatTurnStatus(status));
    else if (CodexTurn.isUnauthorized(error))
      this.refuse(error);
    else
      this.settle(TurnOutcome.Failed, Object.isNull(this.keyLabel) ? error.readString(Resources.messageField) : CodexTurn.keyedTextOf(error));
  }

  private refuse(error: JsonReader): void {
    if (this.isComplete)
      return;
    if (!Object.isNull(this.keyLabel))
      this.settle(TurnOutcome.Failed, Resources.formatCodexKeyRefused(this.keyLabel));
    else if (!Object.isNull(this.serverAddress))
      this.settle(TurnOutcome.Failed, Resources.formatCodexServerRefused(this.serverAddress));
    else if (!Object.isNull(this.modelProvider) && this.modelProvider !== Resources.codexOpenAiProviderId) {
      this.providerRefused = true;
      this.settle(TurnOutcome.Failed, Resources.formatCodexModelProviderRefused(this.modelProvider, error.readString(Resources.messageField)));
    }
    else
      this.settle(TurnOutcome.Failed, Resources.codexSignInRefused, ReplyAction.SignIn);
  }

  private static keyedTextOf(error: JsonReader): string {
    const info = error.hasField(Resources.codexErrorInfoField) ? error.readValue(Resources.codexErrorInfoField) : null;
    if (Object.isString(info))
      return Resources.formatCodexKeyedFailure(Resources.codexErrorInfoKinds.includes(info) ? info : null, null);
    if (!Object.isPlainObject(info))
      return Resources.formatCodexKeyedFailure(null, null);
    const entries = Object.entries(JsonReader.fromValue(info).toJson());
    const first = entries.at(0);
    if (Object.isUndefined(first))
      return Resources.formatCodexKeyedFailure(null, null);
    const [kind, detail] = first;
    if (!Resources.codexErrorInfoKinds.includes(kind))
      return Resources.formatCodexKeyedFailure(null, null);
    const status = Object.isPlainObject(detail) ? JsonReader.fromValue(detail).toJson()[Resources.httpStatusCodeField] : null;
    return Resources.formatCodexKeyedFailure(kind, Object.isNumber(status) ? status : null);
  }

  private static isUsageLimit(error: JsonReader): boolean {
    return error.hasField(Resources.codexErrorInfoField) && error.readValue(Resources.codexErrorInfoField) === Resources.codexUsageLimitExceeded;
  }

  private static isUnauthorized(error: JsonReader): boolean {
    const info = error.hasField(Resources.codexErrorInfoField) ? error.readValue(Resources.codexErrorInfoField) : null;
    if (info === Resources.codexUnauthorized)
      return true;
    if (!Object.isPlainObject(info))
      return false;
    for (const failure of Object.values(JsonReader.fromValue(info).toJson()))
      if (Object.isPlainObject(failure) && JsonReader.fromValue(failure).toJson()[Resources.httpStatusCodeField] === Resources.unauthorizedStatus)
        return true;
    return false;
  }

  private static isContextFull(error: JsonReader): boolean {
    return error.hasField(Resources.codexErrorInfoField) && error.readValue(Resources.codexErrorInfoField) === Resources.codexContextWindowExceeded;
  }

  private settle(outcome: TurnOutcome, error: string | null, action: ReplyAction | null = null): void {
    if (this.isComplete)
      return;

    this.currentOutcome = outcome;
    this.currentAction = action;
    this.currentError = error;
    this.completion.resolve();
    this.letGo();
  }

  private async askUser(params: JsonReader, signal: AbortSignal, subAgent: string | null): Promise<JsonValue> {
    const questions = await this.readQuestionsAsync(params);
    const answers = questions.length === 0 ? null
      : await this.listener.onQuestionsAsked(new QuestionAsk(this.nextRequestId(params.readString(Resources.itemIdField)), Resources.userInputRequest, questions,
        subAgent), signal).catch((error: unknown) => {
          if (Object.isNull(subAgent))
            return null;
          throw error;
        });

    return { [Resources.answersField]: Object.fromEntries((answers ?? []).map(t => [t.questionId, { [Resources.answersField]: CodexTurn.answerList(t, questions) }])) };
  }

  private static answerList(answer: QuestionAnswer, questions: readonly ApprovalQuestion[]): readonly string[] {
    if (Object.isNull(answer.text))
      return answer.choices;
    const isOther = answer.choices.length === 0 && questions.some(t => t.id === answer.questionId && t.options.length > 0);
    return [...answer.choices, ...(isOther ? [Resources.codexOtherLabel] : []), `${Resources.codexNotePrefix}${answer.text}`];
  }

  private async elicit(params: JsonReader, signal: AbortSignal, subAgent: string | null): Promise<JsonValue> {
    const server = params.readNonBlankString(Resources.serverNameField);
    const request = params.toJson();
    const meta = UsageValues.objectOf(request[Resources.acpMetaField]);
    const approval = meta?.[Resources.codexApprovalKindField] === Resources.codexToolCallApprovalKind ? meta : null;
    const fields = UsageValues.objectOf(request[Resources.acpRequestedSchemaField])?.[Resources.acpPropertiesField];
    if (Object.isNull(approval) || request[Resources.acpModeField] !== Resources.acpFormMode || JSON.stringify(fields) !== JSON.stringify({})) {
      await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatCodexElicitationUnshown(server), null, null));
      return { [Resources.acpActionField]: Resources.acpCancelAction };
    }
    const persist = approval[Resources.codexPersistField];
    const forSession = persist === Resources.codexPersistSession || (Array.isArray(persist) && persist.includes(Resources.codexPersistSession));
    const call = Object.isNull(subAgent) ? this.runningCall(server) : null;
    const message = params.readString(Resources.messageField);
    const toolParams = UsageValues.objectOf(approval[Resources.codexToolParamsField]);
    const tool = Object.isNull(call) ? undefined : this.toolNames.get(call);
    const isSecret = server === ProtocolResources.mcpServerName && (Object.isUndefined(tool) || SummaryText.isSecretTool(tool));
    const title = approval[Resources.codexToolTitleField] ?? null;
    const summary = Object.isNull(toolParams) ? new RequestSummary(message, false)
      : RequestSummary.ofInputs(message, JsonReader.fromValue(toolParams), isSecret);
    const namesTool = !Object.isUndefined(tool) && message.includes(server) && message.includes(JSON.stringify(tool))
      && (Object.isNull(title) || (Object.isString(title) && message.includes(title)));
    const decision = await this.listener.onApprovalRequested(new ApprovalAsk(
      this.nextRequestId(call ?? server),
      ApprovalKind.Tool,
      Resources.codexElicitationKind,
      summary.text,
      { server, message, tool: title, arguments: approval[Resources.codexToolParamsField] ?? null,
        ...CodexTurn.askerOf(subAgent) },
      CodexTurn.decisions().filter(t => forSession || t.scope === ApprovalScope.Once),
      summary.isWhole && namesTool && Object.isNull(subAgent),
      server === ProtocolResources.mcpServerName
        ? CodexTurn.hiddenOf(CodexTurn.typedToolOf(tool, message), approval[Resources.codexToolParamsField] ?? null, subAgent) : null), signal);
    if (decision !== Resources.declineDecision)
      return { [Resources.acpActionField]: Resources.acpAcceptAction, [Resources.contentField]: {},
        [Resources.acpMetaField]: decision === Resources.acceptForSessionDecision ? { [Resources.codexPersistField]: Resources.codexPersistSession } : null };
    const asker = Object.isNull(subAgent) ? call ?? this.runningCall(server) : null;
    if (!Object.isNull(asker))
      this.declined.add(asker);
    return { [Resources.acpActionField]: Resources.acpDeclineAction };
  }

  private static typedToolOf(running: string | undefined, message: string): string | undefined {
    const named = TypedCallReader.quotedNameIn(message);
    if (!Object.isNull(named) || Object.isUndefined(running))
      return named ?? undefined;
    return message.includes(JSON.stringify(running)) || !Object.isNull(TypedCallReader.nameIn(running)) ? running : undefined;
  }

  private static hiddenOf(tool: string | undefined, input: JsonValue, subAgent: string | null): HiddenRequest | null {
    const typed = TypedCallReader.read(input, tool ?? TypedCallReader.nameFitting(input));
    const value = TypedCallReader.parsed(input);
    const mayType = Object.isUndefined(tool) && !Object.isNull(value)
      && (!TypedCallReader.isJsonObject(value) || Resources.typedCallFields.some(t => Object.hasOwn(value, t)));
    if (!typed.isTyped && !mayType)
      return null;
    const name = typed.name ?? Resources.unnamedTypedCall;
    return new HiddenRequest(name, { server: ProtocolResources.mcpServerName, message: name, tool: typed.name,
      arguments: typed.isTyped ? typed.endedInput : Resources.unreadTypedInput, ...CodexTurn.askerOf(subAgent) });
  }

  private runningCall(server: string): string | null {
    const calls = [...this.toolCalls].filter(([, t]) => t === server).map(([t]) => t);
    return calls.length === 1 ? calls[0]! : null;
  }

  private async decide(params: JsonReader, ask: ApprovalAsk, signal: AbortSignal): Promise<string> {
    const decision = await this.listener.onApprovalRequested(ask, signal);
    if (decision === Resources.declineDecision)
      this.declined.add(params.readString(Resources.itemIdField));
    return decision;
  }

  private static otherFieldsOf(params: JsonReader, named: readonly string[]): JsonObject {
    const others = Object.entries(params.toJson()).filter(([key, value]) => !Object.isNull(value) && !named.includes(key));
    return others.length === 0 ? {} : { [Resources.codexOtherFieldsField]: Object.fromEntries(others) };
  }

  private createCommandAsk(params: JsonReader, subAgent: string | null): ApprovalAsk {
    const command = params.hasField(Resources.commandField) ? params.readNullableString(Resources.commandField) : null;
    const cwd = params.hasField(Resources.cwdField) ? params.readValue(Resources.cwdField) : null;
    const reason = params.hasField(Resources.reasonField) ? params.readNullableString(Resources.reasonField) : null;
    const isAlone = Object.entries(params.toJson()).every(([key, value]) => Object.isNull(value) || key === Resources.cwdField
      || Resources.codexCommandRequestFields.includes(key));
    const summary = new RequestSummary(`${Resources.runCommandPrefix}${command ?? Resources.unknownCommand}`,
      !Object.isNull(command) && isAlone && Object.isNull(subAgent));

    return new ApprovalAsk(
      this.nextRequestId(params.readString(Resources.itemIdField)),
      ApprovalKind.Command,
      Resources.codexCommandKind,
      summary.text,
      { command, cwd, reason, ...CodexTurn.otherFieldsOf(params, [...Resources.codexCommandRequestFields, Resources.cwdField, Resources.reasonField]),
        ...CodexTurn.askerOf(subAgent) },
      CodexTurn.decisions(),
      summary.isWhole);
  }

  private createFileChangeAsk(params: JsonReader, subAgent: string | null): ApprovalAsk {
    const reason = params.hasField(Resources.reasonField) ? params.readNullableString(Resources.reasonField) : null;
    const grantRoot = params.hasField(Resources.grantRootField) ? params.readNullableString(Resources.grantRootField) : null;
    const summary = SummaryText.cut(Resources.formatFileChangeApproval(reason, grantRoot));
    const changes = this.fileChanges.get(params.readString(Resources.itemIdField));

    return new ApprovalAsk(
      this.nextRequestId(params.readString(Resources.itemIdField)),
      ApprovalKind.FileChange,
      Resources.codexFileChangeKind,
      summary,
      { reason, grantRoot, ...(Object.isUndefined(changes) ? {} : { [Resources.changesField]: changes }),
        ...CodexTurn.otherFieldsOf(params, [...Resources.codexRequestFields, Resources.reasonField, Resources.grantRootField]),
        ...CodexTurn.askerOf(subAgent) },
      CodexTurn.decisions());
  }

  private async readQuestionsAsync(params: JsonReader): Promise<readonly ApprovalQuestion[]> {
    const questions = params.toJson()[Resources.questionsField];
    if (!Array.isArray(questions))
      return [];

    const read: ApprovalQuestion[] = [];
    for (const question of questions)
      try {
        read.push(this.itemReader.readQuestion(JsonReader.fromValue(question)));
      }
      catch (error) {
        if (!(error instanceof JsonException || error instanceof ArgumentException))
          throw error;
        await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatCodexQuestionUnread(FailureDescriber.describe(error)), null, null));
      }
    return read;
  }

  private async readPostedQuestionsAsync(item: JsonReader): Promise<readonly ApprovalQuestion[]> {
    const json = item.toJson();
    const questions = json[Resources.questionsField];
    if (json[Resources.typeField] !== Resources.agentMessageItemType || json[Resources.deliveryField] !== Resources.codexAsyncDelivery || !Array.isArray(questions))
      return [];

    const read: ApprovalQuestion[] = [];
    for (const [index, question] of questions.entries())
      try {
        read.push(this.itemReader.readPostedQuestion(JsonReader.fromValue(question), index));
      }
      catch (error) {
        if (!(error instanceof JsonException || error instanceof ArgumentException))
          throw error;
        await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatCodexPostedQuestionUnread(FailureDescriber.describe(error)), null, null));
      }
    return read;
  }

  private static askerOf(subAgent: string | null): JsonObject {
    return Object.isNull(subAgent) ? {} : { [Resources.subAgentField]: subAgent };
  }

  private nextRequestId(key: string): string {
    this.approvalCounter += 1;

    return [this.threadId, key, String(this.approvalCounter)].join(Resources.requestIdSeparator);
  }

  private static decisions(): readonly ApprovalOption[] {
    return [
      new ApprovalOption(Resources.acceptDecision, Resources.allowLabel, ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(Resources.acceptForSessionDecision, Resources.allowForSessionLabel, ApprovalOutcome.Approved, ApprovalScope.Session),
      new ApprovalOption(Resources.declineDecision, Resources.denyLabel, ApprovalOutcome.Denied, ApprovalScope.Once)
    ];
  }
}
