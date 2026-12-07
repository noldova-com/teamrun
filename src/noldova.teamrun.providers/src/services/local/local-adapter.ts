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
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, AuthStatus, DetailKind, ForkedSession, ObservedSettings, type Provider, ProviderKind,
  ProviderMode, ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";
import { ShellDialect } from "../../enums/shell-dialect.js";
import { ShellStep } from "../../models/shell-step.js";
import { DeltaStream } from "../delta-stream.js";
import { FailureDescriber } from "../failure-describer.js";
import { LlamaServerProcess } from "./llama-server-process.js";
import { type LocalChatMessage, LocalChatStream, type LocalChatTool } from "./local-chat-stream.js";
import { LocalResources } from "./local-resources.js";
import { type LocalModel, LocalSources } from "./local-sources.js";
import { LocalTools } from "./local-tools.js";

export class LocalAdapter implements IProviderAdapter {
  public readonly descriptor: ProviderKind = new ProviderKind(LocalResources.kindId, LocalResources.displayName, true, false);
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
  private models: readonly LocalModel[] = [];

  public constructor(environment: NodeJS.ProcessEnv) {
    this.sources = new LocalSources(environment);
    process.once("exit", () => this.server?.stop());
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, null, null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }

  public async listModels(_provider: Provider | null): Promise<ProviderModelList> {
    this.models = await this.sources.listAsync();
    const models = this.models.map((t, index) => new ProviderModel(t.id, t.name, t.description, LocalResources.thinkingLevels, index === 0, null, false,
      LocalResources.thinkingOff, LocalResources.thinkingNames));
    return new ProviderModelList(models, true, models.length === 0, null, false, this.modes, this.defaultMode);
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const sessionId = request.resumeNativeSessionId ?? randomUUID();
    const resumed = !Object.isNull(request.resumeNativeSessionId);
    const thinking = request.requested.effort === LocalResources.thinkingOn;
    const effort = thinking ? LocalResources.thinkingOn : LocalResources.thinkingOff;
    let observed = new ObservedSettings(LocalResources.kindId, request.requested.model, effort, null);
    try {
      const model = await this.modelOf(request.requested.model);
      observed = new ObservedSettings(LocalResources.kindId, model.id, effort, null);
      await listener.onStartedAsync(new TurnStart(sessionId, resumed));
      await listener.onObservedAsync(observed);
      const folder = this.sessionsFolder(request.provider);
      const history = resumed ? LocalAdapter.readHistory(folder, sessionId) : [];
      const instructions = Object.isNull(request.tools) ? request.instructionsWithoutTools ?? request.instructions : request.instructions;
      if (history.length === 0 && !Object.isNull(instructions) && instructions.trim().length > 0)
        history.push({ role: "system", content: instructions });
      history.push({ role: "user", content: resumed ? request.prompt : request.freshPrompt ?? request.prompt });
      if (request.attachments.length > 0)
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.formatAttachmentsDropped(request.attachments.length), null, null));
      const host = request.tools?.host ?? null;
      const mode = request.requested.mode ?? LocalResources.askMode;
      const own = request.isolated ? [] : LocalTools.definitions(mode === LocalResources.readOnlyMode);
      const tools: LocalChatTool[] = [...own, ...Object.isNull(host) ? [] : (await host.listToolsAsync(signal)).map(t => ({
        type: "function",
        function: { name: String(t["name"]), description: String(t["description"] ?? ""), parameters: t["inputSchema"] ?? { type: "object", properties: {} } }
      } satisfies LocalChatTool))];
      const address = await this.addressOf(model, signal);
      const key = this.sources.keyOf(model);
      const stream = new DeltaStream(listener, LocalResources.streamInterval);
      const turnId = randomUUID();
      for (let step = 0; ; step++) {
        if (step >= LocalResources.maxSteps) {
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.formatTooManySteps(step), null, null));
          break;
        }
        const textId = `${turnId}-text-${String(step)}`;
        const thoughtId = `${turnId}-thought-${String(step)}`;
        const answer = await LocalChatStream.sendAsync(address, key, model.remoteId, history, tools, {
          onText: delta => stream.append(textId, DetailKind.Text, delta),
          onReasoning: delta => {
            listener.onThinking();
            stream.append(thoughtId, DetailKind.Reasoning, delta);
          }
        }, signal, thinking);
        await stream.flushAsync();
        this.sources.noteTimings({ at: new Date().toISOString(), model: model.id, tools: tools.length, promptTokens: answer.promptTokens,
          completionTokens: answer.completionTokens, timings: answer.timings });
        history.push({
          role: "assistant",
          content: answer.content,
          ...answer.toolCalls.length === 0 ? {} : { tool_calls: answer.toolCalls.map(t => ({ id: t.id, type: "function", function: { name: t.name, arguments: t.arguments } })) }
        });
        LocalAdapter.writeHistory(folder, sessionId, history);
        if (answer.toolCalls.length === 0)
          break;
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
          if (ownTool && !Object.isNull(kind) && mode === LocalResources.askMode && !await LocalAdapter.allowedAsync(listener, call.id, kind, call.name, summary, input, signal)) {
            output = "The person denied this.";
            isError = true;
          }
          else if (ownTool) {
            const result = await LocalTools.runAsync(call.name, input, request.workingDirectory, signal);
            output = result.output;
            isError = result.isError;
          }
          else if (Object.isNull(host)) {
            output = `There's no tool ${call.name}.`;
            isError = true;
          }
          else
            try {
              const result = await host.callToolAsync(call.name, input, signal);
              output = LocalAdapter.textOf(result);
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
        LocalAdapter.writeHistory(folder, sessionId, history);
      }
      return new TurnResult(signal.aborted ? TurnOutcome.Interrupted : TurnOutcome.Completed, sessionId, observed, null, turnId);
    }
    catch (error) {
      return signal.aborted ? new TurnResult(TurnOutcome.Interrupted, sessionId, observed, null)
        : new TurnResult(TurnOutcome.Failed, sessionId, observed, FailureDescriber.describe(error));
    }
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

  private async modelOf(requested: string | null): Promise<LocalModel> {
    if (this.models.length === 0)
      this.models = await this.sources.listAsync();
    const model = Object.isNull(requested) ? this.models[0] : this.models.find(t => t.id === requested);
    if (Object.isUndefined(model))
      throw new Error(Object.isNull(requested) ? LocalResources.noModels : LocalResources.formatModelMissing(requested));
    return model;
  }

  private async addressOf(model: LocalModel, signal: AbortSignal): Promise<string> {
    if (!Object.isNull(model.address))
      return model.address;
    const file = model.file ?? "";
    for (;;) {
      if (!Object.isNull(this.starting))
        await this.starting.catch(() => null);
      const server = this.server;
      if (!Object.isNull(server) && server.isRunning && server.file === file)
        return server.address;
      if (Object.isNull(this.starting))
        break;
    }
    this.server?.stop();
    this.server = null;
    const starting = LlamaServerProcess.startAsync(this.sources.serverFile, this.sources.pidFile, file, signal);
    this.starting = starting;
    try {
      this.server = await starting;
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

  private static textOf(result: JsonObject): string {
    const content = result["content"];
    if (!Array.isArray(content))
      return JSON.stringify(result);
    return content.map(t => !Object.isNullOrUndefined(t) && typeof t === "object" && !Array.isArray(t) && Object.isString(t["text"]) ? t["text"] : JSON.stringify(t))
      .join("\n");
  }
}
