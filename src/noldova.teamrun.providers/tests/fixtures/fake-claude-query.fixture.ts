/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AccountInfo, McpServerConfig, McpServerStatus, McpSetServersResult, ModelInfo, Options, PermissionMode, SDKControlGetContextUsageResponse, SDKControlGetUsageResponse, SDKMessage, SDKUserMessage, SlashCommand }
  from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import type { IClaudeMessageStateFrame, IClaudeQuery } from "@noldova/teamrun.providers";

import { FailureStep } from "./failure-step.fixture.js";
import { GateStep } from "./gate-step.fixture.js";
import { MessageStateStep } from "./message-state-step.fixture.js";
import { SdkMessages } from "./sdk-messages.fixture.js";
import { StampedStep } from "./stamped-step.fixture.js";
import { PromptHookStep } from "./prompt-hook-step.fixture.js";
import { ToolAskStep } from "./tool-ask-step.fixture.js";
import { WaitForCloseStep } from "./wait-for-close-step.fixture.js";
import { WaitForInputStep } from "./wait-for-input-step.fixture.js";
import { WaitForStopStep } from "./wait-for-stop-step.fixture.js";
import { WaitForInterruptStep } from "./wait-for-interrupt-step.fixture.js";

export type FakeQueryStep = SDKMessage | ToolAskStep | FailureStep | WaitForInterruptStep | WaitForStopStep | WaitForInputStep | WaitForCloseStep | StampedStep
  | MessageStateStep | GateStep | PromptHookStep;

export class FakeClaudeQuery implements IClaudeQuery {
  public readonly steps: readonly FakeQueryStep[];
  public options: Options | null = null;
  public prompt: string | AsyncIterable<SDKUserMessage> | null = null;
  public readonly inputs: SDKUserMessage[] = [];
  public accountInfoResult: AccountInfo = {};
  public accountInfoFailure: Error | null = null;
  public accountInfoHang: boolean = false;
  public accountInfoReads: number = 0;
  public models: ModelInfo[] = ["fable", "opus", "sonnet", "haiku"].map(value => ({ value, displayName: value, description: "Fixture model", supportedEffortLevels: ["low", "medium", "high"] }));
  public modelsFailure: Error | null = null;
  public modelsHang: boolean = false;
  public commands: SlashCommand[] = [];
  public commandsFailure: Error | null = null;
  public commandsHang: boolean = false;
  public commandsPending: PromiseWithResolvers<SlashCommand[]> | null = null;
  public commandReads: number = 0;
  public settingsResult: { applied?: { effort?: unknown } } = {};
  public settingsFailure: Error | null = null;
  public settingsThrow: Error | null = null;
  public settingsGate: GateStep | null = null;
  public settingsCount: number = 0;
  public writeGate: GateStep | null = null;
  public contextUsageResult: unknown = {};
  public contextUsageFailure: Error | null = null;
  public contextUsageHang: boolean = false;
  public contextUsageDetail: string | undefined = undefined;
  public planUsageResult: unknown = {};
  public planUsageFailure: Error | null = null;
  public planUsageHang: boolean = false;
  public interruptFailure: Error | null = null;
  public interruptHang: boolean = false;
  public closeFailure: Error | null = null;
  public stopTaskFailure: Error | null = null;
  public stopTaskGate: GateStep | null = null;
  public readonly backgroundedTools: string[] = [];
  public backgroundFailure: Error | null = null;
  public flagSettingsFailure: Error | null = null;
  public readonly flagSettings: { env?: Record<string, string> }[] = [];
  public readonly permissionModes: PermissionMode[] = [];
  public readonly permissionModeFailures: Map<PermissionMode, Error> = new Map();
  public readonly permissionModeHangs: Set<PermissionMode> = new Set();
  public permissionModeGate: GateStep | null = null;
  public permissionModeAsks: number = 0;
  public readonly permissionModeAsked: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public readonly modesAtInputs: string[] = [];
  public serversFailure: Error | null = null;
  public serversErrors: Record<string, string> = {};
  public serversHang: boolean = false;
  public serversGate: GateStep | null = null;
  public readonly servers: Record<string, McpServerConfig>[] = [];
  public serverStatuses: McpServerStatus[] = [];
  public readonly laterServerStatuses: McpServerStatus[][] = [];
  public serverStatusReads: number = 0;
  public serverStatusFailure: Error | null = null;
  public serverStatusGate: GateStep | null = null;
  public serverStatusAnswers: number = 0;
  public readonly stoppedTasks: string[] = [];
  public readonly stderrLines: string[] = [];
  public readonly lateStderrLines: string[] = [];
  public onEnded: (() => void) | null = null;
  public readonly takenBack: string[] = [];
  public takeBack: Promise<boolean> = Promise.resolve(true);
  public interruptCount: number = 0;
  public closeCount: number = 0;
  private readonly interrupted: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly stopped: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly closed: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private inputChanged: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private answered: number = 0;
  private messages: AsyncGenerator<SDKMessage | IClaudeMessageStateFrame> | null = null;

  public constructor(steps: readonly FakeQueryStep[]) {
    this.steps = steps;
  }

  public [Symbol.asyncIterator](): AsyncGenerator<SDKMessage | IClaudeMessageStateFrame> {
    this.messages ??= this.play();
    return this.messages;
  }

  private async *play(): AsyncGenerator<SDKMessage | IClaudeMessageStateFrame> {
    for (const line of this.stderrLines)
      this.options?.stderr?.(line);
    if (!Object.isNull(this.prompt) && !Object.isString(this.prompt))
      void this.read(this.prompt);
    for (const step of this.steps) {
      if (step === this.steps.at(-1) && (this.lateStderrLines.length > 0 || !Object.isNull(this.onEnded)))
        setImmediate(() => {
          for (const line of this.lateStderrLines)
            this.options?.stderr?.(line);
          this.onEnded?.();
        });
      if (step instanceof WaitForInputStep) {
        while (this.inputs.length <= this.answered)
          await this.inputChanged.promise;
        this.answered += 1;
        continue;
      }
      if (step instanceof GateStep) {
        step.arrive();
        await step.opened;
        continue;
      }
      if (step instanceof PromptHookStep) {
        await this.options?.hooks?.UserPromptSubmit?.[0]?.hooks[0]?.({ hook_event_name: "UserPromptSubmit", prompt: step.prompt, session_id: "s-hook",
          transcript_path: "", cwd: "" }, undefined, { signal: new AbortController().signal });
        continue;
      }
      if (step instanceof WaitForCloseStep) {
        await this.waitForCloseOrAbort();
        continue;
      }
      if (step instanceof StampedStep && step.inputs.length > 0) {
        yield { ...step.message, user_message_uuids: step.inputs.map(t => this.uuidOf(t)) };
        continue;
      }
      if (step instanceof StampedStep) {
        const uuid = this.inputs[this.answered - 1]?.uuid ?? this.inputs.at(-1)?.uuid;
        yield Object.isUndefined(uuid) ? step.message : { ...step.message, user_message_uuid: uuid };
        continue;
      }
      if (step instanceof MessageStateStep) {
        yield SdkMessages.messageState(this.uuidOf(step.input ?? this.answered - 1), step.state);
        continue;
      }
      if (step instanceof ToolAskStep) {
        const asking = this.askTool(step).then(t => step.result = t);
        if (step.isBackground)
          step.answered = asking;
        else
          await asking;
        continue;
      }
      if (step instanceof FailureStep)
        throw step.error;
      if (step instanceof WaitForInterruptStep) {
        await this.waitForInterruptOrAbort();
        continue;
      }
      if (step instanceof WaitForStopStep) {
        await this.stopped.promise;
        continue;
      }

      yield step;
    }
  }

  public interrupt(): Promise<unknown> {
    if (!Object.isNull(this.interruptFailure))
      return Promise.reject(this.interruptFailure);

    this.interruptCount += 1;
    this.interrupted.resolve();
    return this.interruptHang ? new Promise<unknown>(() => undefined) : Promise.resolve(undefined);
  }

  public stopTask(taskId: string): Promise<void> {
    if (!Object.isNull(this.stopTaskFailure))
      return Promise.reject(this.stopTaskFailure);

    this.stoppedTasks.push(taskId);
    this.stopped.resolve();
    return this.stopTaskGate?.opened ?? Promise.resolve();
  }

  public cancelAsyncMessage?(messageUuid: string): Promise<boolean> {
    this.takenBack.push(messageUuid);
    return this.takeBack;
  }

  public backgroundTasks(toolUseId?: string): Promise<boolean> {
    this.backgroundedTools.push(toolUseId ?? String.empty);
    return Object.isNull(this.backgroundFailure) ? Promise.resolve(true) : Promise.reject(this.backgroundFailure);
  }

  public applyFlagSettings(settings: { env?: Record<string, string> }): Promise<void> {
    if (!Object.isNull(this.flagSettingsFailure))
      return Promise.reject(this.flagSettingsFailure);

    this.flagSettings.push(settings);
    return Promise.resolve();
  }

  public async setPermissionMode(mode: PermissionMode): Promise<void> {
    this.permissionModeAsks += 1;
    this.permissionModeAsked.resolve();
    await this.permissionModeGate?.opened;
    const failure = this.permissionModeFailures.get(mode);
    if (!Object.isUndefined(failure))
      return Promise.reject(failure);
    if (this.permissionModeHangs.has(mode))
      return new Promise<void>(() => undefined);
    this.permissionModes.push(mode);
    return Promise.resolve();
  }

  public setMcpServers(servers: Record<string, McpServerConfig>): Promise<McpSetServersResult> {
    if (!Object.isNull(this.serversFailure))
      return Promise.reject(this.serversFailure);

    this.servers.push(servers);
    if (this.serversHang)
      return new Promise(() => {});

    const result = { added: Object.keys(servers).filter(t => !Object.hasOwn(this.serversErrors, t)), removed: [], errors: this.serversErrors };
    if (!Object.isNull(this.serversGate))
      return this.serversGate.opened.then(() => result);

    return Promise.resolve(result);
  }

  public async mcpServerStatus(): Promise<McpServerStatus[]> {
    this.serverStatusReads += 1;
    await this.serverStatusGate?.opened;
    const statuses = this.serverStatuses;
    this.serverStatuses = this.laterServerStatuses.shift() ?? statuses;
    this.serverStatusAnswers += 1;
    if (!Object.isNull(this.serverStatusFailure))
      throw this.serverStatusFailure;
    return statuses;
  }

  public accountInfo(): Promise<AccountInfo> {
    this.accountInfoReads++;
    if (!Object.isNull(this.accountInfoFailure))
      return Promise.reject(this.accountInfoFailure);

    return this.accountInfoHang ? new Promise(() => {}) : Promise.resolve(this.accountInfoResult);
  }

  public close(): void {
    this.closeCount += 1;
    this.closed.resolve();
    if (!Object.isNull(this.closeFailure))
      throw this.closeFailure;
  }

  public supportedModels(): Promise<ModelInfo[]> {
    if (!Object.isNull(this.modelsFailure))
      return Promise.reject(this.modelsFailure);
    return this.modelsHang ? new Promise(() => {}) : Promise.resolve(this.models);
  }

  public supportedCommands(): Promise<SlashCommand[]> {
    this.commandReads += 1;
    if (!Object.isNull(this.commandsFailure))
      return Promise.reject(this.commandsFailure);
    if (!Object.isNull(this.commandsPending))
      return this.commandsPending.promise;
    return this.commandsHang ? new Promise(() => {}) : Promise.resolve(this.commands);
  }

  public getContextUsage(options?: { detail?: "summary" | "full" }): Promise<SDKControlGetContextUsageResponse> {
    this.contextUsageDetail = options?.detail;
    if (!Object.isNull(this.contextUsageFailure))
      return Promise.reject(this.contextUsageFailure);
    return this.contextUsageHang ? new Promise(() => {}) : Promise.resolve(this.contextUsageResult as SDKControlGetContextUsageResponse);
  }

  public async getSettings(): Promise<{ applied?: { effort?: unknown } }> {
    this.settingsCount += 1;
    if (!Object.isNull(this.settingsThrow))
      throw this.settingsThrow;
    await this.settingsGate?.opened;
    return Object.isNull(this.settingsFailure) ? Promise.resolve(this.settingsResult) : Promise.reject(this.settingsFailure);
  }

  public usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(): Promise<SDKControlGetUsageResponse> {
    if (!Object.isNull(this.planUsageFailure))
      return Promise.reject(this.planUsageFailure);
    return this.planUsageHang ? new Promise(() => {}) : Promise.resolve(this.planUsageResult as SDKControlGetUsageResponse);
  }

  private uuidOf(input: number): string {
    return this.inputs[input]?.uuid ?? String.empty;
  }

  private async read(prompt: AsyncIterable<SDKUserMessage>): Promise<void> {
    for await (const message of prompt) {
      this.modesAtInputs.push(this.permissionModes.join(","));
      this.inputs.push(message);
      const changed = this.inputChanged;
      this.inputChanged = Promise.withResolvers<void>();
      changed.resolve();
      await this.writeGate?.opened;
    }
  }

  private waitForCloseOrAbort(): Promise<void> {
    const signal = this.options?.abortController?.signal;
    if (signal?.aborted === true)
      return Promise.resolve();
    const aborted = new Promise<void>(resolve => signal?.addEventListener("abort", () => resolve(), { once: true }));
    return Promise.race([this.closed.promise, aborted]);
  }

  private waitForInterruptOrAbort(): Promise<void> {
    const signal = this.options?.abortController?.signal;
    if (Object.isUndefined(signal))
      return this.interrupted.promise;
    if (signal.aborted)
      return Promise.reject(new Error("aborted by the controller"));

    const aborted = new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted by the controller")), { once: true }));
    return Promise.race([this.interrupted.promise, aborted]);
  }

  private askTool(step: ToolAskStep): ReturnType<NonNullable<Options["canUseTool"]>> {
    const canUseTool = this.options?.canUseTool;
    if (Object.isUndefined(canUseTool))
      throw new Error("The fake query has no options with canUseTool.");

    return canUseTool(step.toolName, step.input, { signal: step.controller.signal, toolUseID: step.toolUseId, requestId: "req-fake",
      ...step.agentId === undefined ? {} : { agentID: step.agentId }, ...step.decisionReason === undefined ? {} : { decisionReason: step.decisionReason },
      ...step.matchedAskRule === undefined ? {} : { matchedAskRule: step.matchedAskRule },
      ...step.decisionReasonType === undefined ? {} : { decisionReasonType: step.decisionReasonType },
      ...step.requiresUserInteraction === undefined ? {} : { requiresUserInteraction: step.requiresUserInteraction } });
  }
}
