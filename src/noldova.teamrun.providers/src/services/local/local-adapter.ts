/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { ApprovalAsk, type ForkRequest, type IProviderAdapter, type ITurnListener, SignInCheck, TurnDetail, TurnOutcome, type TurnRequest, TurnResult, TurnStart }
  from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, AuthStatus, DetailKind, ForkedSession, ObservedSettings, type Provider,
  ProviderContextWindows, ProviderKind, ProviderMode, ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";
import { ShellDialect } from "../../enums/shell-dialect.js";
import { ShellStep } from "../../models/shell-step.js";
import { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { LlamaServerProcess } from "./llama-server-process.js";
import { type LocalChatAnswer, type LocalChatMessage, LocalChatStream, type LocalChatTool, type LocalContentPart } from "./local-chat-stream.js";
import { LocalResources } from "./local-resources.js";
import type { LocalModel } from "./local-model.js";
import { LocalSources } from "./local-sources.js";
import { LocalToolText } from "./local-tool-text.js";
import { LocalTools } from "./local-tools.js";
import { LocalTurnUsage } from "./local-turn-usage.js";

export class LocalAdapter implements IProviderAdapter {
  public readonly descriptor: ProviderKind = new ProviderKind(LocalResources.kindId, LocalResources.displayName, true, false, null, null, false, null, false, null,
    false, null, null, false, false, undefined, null, false, false, true, false, true);
  public readonly modes: readonly ProviderMode[] = [
    new ProviderMode(LocalResources.askMode, "Ask", "Asks before it changes a file or runs a command."),
    new ProviderMode(LocalResources.readOnlyMode, "Read only", "Reads files only; it can't change them or run commands.", false, true),
    new ProviderMode(LocalResources.allowAllMode, "Allow all", "Changes files and runs commands without asking.", true)];
  public readonly defaultMode: string | null = LocalResources.askMode;
  public readonly explorerMode: string = LocalResources.readOnlyMode;
  public readonly takesTeamRunTools: boolean = true;
  private readonly sources: LocalSources;
  private server: LlamaServerProcess | null = null;
  private starting: Promise<LlamaServerProcess> | null = null;
  private using: number = 0;
  private drained: (() => void)[] = [];

  public constructor(environment: NodeJS.ProcessEnv) {
    this.sources = new LocalSources(environment);
    process.once("exit", () => this.server?.stop());
  }

  public async checkSignIn(provider: Provider): Promise<SignInCheck> {
    if (Object.isNull(provider.serverAddress))
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    try {
      await LocalSources.listIdsAsync(provider.serverAddress, AbortSignal.timeout(LocalResources.checkTimeout));
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, null, FailureDescriber.describe(error));
    }
  }

  public signIn(_provider: Provider, _signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }

  public async listModels(provider: Provider | null): Promise<ProviderModelList> {
    const address = Object.isNull(provider) ? null : provider.serverAddress;
    let listed: readonly LocalModel[];
    try {
      listed = await this.sources.listAsync(address, AbortSignal.timeout(LocalResources.checkTimeout));
    }
    catch {
      return new ProviderModelList([], null, false, null, false, this.modes, this.defaultMode, false, null, true);
    }
    const models = listed.map((t, index) => new ProviderModel(t.id, t.name, t.description, LocalResources.thinkingLevels, index === 0, null, t.facts.images,
      LocalResources.thinkingOff, LocalResources.thinkingNames, [], null, LocalAdapter.windowsOf(t)));
    return new ProviderModelList(models, true, models.length === 0, null, false, this.modes, this.defaultMode);
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const sessionId = request.resumeNativeSessionId ?? randomUUID();
    const resumed = !Object.isNull(request.resumeNativeSessionId);
    const thinking = request.requested.effort === LocalResources.thinkingOn;
    const effort = thinking ? LocalResources.thinkingOn : LocalResources.thinkingOff;
    let observed = new ObservedSettings(LocalResources.kindId, request.requested.model, effort, null);
    let leased = false;
    try {
      const model = await this.sources.findAsync(Object.isNull(request.provider) ? null : request.provider.serverAddress, request.requested.model, signal);
      const window = LocalAdapter.windowOf(model, request.requested.contextWindow);
      observed = new ObservedSettings(LocalResources.kindId, model.id, effort, null);
      await listener.onStartedAsync(new TurnStart(sessionId, resumed));
      await listener.onObservedAsync(observed);
      const folder = this.sessionsFolder(request.provider);
      const history = resumed ? LocalAdapter.readHistory(folder, sessionId) : [];
      const instructions = Object.isNull(request.tools) ? request.instructionsWithoutTools ?? request.instructions : request.instructions;
      const split = history.length === 0 && !Object.isNull(instructions) ? LocalAdapter.splitInstructions(instructions, request.workingDirectory) : null;
      if (!Object.isNull(split) && split.fixed.length > 0)
        history.push({ role: "system", content: split.fixed });
      const prompt = resumed ? request.prompt : request.freshPrompt ?? request.prompt;
      history.push({ role: "user", content: Object.isNull(split) || split.chat.length === 0 ? prompt : LocalResources.formatChatContext(split.chat, prompt) });
      const host = request.tools?.host ?? null;
      const mode = request.requested.mode ?? LocalResources.askMode;
      const readOnly = mode === LocalResources.readOnlyMode;
      const asks = !readOnly && mode !== LocalResources.allowAllMode;
      const own = request.isolated ? [] : LocalTools.definitions(readOnly);
      const listed = Object.isNull(host) ? [] : await host.listToolsAsync(signal);
      const freeTools = new Set([...request.tools?.approvedTools ?? [], ...listed.filter(t => LocalAdapter.isReadOnly(t)).map(t => String(t["name"]))]);
      const tools: LocalChatTool[] = [...own, ...listed.filter(t => !readOnly || LocalAdapter.isReadOnly(t)).map(t => ({
        type: "function",
        function: { name: String(t["name"]), description: String(t["description"] ?? ""), parameters: t["inputSchema"] ?? { type: "object", properties: {} } }
      } satisfies LocalChatTool))];
      const address = await this.addressOf(model, window, signal);
      leased = Object.isNull(model.address);
      const sees = Object.isNull(model.address) ? this.server?.vision === true : model.facts.images;
      const images = sees ? request.attachments.filter(t => t.isImage) : [];
      if (request.attachments.length > images.length)
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.formatAttachmentsDropped(request.attachments.length - images.length), null, null));
      const asked = history[history.length - 1]?.content;
      if (images.length > 0)
        history[history.length - 1] = { role: "user", content: [{ type: "text", text: Object.isString(asked) ? asked : prompt }, ...images.map(t => LocalAdapter.imagePartOf(t.mediaType, readFileSync(t.path).toString("base64")))] };
      let toolsAsText = false;
      const stream = new DeltaStream(listener, LocalResources.streamInterval);
      const turnId = randomUUID();
      const usage = new LocalTurnUsage(window);
      for (let step = 0; ; step++) {
        if (step >= LocalResources.maxSteps) {
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.formatTooManySteps(step), null, null));
          break;
        }
        const textId = `${turnId}-text-${String(step)}`;
        const thoughtId = `${turnId}-thought-${String(step)}`;
        const send = (asText: boolean, attempt: string): Promise<LocalChatAnswer> => {
          let shown = "";
          let hidden = false;
          const messages = asText ? LocalAdapter.withToolText(history, tools) : history;
          return LocalChatStream.sendAsync(address, null, model.remoteId, messages, asText ? [] : tools, {
            onText: delta => {
              if (hidden)
                return;
              shown += delta;
              const start = asText ? shown.indexOf(LocalToolText.openTag) : -1;
              if (start >= 0) {
                hidden = true;
                const before = start - (shown.length - delta.length);
                if (before > 0)
                  stream.append(textId + attempt, DetailKind.Text, delta.slice(0, before));
                return;
              }
              stream.append(textId + attempt, DetailKind.Text, delta);
            },
            onReasoning: delta => {
              listener.onThinking();
              stream.append(thoughtId + attempt, DetailKind.Reasoning, delta);
            }
          }, signal, thinking);
        };
        let answer: LocalChatAnswer;
        try {
          answer = await send(toolsAsText, "");
        }
        catch (error) {
          if (toolsAsText || tools.length === 0 || !LocalToolText.isParseFailure(error))
            throw error;
          await stream.flushAsync();
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.toolTextNote, null, null));
          toolsAsText = true;
          answer = await send(true, "-again");
        }
        if (toolsAsText) {
          const parsed = LocalToolText.parse(answer.content);
          answer = { ...answer, content: parsed.text, toolCalls: parsed.calls };
        }
        await stream.flushAsync();
        this.sources.noteTimings({ at: new Date().toISOString(), model: model.id, tools: tools.length, promptTokens: answer.promptTokens,
          completionTokens: answer.completionTokens, timings: answer.timings });
        const used = usage.add(answer.promptTokens, answer.completionTokens);
        if (!Object.isNull(used))
          await listener.onUsageAsync(used);
        history.push({
          role: "assistant",
          content: answer.content,
          ...answer.toolCalls.length === 0 ? {} : { tool_calls: answer.toolCalls.map(t => ({ id: t.id, type: "function", function: { name: t.name, arguments: t.arguments } })) }
        });
        LocalAdapter.writeHistory(folder, sessionId, history);
        if (answer.toolCalls.length === 0)
          break;
        const toolImages: LocalContentPart[] = [];
        for (const call of answer.toolCalls) {
          const input = LocalAdapter.parseArguments(call.arguments);
          const itemId = `${turnId}-tool-${call.id}`;
          const ownTool = own.some(t => t.function.name === call.name);
          const kind = ownTool ? LocalTools.kindOf(call.name) : null;
          const detailKind = kind === ApprovalKind.Command ? DetailKind.Command : kind === ApprovalKind.FileChange ? DetailKind.FileChange : DetailKind.Note;
          const command = call.name === LocalTools.runCommand ? String(input["command"] ?? "") : null;
          const shell = Object.isNull(command) ? {} : new ShellStep(command, process.platform === "win32" ? ShellDialect.PowerShell : ShellDialect.Posix).toJson();
          const target = command ?? (Object.isString(input["path"]) ? input["path"] : null);
          const summary = Object.isNull(target) ? call.name : `${call.name}: ${target.slice(0, 500)}`;
          await listener.onDetailAsync(new TurnDetail(detailKind, summary, { tool: call.name, input, toolUseId: call.id, ...shell }, itemId));
          let output: string;
          let isError = false;
          const offered = tools.some(t => t.function.name === call.name);
          const askKind = !offered ? null : ownTool ? kind : freeTools.has(call.name) ? null : ApprovalKind.Tool;
          if (asks && !Object.isNull(askKind) && !await LocalAdapter.allowedAsync(listener, call.id, askKind, call.name, summary, input, signal)) {
            output = "The person denied this.";
            isError = true;
          }
          else if (ownTool) {
            const result = await LocalTools.runAsync(call.name, input, request.workingDirectory, signal);
            output = result.output;
            isError = result.isError;
          }
          else if (Object.isNull(host) || !offered) {
            output = `There's no tool ${call.name}.`;
            isError = true;
          }
          else
            try {
              const result = await host.callToolAsync(call.name, input, signal);
              output = LocalAdapter.textOf(result, sees);
              if (sees)
                toolImages.push(...LocalAdapter.imagesOf(result));
              isError = result["isError"] === true;
            }
            catch (error) {
              signal.throwIfAborted();
              output = FailureDescriber.describe(error);
              isError = true;
            }
          await listener.onDetailAsync(new TurnDetail(detailKind, summary, { tool: call.name, input, toolUseId: call.id, ...shell, output, isError }, itemId));
          history.push({ role: "tool", tool_call_id: call.id, content: output });
        }
        if (toolImages.length > 0)
          history.push({ role: "user", content: [{ type: "text", text: LocalResources.toolImagesIntro }, ...toolImages] });
        LocalAdapter.writeHistory(folder, sessionId, history);
      }
      return new TurnResult(signal.aborted ? TurnOutcome.Interrupted : TurnOutcome.Completed, sessionId, observed, null, turnId);
    }
    catch (error) {
      return signal.aborted ? new TurnResult(TurnOutcome.Interrupted, sessionId, observed, null)
        : new TurnResult(TurnOutcome.Failed, sessionId, observed, FailureDescriber.describe(error));
    }
    finally {
      if (leased)
        this.release();
    }
  }

  private release(): void {
    this.using -= 1;
    if (this.using > 0)
      return;
    const waiting = this.drained;
    this.drained = [];
    for (const resume of waiting)
      resume();
  }

  private static withToolText(history: readonly LocalChatMessage[], tools: readonly LocalChatTool[]): LocalChatMessage[] {
    const text = LocalToolText.promptOf(tools);
    const first = history[0];
    const rest = history.map(t => t.role === "tool" ? { role: "user" as const, content: `Result of ${t.tool_call_id ?? "the tool"}:\n${t.content ?? ""}` }
      : t.role === "assistant" && !Object.isUndefined(t.tool_calls) ? { role: "assistant" as const, content: [t.content ?? "", ...t.tool_calls.map(c =>
        `<tool_call>\n${JSON.stringify({ name: c.function.name, arguments: LocalAdapter.parseArguments(c.function.arguments) })}\n</tool_call>`)].join("\n") } : t);
    return first?.role === "system" ? [{ role: "system", content: `${first.content ?? ""}\n\n${text}` }, ...rest.slice(1)]
      : [{ role: "system", content: text }, ...rest];
  }

  public askIsolated(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null> {
    return this.runTurn(request, listener, signal);
  }

  public forkSession(request: ForkRequest): Promise<ForkedSession> {
    const folder = this.sessionsFolder(request.provider);
    const id = randomUUID();
    const from = join(folder, `${request.nativeSessionId}.json`);
    if (existsSync(from))
      copyFileSync(from, join(folder, `${id}.json`));
    return Promise.resolve(new ForkedSession(LocalResources.kindId, request.provider?.id ?? null, id));
  }

  public shutdown(): Promise<void> {
    this.server?.stop();
    this.server = null;
    return Promise.resolve();
  }

  private static windowsOf(model: LocalModel): ProviderContextWindows {
    const length = model.facts.contextLength;
    if (Object.isNull(length))
      return new ProviderContextWindows([], LocalResources.smallestWindow, LocalResources.largestWindow, false);
    if (!Object.isNull(model.address) || length <= LocalResources.smallestWindow)
      return new ProviderContextWindows([length], length, length, true);
    return new ProviderContextWindows(LocalResources.windowPresets.filter(t => t < length).concat([length]), LocalResources.smallestWindow, length, true);
  }

  private static windowOf(model: LocalModel, chosen: number | null): number | null {
    if (!Object.isNull(chosen))
      return chosen;
    const length = model.facts.contextLength;
    if (!Object.isNull(model.address))
      return length;
    return Object.isNull(length) ? LocalResources.contextSize : Math.min(length, LocalResources.contextSize);
  }

  private async addressOf(model: LocalModel, window: number | null, signal: AbortSignal): Promise<string> {
    if (!Object.isNull(model.address))
      return model.address;
    const file = Object.isNull(model.file) ? String.empty : model.file;
    const size = Object.isNull(window) ? LocalResources.contextSize : window;
    for (;;) {
      if (!Object.isNull(this.starting))
        await this.starting.catch(() => null);
      const server = this.server;
      if (!Object.isNull(server) && server.isRunning && server.file === file && server.contextSize === size) {
        this.using += 1;
        return server.address;
      }
      if (this.using > 0) {
        await new Promise<void>(resume => this.drained.push(resume));
        continue;
      }
      if (Object.isNull(this.starting))
        break;
    }
    this.server?.stop();
    this.server = null;
    const starting = LlamaServerProcess.startAsync(this.sources.serverFile, this.sources.pidFile, file, model.projector, size, signal);
    this.starting = starting;
    try {
      this.server = await starting;
      this.using += 1;
      return this.server.address;
    }
    finally {
      this.starting = null;
    }
  }

  private static async allowedAsync(listener: ITurnListener, id: string, kind: ApprovalKind, tool: string, summary: string, input: JsonObject,
    signal: AbortSignal): Promise<boolean> {
    const ask = new ApprovalAsk(id, kind, tool, summary, { tool, input }, [
      new ApprovalOption(LocalResources.allowDecision, "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(LocalResources.denyDecision, "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)]);
    return await listener.onApprovalRequested(ask, signal) === LocalResources.allowDecision;
  }

  private sessionsFolder(provider: Provider | null): string {
    const folder = join(provider?.profileDir ?? this.sources.folder, LocalResources.sessionsFolderName);
    mkdirSync(folder, { recursive: true });
    return folder;
  }

  private static splitInstructions(instructions: string, workingDirectory: string): { readonly fixed: string; readonly chat: string } {
    const lines = instructions.split("\n");
    const isChat = (line: string): boolean => LocalResources.chatIdPattern.test(line) || (workingDirectory.length > 0 && line.includes(workingDirectory));
    return {
      fixed: lines.filter(t => !isChat(t)).join("\n").replace(/\n{3,}/gu, "\n\n").trim(),
      chat: lines.filter(t => isChat(t)).join("\n").trim()
    };
  }

  private static isReadOnly(tool: JsonObject): boolean {
    const annotations = tool["annotations"];
    return !Object.isNullOrUndefined(annotations) && typeof annotations === "object" && !Array.isArray(annotations) && Reflect.get(annotations, "readOnlyHint") === true;
  }

  private static readHistory(folder: string, sessionId: string): LocalChatMessage[] {
    const file = join(folder, `${sessionId}.json`);
    if (!existsSync(file))
      return [];
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed.filter((t): t is LocalChatMessage => !Object.isNullOrUndefined(t) && typeof t === "object") : [];
  }

  private static writeHistory(folder: string, sessionId: string, history: readonly LocalChatMessage[]): void {
    writeFileSync(join(folder, `${sessionId}.json`), JSON.stringify(history));
  }

  private static parseArguments(text: string): JsonObject {
    try {
      const parsed: unknown = JSON.parse(text.trim().length === 0 ? "{}" : text);
      return Object.isNullOrUndefined(parsed) || typeof parsed !== "object" || Array.isArray(parsed) ? {} : parsed as JsonObject;
    }
    catch {
      return {};
    }
  }

  private static imagePartOf(mediaType: string, data: string): LocalContentPart {
    return { type: "image_url", image_url: { url: `data:${mediaType};base64,${data}` } };
  }

  private static imagesOf(result: JsonObject): LocalContentPart[] {
    const content = result["content"];
    if (!Array.isArray(content))
      return [];
    return content.flatMap((t: unknown): LocalContentPart[] => {
      if (Object.isNullOrUndefined(t) || typeof t !== "object" || Reflect.get(t, "type") !== "image")
        return [];
      const data: unknown = Reflect.get(t, "data");
      const mediaType: unknown = Reflect.get(t, "mimeType");
      return Object.isString(data) && Object.isString(mediaType) ? [LocalAdapter.imagePartOf(mediaType, data)] : [];
    });
  }

  private static textOf(result: JsonObject, sees: boolean): string {
    const content = result["content"];
    if (!Array.isArray(content))
      return JSON.stringify(result);
    return content.map((t: unknown) => LocalAdapter.partText(t, sees)).join("\n");
  }

  private static partText(part: unknown, sees: boolean): string {
    if (Object.isNullOrUndefined(part) || typeof part !== "object" || Array.isArray(part))
      return LocalResources.formatPartDropped("unknown");
    const type: unknown = Reflect.get(part, "type");
    const text: unknown = Reflect.get(part, "text");
    if (Object.isString(text))
      return text;
    if (type === "image")
      return sees ? LocalResources.imageAttached : LocalResources.imageDropped;
    const resource: unknown = Reflect.get(part, "resource");
    const resourceText: unknown = Object.isNullOrUndefined(resource) || typeof resource !== "object" ? null : Reflect.get(resource, "text");
    if (Object.isString(resourceText))
      return resourceText;
    const uri: unknown = Reflect.get(part, "uri");
    return LocalResources.formatPartDropped(Object.isString(type) ? type : "unknown", Object.isString(uri) ? uri : null);
  }
}
