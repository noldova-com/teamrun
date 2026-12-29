/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ApprovalAsk, type ITimer, type ITurnListener, NodeTimer, QuestionAsk, Resources as CoreResources, TurnDetail,
  TurnOutcome, type TurnSteer } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, ContextUsage, DetailKind, JsonDepth, type QuestionAnswer, QuestionOption,
  HiddenRequest, ReplyUsage, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ShellDialect } from "../../enums/shell-dialect.js";
import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { ReadStep } from "../../models/read-step.js";
import { RequestSummary } from "../../models/request-summary.js";
import { TerminalToolResult } from "../../models/terminal-tool-result.js";
import type { TypedCall } from "../../models/typed-call.js";
import { Resources } from "../../resources.js";
import type { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { ScratchFolder } from "../scratch-folder.js";
import { SendResultText } from "../send-result-text.js";
import { TerminalToolReader } from "../terminal-tool.reader.js";
import { ToolTitleReader } from "../tool-title.reader.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { UsageValues } from "../usage-values.js";
import { WriteTargetReader } from "../write-target.reader.js";

export class PiTurn {
  private readonly listener: ITurnListener;
  private readonly stream: DeltaStream;
  private readonly reply: (message: JsonObject) => void;
  private readonly approvedTools: readonly string[];
  private readonly scratch: string | null;
  private readonly timer: ITimer;
  private readonly requiresCompleteAnswer: boolean;
  private readonly settled: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly approvals: Map<string, AbortController> = new Map();
  private readonly toolCalls: Map<string, TypedCall> = new Map();
  private readonly steers: Map<TurnSteer, PromiseWithResolvers<void>> = new Map();
  private isPromptRead: boolean = false;
  private messages: number = 0;
  private inputTokens: number = 0;
  private outputTokens: number = 0;
  private cacheReadTokens: number = 0;
  private cacheWriteTokens: number = 0;
  private cost: number = 0;
  private billed: boolean = false;
  private currentOutcome: TurnOutcome | null = null;
  private currentError: string | null = null;
  private work: Promise<void> = Promise.resolve();
  private failures: unknown[] = [];

  public constructor(listener: ITurnListener, stream: DeltaStream, reply: (message: JsonObject) => void, approvedTools: readonly string[] = [],
    scratch: string | null = null, timer: ITimer = new NodeTimer(), requiresCompleteAnswer: boolean = false) {
    this.listener = listener;
    this.stream = stream;
    this.reply = reply;
    this.approvedTools = approvedTools;
    this.scratch = scratch;
    this.timer = timer;
    this.requiresCompleteAnswer = requiresCompleteAnswer;
  }

  public get outcome(): TurnOutcome | null {
    return this.currentOutcome;
  }

  public get settledOutcome(): TurnOutcome {
    if (Object.isNull(this.currentOutcome))
      throw new InvalidOperationException(Resources.turnNotSettled);
    return this.currentOutcome;
  }

  public get error(): string | null {
    return this.currentError;
  }

  public get hasUsage(): boolean {
    return this.billed;
  }

  public waitForSettled(): Promise<void> {
    return this.settled.promise;
  }

  public settle(outcome: TurnOutcome, error: string | null = null): void {
    this.enqueue(() => this.settleAsync(outcome, error));
  }

  public async drainAsync(): Promise<void> {
    let work: Promise<void>;
    do {
      work = this.work;
      await work;
    } while (work !== this.work);
    const failures = this.failures;
    this.failures = [];
    if (failures.length > 0)
      throw failures[0];
  }

  public finishAsync(): Promise<void> {
    this.enqueue(() => this.stream.flushAsync());
    return this.drainAsync();
  }

  public usage(context: ContextUsage | null): ReplyUsage {
    return new ReplyUsage(this.inputTokens, this.outputTokens, this.cost, context, this.cacheReadTokens, this.cacheWriteTokens, null);
  }

  public handle(event: JsonReader): Promise<void> {
    return this.queue(() => this.handleAsync(event));
  }

  public queueSteer(steer: TurnSteer): void {
    const read = Promise.withResolvers<void>();
    this.steers.set(steer, read);
    this.listener.onSteerQueued?.(steer, read.promise);
  }

  public dropSteer(steer: TurnSteer): void {
    this.steers.delete(steer);
  }

  private queue(work: () => Promise<void>): Promise<void> {
    const done = this.work.then(work);
    this.work = done.catch(() => undefined);
    return done;
  }

  private enqueue(work: () => Promise<void>): void {
    this.work = this.work.then(work).catch((error: unknown) => {
      this.failures.push(error);
    });
  }

  private async settleAsync(outcome: TurnOutcome, error: string | null): Promise<void> {
    if (!Object.isNull(this.currentOutcome))
      return;
    try {
      await this.stream.flushAsync();
    }
    finally {
      for (const controller of this.approvals.values())
        controller.abort();
      this.approvals.clear();
      this.currentOutcome = outcome;
      this.currentError = outcome === TurnOutcome.Failed ? error ?? Resources.piNoResult : null;
      this.settled.resolve();
    }
  }

  private async handleAsync(event: JsonReader): Promise<void> {
    try {
      await this.dispatchAsync(event);
    }
    catch (error) {
      await this.noteAsync(Resources.formatPiEventFailed(String(PiTurn.field(event, Resources.typeField)), FailureDescriber.describe(error)));
    }
  }

  private async dispatchAsync(event: JsonReader): Promise<void> {
    switch (PiTurn.field(event, Resources.typeField)) {
      case Resources.piMessageStartEvent:
        this.messages += 1;
        this.handleMessageStart(event.readObject(Resources.messageField));
        break;
      case Resources.piMessageUpdateEvent:
        this.handleUpdate(event.readObject(Resources.piAssistantMessageEventField));
        break;
      case Resources.piMessageEndEvent:
        await this.handleMessageEndAsync(event.readObject(Resources.messageField));
        break;
      case Resources.piToolStartEvent:
        await this.listener.onDetailAsync(this.toolDetail(event, false, null));
        break;
      case Resources.piToolEndEvent:
        await this.listener.onDetailAsync(this.toolDetail(event, true, event.hasField(Resources.resultField) ? event.readValue(Resources.resultField) : null));
        break;
      case Resources.piCompactionStartEvent:
        this.listener.onCompacting(true);
        break;
      case Resources.piCompactionEndEvent:
        this.listener.onCompacting(false);
        await this.noteCompactionAsync(event);
        break;
      case Resources.piRetryStartEvent:
        await this.noteAsync(Resources.formatPiRetrying(PiTurn.text(event, Resources.piErrorMessageField)));
        break;
      case Resources.piExtensionErrorEvent:
        await this.noteAsync(Resources.formatPiExtensionFailed(PiTurn.text(event, Resources.errorField)));
        break;
      case Resources.piExtensionRequestType:
        await this.handleExtensionRequestAsync(event);
        break;
      case Resources.piSettledEvent:
        await this.settleAsync(event.hasField(Resources.piAbortedField) && event.readValue(Resources.piAbortedField) === true ? TurnOutcome.Interrupted
          : Object.isNull(this.currentError) ? TurnOutcome.Completed : TurnOutcome.Failed, this.currentError);
        break;
    }
  }

  private handleMessageStart(message: JsonReader): void {
    if (PiTurn.field(message, Resources.roleField) !== Resources.piUserRole)
      return;
    const [oldest] = this.steers;
    if (this.isPromptRead && !Object.isUndefined(oldest)) {
      const [steer, read] = oldest;
      this.steers.delete(steer);
      read.resolve();
    }
    this.isPromptRead = true;
  }

  private handleUpdate(update: JsonReader): void {
    const kind = PiTurn.field(update, Resources.typeField);
    const index = PiTurn.field(update, Resources.piContentIndexField);
    const id = [Resources.piItemPrefix, String(this.messages), String(index)].join(Resources.requestIdSeparator);
    if (kind === Resources.piTextDelta)
      this.stream.append(id, DetailKind.Text, update.readString(Resources.deltaField));
    else if (kind === Resources.piThinkingDelta) {
      this.listener.onThinking();
      this.stream.append(id, DetailKind.Reasoning, update.readString(Resources.deltaField));
    }
  }

  private async handleMessageEndAsync(message: JsonReader): Promise<void> {
    await this.stream.flushAsync();
    if (PiTurn.field(message, Resources.roleField) !== Resources.piAssistantRole)
      return;
    const reason = PiTurn.field(message, Resources.piStopReasonField);
    this.currentError = reason === Resources.piErrorStopReason ? PiTurn.text(message, Resources.piErrorMessageField)
      : this.requiresCompleteAnswer && reason === Resources.piLengthStopReason ? Resources.piIncompleteAnswer : null;
    const usage = message.hasField(Resources.usageField) ? message.readNullableObject(Resources.usageField) : null;
    if (Object.isNull(usage))
      return;
    this.billed = true;
    this.inputTokens += PiTurn.count(usage, Resources.inputField);
    this.outputTokens += PiTurn.count(usage, Resources.outputField);
    this.cacheReadTokens += PiTurn.count(usage, Resources.piCacheReadField);
    this.cacheWriteTokens += PiTurn.count(usage, Resources.piCacheWriteField);
    const cost = usage.hasField(Resources.costField) ? usage.readNullableObject(Resources.costField) : null;
    this.cost += Object.isNull(cost) ? 0 : PiTurn.count(cost, Resources.totalField);
  }

  private async noteCompactionAsync(event: JsonReader): Promise<void> {
    if (PiTurn.field(event, Resources.piAbortedField) === true)
      return;
    if (!Object.isNull(PiTurn.field(event, Resources.resultField)))
      await this.noteAsync(Resources.piCompacted);
    else if (PiTurn.field(event, Resources.piCompactionReasonField) !== Resources.piManualCompaction)
      await this.noteAsync(Resources.formatPiCompactionFailed(PiTurn.text(event, Resources.piErrorMessageField)));
  }

  private async handleExtensionRequestAsync(event: JsonReader): Promise<void> {
    const id = event.readNonBlankString(Resources.idField);
    const method = PiTurn.field(event, Resources.methodField);
    if (method === Resources.piNotifyMethod) {
      await this.noteAsync(PiTurn.text(event, Resources.messageField));
      return;
    }
    if (!Resources.piDialogMethods.includes(String(method)))
      return;
    if (!Object.isNull(this.currentOutcome)) {
      this.reply({ type: Resources.piExtensionResponseType, id, ...method === Resources.piConfirmMethod ? { confirmed: false } : { cancelled: true } });
      return;
    }
    if (method !== Resources.piConfirmMethod || PiTurn.field(event, Resources.titleField) !== Resources.piApprovalTitle) {
      this.handleDialog(id, String(method), event);
      return;
    }
    let call: JsonReader;
    try {
      call = JsonDepth.parse(event.readString(Resources.messageField), Resources.messageField);
    }
    catch (error) {
      this.reply({ type: Resources.piExtensionResponseType, id, confirmed: false });
      await this.noteAsync(Resources.formatPiApprovalFailed(FailureDescriber.describe(error)));
      return;
    }
    const tool = PiTurn.text(call, Resources.piToolNameField);
    const input = PiTurn.field(call, Resources.inputField);
    if (this.approvedTools.some(t => Resources.formatPiMcpToolName(ProtocolResources.mcpServerName, t) === tool)
      || (PiTurn.classify(tool) === ApprovalKind.FileChange && this.writesScratch(id, UsageValues.fieldOf(input, Resources.pathField)))) {
      this.reply({ type: Resources.piExtensionResponseType, id, confirmed: true });
      return;
    }
    void this.ask(id, call).catch((error: unknown) => {
      this.approvals.delete(id);
      this.reply({ type: Resources.piExtensionResponseType, id, confirmed: false });
      return this.queueNoteAsync(Resources.formatPiApprovalFailed(FailureDescriber.describe(error)));
    }).catch(() => undefined);
  }

  private writesScratch(id: string, path: unknown): boolean {
    try {
      return ScratchFolder.holds(this.scratch, path);
    }
    catch (error) {
      this.reply({ type: Resources.piExtensionResponseType, id, confirmed: false });
      throw error;
    }
  }

  private async ask(id: string, call: JsonReader): Promise<void> {
    const tool = PiTurn.text(call, Resources.piToolNameField);
    const input = call.hasField(Resources.inputField) ? call.readValue(Resources.inputField) : null;
    const controller = new AbortController();
    this.approvals.set(id, controller);
    const summary = PiTurn.summarize(tool, input);
    const typed = TypedCallReader.read(input, tool);
    const ask = new ApprovalAsk(id, PiTurn.classify(tool), tool, summary.text, { tool, input }, [
      new ApprovalOption(Resources.piAllowDecision, Resources.allowLabel, ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(Resources.piDenyDecision, Resources.denyLabel, ApprovalOutcome.Denied, ApprovalScope.Once)], summary.isWhole,
    typed.isTyped ? new HiddenRequest(tool, { tool, input: typed.endedInput }) : null);
    let decision: string;
    try {
      decision = await this.listener.onApprovalRequested(ask, controller.signal);
    }
    catch (error) {
      await this.queueNoteAsync(Resources.formatPiApprovalFailed(FailureDescriber.describe(error)));
      decision = Resources.piDenyDecision;
    }
    if (controller.signal.aborted)
      return;
    this.approvals.delete(id);
    this.reply({ type: Resources.piExtensionResponseType, id, confirmed: decision === Resources.piAllowDecision });
  }

  private handleDialog(id: string, method: string, event: JsonReader): void {
    const question = PiTurn.question(id, method, event);
    if (Object.isNull(question)) {
      this.reply({ type: Resources.piExtensionResponseType, id, cancelled: true });
      return;
    }
    void this.askQuestion(id, method, question, PiTurn.count(event, Resources.piTimeoutField)).catch((error: unknown) => {
      this.approvals.delete(id);
      this.reply({ type: Resources.piExtensionResponseType, id, cancelled: true });
      return this.queueNoteAsync(Resources.formatPiQuestionFailed(FailureDescriber.describe(error)));
    }).catch(() => undefined);
  }

  private async askQuestion(id: string, method: string, question: ApprovalQuestion, timeout: number): Promise<void> {
    const controller = new AbortController();
    this.approvals.set(id, controller);
    const asked = new AbortController();
    if (timeout > 0)
      void this.timer.delayAsync(Math.max(timeout - Resources.piDialogTimeoutMargin, 0), asked.signal).then(() => controller.abort(), () => undefined);
    let answers: readonly QuestionAnswer[] | null;
    try {
      answers = await this.listener.onQuestionsAsked(new QuestionAsk(id, method, [question]), controller.signal);
    }
    catch (error) {
      if (!controller.signal.aborted)
        throw error;
      answers = null;
    }
    finally {
      asked.abort();
    }
    if (this.approvals.get(id) !== controller)
      return;
    this.approvals.delete(id);
    if (controller.signal.aborted) {
      await this.queueNoteAsync(Resources.formatPiDialogTimedOut(question.header, question.text));
      return;
    }
    this.reply({ type: Resources.piExtensionResponseType, id, ...PiTurn.answerOf(method, answers?.[0] ?? null) });
  }

  private toolDetail(event: JsonReader, isEnd: boolean, result: JsonValue): TurnDetail {
    const tool = PiTurn.text(event, Resources.piToolNameField);
    const toolCallId = event.readNonBlankString(Resources.piToolCallIdField);
    const call = event.hasField(Resources.piArgsField) ? TypedCallReader.read(event.readValue(Resources.piArgsField), tool)
      : this.toolCalls.get(toolCallId) ?? TypedCallReader.read(null, tool);
    const input = call.input;
    if (isEnd)
      this.toolCalls.delete(toolCallId);
    else
      this.toolCalls.set(toolCallId, call);
    const isError = event.hasField(Resources.piIsErrorField) && event.readValue(Resources.piIsErrorField) === true;
    const text = PiTurn.resultTextOf(result);
    const isDenied = [CoreResources.piToolRefused, CoreResources.piReadOnlyDenied].includes(text);
    const refused = isError && text === CoreResources.piToolRefused ? { [Resources.deniedField]: true } : {};
    const served = PiTurn.servedToolOf(tool);
    const fields = {
      ...(Object.isNull(served) || TypedCallReader.isUnreadPage(call) ? {} : { [ProtocolResources.servedToolField]: served }),
      ...(Object.isNull(served) || Object.isNull(input) ? {} : { [ProtocolResources.servedInputField]: input }), ...refused
    };
    if (!Object.isNull(served) && TerminalToolReader.isStepTool(served))
      return TerminalToolReader.read(served, input, isEnd ? new TerminalToolResult(null, text, isError, isDenied) : null,
        { toolUseId: toolCallId, ...fields }, toolCallId);
    const kind = PiTurn.classify(tool);
    const detailKind = kind === ApprovalKind.Command ? DetailKind.Command : kind === ApprovalKind.FileChange ? DetailKind.FileChange : DetailKind.Note;
    const ended = Object.isNull(result) ? {}
      : { output: TypedCallReader.outputOf(call, SendResultText.cut(served, text, Resources.maximumToolOutputLength), isError, isDenied), isError };
    const command = detailKind === DetailKind.Command ? UsageValues.fieldOf(input, Resources.piCommandField) : null;
    const writes = Object.isString(command) ? WriteTargetReader.targetsOf(command, PiTurn.dialectOf(tool)) : null;
    return new TurnDetail(detailKind, PiTurn.summarize(tool, input).text, { tool, input, toolUseId: toolCallId, ...ended,
      ...(Object.isNull(writes) ? {} : writes.toJson()), ...PiTurn.shellOf(tool, input),
      ...(tool === Resources.piReadTool ? ReadStep.fieldsOf(input, Resources.piReadPathField, false) : {}),
      ...fields }, toolCallId, null, call.text);
  }

  private static servedToolOf(tool: string): string | null {
    const prefix = Resources.formatTeamRunToolName(String.empty);
    return tool.startsWith(prefix) && Resources.teamRunToolNamePattern.test(tool.slice(prefix.length)) ? tool.slice(prefix.length) : null;
  }

  private static dialectOf(tool: string): ShellDialect {
    return tool === Resources.piPowerShellTool ? ShellDialect.PowerShell : ShellDialect.Posix;
  }

  private noteAsync(text: string): Promise<void> {
    return this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, text, null, null));
  }

  private queueNoteAsync(text: string): Promise<void> {
    return this.queue(() => this.noteAsync(text));
  }

  private static question(id: string, method: string, event: JsonReader): ApprovalQuestion | null {
    const title = PiTurn.text(event, Resources.titleField).trim();
    const message = PiTurn.text(event, Resources.messageField).trim();
    const options = PiTurn.field(event, Resources.optionsField);
    try {
      if (method === Resources.piSelectMethod)
        return new ApprovalQuestion(id, String.empty, title, [...new Set((Array.isArray(options) ? options : []).filter(t => Object.isString(t)
          && !String.isNullOrWhitespace(t)))].map(t => new QuestionOption(String(t), String.empty)), false, false, false);
      if (method === Resources.piConfirmMethod)
        return new ApprovalQuestion(id, String.isNullOrWhitespace(message) ? String.empty : title, String.isNullOrWhitespace(message) ? title : message,
          [new QuestionOption(Resources.yesLabel, String.empty), new QuestionOption(Resources.noLabel, String.empty)], false, false, false);
      return new ApprovalQuestion(id, String.empty, title, [], false, true, false);
    }
    catch {
      return null;
    }
  }

  private static answerOf(method: string, answer: QuestionAnswer | null): JsonObject {
    if (Object.isNull(answer))
      return { cancelled: true };
    if (method === Resources.piConfirmMethod)
      return { confirmed: answer.choices[0] === Resources.yesLabel };
    const value = method === Resources.piSelectMethod ? answer.choices[0] ?? null : answer.text;
    return Object.isNull(value) ? { cancelled: true } : { value };
  }

  private static resultTextOf(result: JsonValue): string {
    const content = UsageValues.fieldOf(result, Resources.contentField);
    return Array.isArray(content) ? content.map(t => UsageValues.fieldOf(t, Resources.textField)).map(t => Object.isString(t) ? t : String.empty)
      .join(Resources.lineSeparator) : String.empty;
  }

  private static classify(tool: string): ApprovalKind {
    if (Resources.piCommandTools.includes(tool))
      return ApprovalKind.Command;
    return Resources.piFileTools.includes(tool) ? ApprovalKind.FileChange : ApprovalKind.Tool;
  }

  private static shellOf(tool: string, input: JsonValue): JsonObject {
    const command = UsageValues.fieldOf(input, Resources.piCommandField);
    if (!Resources.piCommandTools.includes(tool))
      return { title: ToolTitleReader.titleOf(tool, input) };
    if (!Object.isString(command) || String.isNullOrWhitespace(command))
      return {};
    return ToolTitleReader.shell(command, PiTurn.dialectOf(tool), input);
  }

  private static summarize(tool: string, input: JsonValue): RequestSummary {
    const target = [Resources.piCommandField, Resources.pathField].map(t => UsageValues.fieldOf(input, t)).find(t => Object.isString(t));
    return Object.isUndefined(target) ? new RequestSummary(tool, RequestSummary.holdsAll(input, null)) : RequestSummary.ofTarget(tool, String(target), input);
  }

  private static field(reader: JsonReader, name: string): JsonValue {
    return reader.hasField(name) ? reader.readValue(name) : null;
  }

  private static text(reader: JsonReader, name: string): string {
    const value = PiTurn.field(reader, name);
    return Object.isString(value) ? value : String.empty;
  }

  private static count(reader: JsonReader, name: string): number {
    const value = PiTurn.field(reader, name);
    return Object.isNumber(value) && Number.isFinite(value) ? value : 0;
  }
}
