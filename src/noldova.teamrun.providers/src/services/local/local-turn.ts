/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { ApprovalAsk, type ITurnListener, Resources as CoreResources, TurnDetail, type TurnRequest } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, DetailKind, HiddenRequest, type IMcpToolHost, InstructionKey,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ShellDialect } from "../../enums/shell-dialect.js";
import type { LocalChatAnswer } from "../../models/local-chat-answer.js";
import { LocalChatMessage } from "../../models/local-chat-message.js";
import type { LocalChatTool } from "../../models/local-chat-tool.js";
import type { LocalEndpoint } from "../../models/local-endpoint.js";
import { LocalContentPart } from "../../models/local-content-part.js";
import { LocalHostResult } from "../../models/local-host-result.js";
import { LocalHostTool } from "../../models/local-host-tool.js";
import { LocalInstructions } from "../../models/local-instructions.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";
import { LocalToolResult } from "../../models/local-tool-result.js";
import { RequestSummary } from "../../models/request-summary.js";
import { TerminalToolResult } from "../../models/terminal-tool-result.js";
import { Resources } from "../../resources.js";
import { AttachmentFile } from "../attachment-file.js";
import { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { TerminalToolReader } from "../terminal-tool.reader.js";
import { ToolTitleReader } from "../tool-title.reader.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { LocalCallIds } from "./local-call-ids.js";
import type { LocalChatCommands } from "./local-chat-commands.js";
import { LocalChatStream } from "./local-chat-stream.js";
import { LocalFiles } from "./local-files.js";
import type { LocalHistoryCut } from "./local-history-cut.js";
import type { LocalMcpTool } from "./local-mcp-tool.js";
import type { LocalModel } from "./local-model.js";
import { LocalPlan } from "./local-plan.js";
import { LocalQuestions } from "./local-questions.js";
import { LocalRepeats } from "./local-repeats.js";
import { LocalResources } from "./local-resources.js";
import { LocalRoom } from "./local-room.js";
import { LocalSavedValues } from "./local-saved-values.js";
import { LocalSession } from "./local-session.js";
import type { LocalSources } from "./local-sources.js";
import { LocalStepListener } from "./local-step-listener.js";
import { LocalSummaryListener } from "./local-summary-listener.js";
import { LocalToolText } from "./local-tool-text.js";
import { LocalTools } from "./local-tools.js";
import { LocalTurnUsage } from "./local-turn-usage.js";

export class LocalTurn {
  public readonly id: string = randomUUID();
  private readonly request: TurnRequest;
  private readonly listener: ITurnListener;
  private readonly signal: AbortSignal;
  private readonly model: LocalModel;
  private readonly endpoint: LocalEndpoint;
  private readonly sees: boolean;
  private readonly sources: LocalSources;
  private readonly file: string;
  private readonly thinking: JsonObject;
  private readonly host: IMcpToolHost | null;
  private readonly serveAsync: (signal: AbortSignal) => Promise<readonly LocalMcpTool[]>;
  private readonly commands: LocalChatCommands;
  private readonly stream: DeltaStream;
  private readonly usage: LocalTurnUsage;
  private readonly room: LocalRoom;
  private readonly repeats: LocalRepeats = new LocalRepeats();
  private readonly history: LocalChatMessage[] = [];
  private readonly plan: LocalPlan;
  private readonly questions: LocalQuestions;
  private readonly callIds: LocalCallIds = new LocalCallIds();
  private mode: string;
  private shared: readonly LocalMcpTool[];
  private serves: boolean;
  private serving: AbortController | null = null;
  private listed: readonly LocalHostTool[] = [];
  private modeNote: string | null = null;
  private own: readonly LocalChatTool[] = [];
  private tools: readonly LocalChatTool[] = [];
  private free: ReadonlySet<string> = new Set<string>();
  private asks: boolean = false;
  private confined: boolean = false;
  private toolsAsText: boolean = false;
  private withoutFiles: LocalChatMessage | null = null;
  private context: string | null = null;
  private saved: boolean = false;

  public constructor(request: TurnRequest, listener: ITurnListener, signal: AbortSignal, model: LocalModel, endpoint: LocalEndpoint, sees: boolean,
    window: number | null, thinking: JsonObject, sources: LocalSources, file: string, shared: readonly LocalMcpTool[],
    serveAsync: (signal: AbortSignal) => Promise<readonly LocalMcpTool[]>, commands: LocalChatCommands) {
    this.request = request;
    this.listener = listener;
    this.signal = signal;
    this.model = model;
    this.endpoint = endpoint;
    this.sees = sees;
    this.sources = sources;
    this.file = file;
    this.thinking = !request.isolated || Object.isNull(request.answerSchema) ? thinking : {
      ...thinking,
      [LocalResources.responseFormatField]: {
        [LocalResources.typeField]: LocalResources.jsonSchemaField,
        [LocalResources.jsonSchemaField]: { [LocalResources.nameField]: LocalResources.answerName, [LocalResources.answerSchemaField]: request.answerSchema }
      }
    };
    this.host = Object.isNull(request.tools) ? null : request.tools.host;
    this.shared = shared;
    this.serveAsync = serveAsync;
    this.commands = commands;
    this.stream = new DeltaStream(listener, LocalResources.streamInterval);
    this.usage = new LocalTurnUsage(window);
    this.room = new LocalRoom(window);
    this.plan = new LocalPlan(listener, signal);
    this.questions = new LocalQuestions(listener, signal);
    this.mode = request.requested.planFirst || request.requested.mode === LocalResources.planMode ? LocalResources.planMode : this.workingMode;
    this.serves = this.mode !== LocalResources.planMode;
  }

  public get isSaved(): boolean {
    return this.saved;
  }

  public async runAsync(earlier: readonly LocalChatMessage[] | null): Promise<void> {
    await this.startAsync(earlier);
    for (let step = 0; ; step++) {
      const answer = await this.answerInRoomAsync(step);
      if (Object.isNull(answer))
        return;
      const calls = this.callIds.take(answer.toolCalls);
      const isEndCut = answer.isCut && (this.request.requiresCompleteAnswer || calls.length === 0 && !this.request.isolated);
      this.history.push(LocalChatMessage.assistant(isEndCut && answer.content.trim().length === 0 ? LocalResources.answerTooLong : answer.content, calls));
      this.save();
      if (isEndCut)
        throw new Error(LocalResources.answerTooLong);
      if (calls.length === 0 || this.request.isolated)
        return;
      const results: LocalToolResult[] = [];
      for (const call of calls) {
        results.push(await this.callAsync(call));
        this.save(LocalTurn.imagesOf(results));
      }
      this.history.push(...LocalTurn.imagesOf(results));
      const times = this.repeats.add(calls, results);
      if (times >= LocalResources.maxRepeats) {
        await this.endAsync(LocalResources.formatRepeated(calls.map(t => t.name), times));
        return;
      }
    }
  }

  public planFirst(): void {
    if (this.mode === LocalResources.planMode) {
      this.plan.planAgain();
      return;
    }
    this.serving?.abort();
    this.serves = this.serves && this.shared.length > 0;
    this.mode = LocalResources.planMode;
    this.modeNote = LocalResources.planNote;
    this.offerTools();
    this.listener.onPlanReturned?.();
  }

  private async startAsync(earlier: readonly LocalChatMessage[] | null): Promise<void> {
    const request = this.request;
    if (!Object.isNull(earlier))
      this.history.push(...earlier);
    this.callIds.noteEarlier(this.history);
    await this.listToolsAsync();
    const instructions = Object.isNull(request.tools) && !Object.isNull(request.instructionsWithoutTools) ? request.instructionsWithoutTools
      : request.instructions;
    const split = Object.isNull(instructions) ? null : LocalInstructions.split(instructions, request.workingDirectory);
    if (!Object.isNull(split)) {
      this.context = split.chat;
      this.history.splice(0, this.history.length, ...LocalSession.withInstructions(this.history, split.fixed));
    }
    const asked = !Object.isNull(earlier) || Object.isNull(request.freshPrompt) ? request.prompt : request.freshPrompt;
    const ended = this.takeEnds(this.room.charactersFor(this.history, this.id));
    const prompt = [...Object.isNull(ended) ? [] : [ended], ...!Object.isNull(ended) && asked === LocalResources.commandsEnded ? [] : [asked],
      ...this.mode === LocalResources.planMode ? [LocalResources.planNote] : []].join("\n\n");
    const images = this.sees ? request.attachments.filter(t => t.isImage) : [];
    const files = request.attachments.filter(t => !t.isImage);
    const unseen = request.attachments.filter(t => t.isImage && !images.includes(t));
    if (unseen.length > 0)
      await this.noteAsync(LocalResources.formatImagesUnseen(unseen.map(t => t.name)));
    const texts = LocalFiles.textsOf(files, this.room.charactersFor(this.history, this.id));
    const pictures = images.map(t => LocalContentPart.ofImage(t.mediaType, AttachmentFile.read(t).toString("base64")));
    const paths = request.attachments.map(t => t.path);
    this.withoutFiles = texts.length === 0 ? null : LocalChatMessage.user(prompt, pictures, this.id, paths);
    this.history.push(LocalChatMessage.user([prompt, ...texts].join("\n\n"), pictures, this.id, paths));
    this.placeContext();
  }

  private placeContext(): void {
    if (!Object.isNull(this.context))
      this.history.splice(0, this.history.length, ...LocalSession.withContext(this.history, this.context, this.id));
  }

  private async listToolsAsync(): Promise<void> {
    if (this.request.isolated)
      return;
    this.listed = Object.isNull(this.host) ? [] : (await this.host.listToolsAsync(this.signal)).map(t => LocalHostTool.fromJson(t));
    this.offerTools();
  }

  private offerTools(): void {
    const planning = this.mode === LocalResources.planMode;
    const readOnly = planning || this.mode === LocalResources.readOnlyMode;
    this.asks = !readOnly && this.mode !== LocalResources.allowAllMode;
    this.confined = this.mode !== LocalResources.allowAllMode;
    this.own = LocalTools.definitions(readOnly, this.sources.platform);
    const approved = Object.isNull(this.request.tools) ? [] : this.request.tools.approvedTools;
    this.free = new Set([...approved, ...this.listed.filter(t => t.readOnly).map(t => t.name)]);
    this.tools = [...this.own, ...LocalPlan.definitions(planning), LocalQuestions.definition, ...this.listed.filter(t => !readOnly || t.readOnly).map(t => t.tool),
      ...readOnly ? [] : this.shared.map(t => t.tool)];
    this.room.offer(this.tools);
  }

  private async answerInRoomAsync(step: number): Promise<LocalChatAnswer | null> {
    if (this.request.isolated)
      return await this.answerAsync(step);
    const cut = this.room.cutOf(this.history, this.id);
    if (this.room.isFull(this.sent) && cut.dropped.length > 0 && !await this.makeRoomAsync(cut))
      return null;
    const first = await this.answerUnlessRefusedAsync(step) ?? await this.answerWithoutFilesAsync(step);
    if (!Object.isNull(first))
      return first;
    const smaller = this.room.cutOf(this.history, this.id);
    if (smaller.dropped.length > 0) {
      if (!await this.makeRoomAsync(smaller))
        return null;
      const second = await this.answerUnlessRefusedAsync(step);
      if (!Object.isNull(second))
        return second;
    }
    await this.endAsync(LocalResources.noRoom);
    return null;
  }

  private async answerUnlessRefusedAsync(step: number): Promise<LocalChatAnswer | null> {
    try {
      return await this.answerAsync(step);
    }
    catch (error) {
      if (!LocalRoom.isRefusal(error))
        throw error;
      await this.stream.flushAsync();
      this.room.refuse(this.sent);
      return null;
    }
  }

  private async answerWithoutFilesAsync(step: number): Promise<LocalChatAnswer | null> {
    const message = this.withoutFiles;
    if (Object.isNull(message))
      return null;
    this.withoutFiles = null;
    this.history.splice(this.history.findIndex(t => t.turnId === this.id), 1, message);
    this.placeContext();
    this.room.restart();
    await this.noteAsync(LocalResources.filesLeftOut);
    return await this.answerUnlessRefusedAsync(step);
  }

  private async makeRoomAsync(cut: LocalHistoryCut): Promise<boolean> {
    const edits = this.request.instructionEdits;
    let summary: LocalChatAnswer | null;
    try {
      summary = await this.summarizeAsync(cut, edits);
    }
    catch (error) {
      this.signal.throwIfAborted();
      await this.endAsync(LocalResources.formatSummaryFailed(FailureDescriber.describe(error)));
      return false;
    }
    if (Object.isNull(summary)) {
      await this.endAsync(LocalResources.noRoom);
      return false;
    }
    this.usage.addSummary(summary.promptTokens, summary.completionTokens);
    const text = summary.content.trim();
    if (text.length === 0) {
      await this.endAsync(LocalResources.noSummary);
      return false;
    }
    this.history.splice(0, this.history.length, ...cut.shortened(text, edits, CoreResources.formatInstruction(InstructionKey.LocalSummary, edits)));
    this.placeContext();
    this.room.restart();
    this.save();
    await this.noteAsync(LocalResources.roomMade);
    return true;
  }

  private async summarizeAsync(cut: LocalHistoryCut, edits: ReadonlyMap<string, string>): Promise<LocalChatAnswer | null> {
    for (const share of LocalResources.transcriptShares)
      try {
        const prompt = LocalChatMessage.user(CoreResources.formatOwnSummaryPrompt(cut.transcriptOf(share), edits));
        return await LocalChatStream.sendAsync(this.endpoint, this.model.remoteId, [prompt], [], new LocalSummaryListener(this.listener), this.signal,
          this.thinking, this.request.confirmSending);
      }
      catch (error) {
        if (!LocalRoom.isRefusal(error))
          throw error;
      }
    return null;
  }

  private async endAsync(text: string): Promise<void> {
    await this.noteAsync(text);
    this.history.push(LocalChatMessage.assistant(text, []));
    this.save();
  }

  private async noteAsync(text: string): Promise<void> {
    await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, text, null, null));
  }

  private async answerAsync(step: number): Promise<LocalChatAnswer> {
    let answer: LocalChatAnswer;
    try {
      answer = await this.sendAsync(step, this.toolsAsText, String.empty);
    }
    catch (error) {
      if (this.toolsAsText || this.tools.length === 0 || !LocalToolText.isParseFailure(error))
        throw error;
      await this.stream.flushAsync();
      await this.listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.toolTextNote, null, null));
      this.toolsAsText = true;
      answer = await this.sendAsync(step, true, LocalResources.againAttempt);
    }
    if (this.toolsAsText) {
      const parsed = LocalToolText.parse(answer.content, answer.isCut);
      answer = answer.withCalls(parsed.text, parsed.calls);
    }
    await this.stream.flushAsync();
    this.room.count(this.sent, answer.promptTokens);
    const used = this.usage.add(answer.promptTokens, answer.completionTokens);
    if (!Object.isNull(used))
      await this.listener.onUsageAsync(used);
    return answer;
  }

  private sendAsync(step: number, asText: boolean, attempt: string): Promise<LocalChatAnswer> {
    const shown = new LocalStepListener(this.listener, this.stream, `${this.id}-text-${String(step)}${attempt}`,
      `${this.id}-thought-${String(step)}${attempt}`, asText);
    const messages = asText ? LocalToolText.withPrompt(this.sent, this.tools) : this.sent;
    return LocalChatStream.sendAsync(this.endpoint, this.model.remoteId, messages, asText ? [] : this.tools, shown, this.signal, this.thinking,
      this.request.confirmSending);
  }

  private get sent(): readonly LocalChatMessage[] {
    return this.sees ? this.history : this.history.map(t => t.withoutImages());
  }

  private get workingMode(): string {
    const mode = this.request.requested.mode;
    return Object.isNull(mode) || mode === LocalResources.planMode ? LocalResources.askMode : mode;
  }

  private async planAsync(call: LocalToolCall): Promise<LocalToolResult> {
    if (call.name === LocalPlan.updatePlan)
      return await this.plan.updateAsync(call.input);
    const approved = await this.plan.reviewAsync(call, () => this.leavePlan());
    if (Object.isNull(approved))
      return LocalToolResult.failed(LocalResources.planMissing);
    if (!approved)
      return LocalToolResult.denied(LocalResources.planKept);
    await this.listener.onPlanLeftAsync(this.workingMode);
    if (!this.serves && this.mode !== LocalResources.planMode)
      await this.serveOnceAsync();
    await this.listToolsAsync();
    return LocalToolResult.ok(LocalResources.planApproved);
  }

  private async serveOnceAsync(): Promise<void> {
    const serving = new AbortController();
    this.serving = serving;
    try {
      this.shared = await this.serveAsync(AbortSignal.any([this.signal, serving.signal]));
      this.serves = !serving.signal.aborted;
    }
    catch (error) {
      this.signal.throwIfAborted();
      if (!serving.signal.aborted)
        throw error;
    }
    finally {
      this.serving = null;
    }
  }

  private leavePlan(): void {
    this.mode = this.workingMode;
    this.offerTools();
    this.listener.onPlanLeft?.();
  }

  private tell(call: LocalToolCall, result: LocalToolResult): void {
    const length = this.room.charactersFor(this.history, this.id);
    const notes = [this.takeEnds(length), this.modeNote].filter(t => !Object.isNull(t));
    this.modeNote = null;
    this.history.push(LocalChatMessage.tool(call.id, result.textWithin(this.room.limitOf(length), notes)));
  }

  private takeEnds(length: number): string | null {
    return this.commands.takeEnds(Math.floor(length / LocalResources.endShare));
  }

  private async callAsync(call: LocalToolCall): Promise<LocalToolResult> {
    if (call.isWhole && call.name === LocalQuestions.askPerson) {
      const answered = await this.questions.askAsync(call);
      this.tell(call, answered);
      return answered;
    }
    if (call.isWhole && LocalPlan.owns(call.name) && this.tools.some(t => t.name === call.name)) {
      const planned = await this.planAsync(call);
      this.tell(call, planned);
      return planned;
    }
    const input = call.input;
    const typed = TypedCallReader.read(input, call.name);
    const shown = typed.input ?? {};
    const reader = JsonReader.fromValue(shown);
    const itemId = `${this.id}-tool-${call.id}`;
    const own = this.own.some(t => t.name === call.name);
    const kind = own ? LocalTools.kindOf(call.name) : null;
    const detailKind = kind === ApprovalKind.Command ? DetailKind.Command : kind === ApprovalKind.FileChange ? DetailKind.FileChange : DetailKind.Note;
    const command = call.name === LocalTools.runCommand ? LocalTurn.textOf(reader, LocalTools.commandField) : null;
    const dialect = this.sources.platform === LocalResources.windowsPlatform ? ShellDialect.PowerShell : ShellDialect.Posix;
    const shell = Object.isNull(command) ? { title: ToolTitleReader.titleOf(call.name, shown) } : ToolTitleReader.shell(command, dialect, shown);
    const path = LocalTurn.textOf(reader, LocalTools.pathField);
    const target = Object.isNull(command) ? path : command;
    const summary = target.length === 0 && Object.isNull(command) ? call.name : `${call.name}: ${target.slice(0, LocalResources.summaryLength)}`;
    const shared = this.shared.find(t => t.name === call.name);
    const isServed = call.isWhole && !own && Object.isUndefined(shared) && this.tools.some(t => t.name === call.name);
    const isTerminal = isServed && TerminalToolReader.isStepTool(call.name);
    const served = !isServed || Object.isNull(typed.input) ? {}
      : { [ProtocolResources.servedToolField]: call.name, [ProtocolResources.servedInputField]: typed.input };
    await this.listener.onDetailAsync(isTerminal ? TerminalToolReader.read(call.name, shown, null, { toolUseId: call.id, ...served }, itemId)
      : new TurnDetail(detailKind, summary, { tool: call.name, input: shown, toolUseId: call.id, ...shell, ...served }, itemId, null, typed.text));
    const asked = new RequestSummary(summary, target.length <= LocalResources.summaryLength
      && RequestSummary.holdsAll(input, target.length === 0 && Object.isNull(command) ? null : target));
    const result = await this.resultAsync(call, input, own, shared, kind, asked);
    const isOwn = result.isDenied || result.output === LocalResources.formatNoTool(call.name);
    const output = isOwn ? result.output : TypedCallReader.outputOf(typed, result.output, result.isError, false);
    const denied = result.isDenied ? { [Resources.deniedField]: true } : {};
    const reported = isTerminal
      ? TerminalToolReader.read(call.name, shown, new TerminalToolResult(null, result.output, result.isError, result.isDenied),
        { toolUseId: call.id, ...served, ...denied }, itemId)
      : new TurnDetail(detailKind, summary, { tool: call.name, input: shown, toolUseId: call.id, ...shell, ...served, output,
        isError: result.isError, ...denied }, itemId, null, typed.text);
    try {
      await this.listener.onDetailAsync(reported);
    }
    finally {
      this.commands.noteReported(call.id);
    }
    this.tell(call, result);
    return result;
  }

  private async resultAsync(call: LocalToolCall, input: JsonObject, own: boolean, shared: LocalMcpTool | undefined,
    kind: ApprovalKind | null, summary: RequestSummary): Promise<LocalToolResult> {
    const offered = this.tools.some(t => t.name === call.name);
    if (offered && !call.isWhole)
      return LocalToolResult.failed(LocalResources.brokenCall);
    let outside: boolean;
    try {
      outside = own && this.confined && LocalTools.readsOutside(call.name, JsonReader.fromValue(input), this.request.workingDirectory, this.otherFolders);
    }
    catch (error) {
      return LocalToolResult.failed(FailureDescriber.describe(error));
    }
    const askKind = !offered ? null : outside ? ApprovalKind.Tool : own ? kind : this.free.has(call.name) ? null : ApprovalKind.Tool;
    if ((this.asks || outside) && !Object.isNull(askKind) && !await this.allowedAsync(call.id, askKind, call.name, summary, input))
      return LocalToolResult.denied(LocalResources.deniedOutput);
    const allowed = this.tools.some(t => t.name === call.name);
    if (own && allowed)
      return LocalTools.runsCommands(call.name) ? await this.commands.callAsync(call.name, JsonReader.fromValue(input), call.id, this.signal)
        : LocalTools.run(call.name, JsonReader.fromValue(input), this.request.workingDirectory, this.request.extraDirectories);
    if (!Object.isUndefined(shared) && allowed)
      return await this.answeredAsync(shared.callAsync(input, this.signal), shared.saved);
    if (Object.isNull(this.host) || !allowed)
      return LocalToolResult.failed(LocalResources.formatNoTool(call.name));
    return await this.answeredAsync(this.host.callToolAsync(call.name, input, this.signal), LocalSavedValues.none);
  }

  private async answeredAsync(answering: Promise<unknown>, saved: LocalSavedValues): Promise<LocalToolResult> {
    try {
      const result = LocalHostResult.fromJson(await answering, saved);
      return new LocalToolResult(result.textFor(this.sees), result.isError, this.sees ? result.images : []);
    }
    catch (error) {
      this.signal.throwIfAborted();
      return LocalToolResult.failed(saved.hide(FailureDescriber.describe(error)));
    }
  }

  private async allowedAsync(id: string, kind: ApprovalKind, tool: string, summary: RequestSummary, input: JsonObject): Promise<boolean> {
    const typed = TypedCallReader.read(input, tool);
    const ask = new ApprovalAsk(id, kind, tool, summary.text, { tool, input }, [
      new ApprovalOption(LocalResources.allowDecision, "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(LocalResources.denyDecision, "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)], summary.isWhole,
    typed.isTyped ? new HiddenRequest(tool, { tool, input: typed.endedInput }) : null);
    return await this.listener.onApprovalRequested(ask, this.signal) === LocalResources.allowDecision;
  }

  private get otherFolders(): readonly string[] {
    const request = this.request;
    return [...Object.isNull(request.scratchDirectory) ? [] : [request.scratchDirectory], ...request.extraDirectories, ...this.history.flatMap(t => t.files)];
  }

  private save(coming: readonly LocalChatMessage[] = []): void {
    if (this.request.isolated)
      return;
    LocalSession.save(this.file, [...this.history, ...coming]);
    this.saved = true;
    this.commands.noteSaved();
  }

  private static imagesOf(results: readonly LocalToolResult[]): readonly LocalChatMessage[] {
    const images = results.flatMap(t => t.images);
    return images.length === 0 ? [] : [LocalChatMessage.user(LocalResources.toolImagesIntro, images)];
  }

  private static textOf(reader: JsonReader, field: string): string {
    if (!reader.hasField(field))
      return String.empty;
    const value = reader.readValue(field);
    return Object.isString(value) ? value : String.empty;
  }
}
