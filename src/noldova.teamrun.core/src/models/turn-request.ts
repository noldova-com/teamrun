/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject } from "@noldova/context.json";
import type { MessageAttachment, Provider, RequestedSettings, SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { SharedMcpSelection } from "./shared-mcp-selection.js";
import { SharedMcpValues } from "./shared-mcp-values.js";
import type { TurnMemory } from "./turn-memory.js";
import type { TurnTools } from "./turn-tools.js";

export class TurnRequest {
  public readonly provider: Provider | null;
  public readonly workingDirectory: string;
  public readonly prompt: string;
  public readonly requested: RequestedSettings;
  public readonly resumeNativeSessionId: string | null;
  public readonly attachments: readonly MessageAttachment[];
  public readonly instructions: string | null;
  public readonly freshPrompt: string | null;
  public readonly environment: Readonly<Record<string, string>>;
  public readonly compacts: boolean;
  public readonly tools: TurnTools | null;
  public readonly sharedServers: readonly SharedMcpServerDefinition[];
  public readonly resumeAt: string | null;
  public readonly sharedValues: SharedMcpValues;
  public readonly instructionsWithoutTools: string | null;
  public readonly isolated: boolean;
  public readonly command: string | null;
  public readonly compactsWhenIdle: boolean;
  public readonly scratchDirectory: string | null;
  public readonly extraDirectories: readonly string[];
  public readonly memory: TurnMemory | null;
  public readonly delegates: boolean;
  public readonly requiresCompleteAnswer: boolean;
  public readonly answerSchema: JsonObject | null;
  public readonly instructionEdits: ReadonlyMap<string, string>;
  public readonly leavesSecretFiles: boolean;
  public readonly confirmSending: (() => Promise<void>) | null;
  public readonly requiresSession: boolean;
  private readonly senderAdopter: (token: string) => boolean;
  private readonly serverSelector: (signal: AbortSignal) => Promise<SharedMcpSelection>;

  public constructor(
    provider: Provider | null,
    workingDirectory: string,
    prompt: string,
    requested: RequestedSettings,
    resumeNativeSessionId: string | null,
    attachments: readonly MessageAttachment[] = [],
    instructions: string | null = null,
    freshPrompt: string | null = null,
    environment: Readonly<Record<string, string>> = {},
    compacts: boolean = false,
    tools: TurnTools | null = null,
    sharedServers: readonly SharedMcpServerDefinition[] = [],
    resumeAt: string | null = null,
    adoptSender: (token: string) => boolean = () => false,
    sharedValues: SharedMcpValues = SharedMcpValues.none,
    instructionsWithoutTools: string | null = null,
    isolated: boolean = false,
    command: string | null = null,
    compactsWhenIdle: boolean = false,
    scratchDirectory: string | null = null,
    extraDirectories: readonly string[] = [],
    memory: TurnMemory | null = null,
    delegates: boolean = true,
    instructionEdits: ReadonlyMap<string, string> = Resources.noInstructionEdits,
    selectServers: (signal: AbortSignal) => Promise<SharedMcpSelection> = () => Promise.resolve(SharedMcpSelection.none),
    answerSchema: JsonObject | null = null,
    requiresCompleteAnswer: boolean = false,
    leavesSecretFiles: boolean = false,
    confirmSending: (() => Promise<void>) | null = null,
    requiresSession: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(workingDirectory, Resources.workingDirectoryParameterName);
    ArgumentException.throwIfNullOrWhitespace(prompt, Resources.promptParameterName);
    if (requiresSession || !Object.isNull(resumeNativeSessionId))
      ArgumentException.throwIfNullOrWhitespace(resumeNativeSessionId, Resources.resumeNativeSessionIdParameterName);
    if (!Object.isNull(instructions))
      ArgumentException.throwIfNullOrWhitespace(instructions, Resources.instructionsParameterName);
    if (!Object.isNull(freshPrompt))
      ArgumentException.throwIfNullOrWhitespace(freshPrompt, Resources.freshPromptParameterName);
    if (!Object.isNull(resumeAt))
      ArgumentException.throwIfNullOrWhitespace(resumeAt, Resources.resumeAtParameterName);
    if (!Object.isNull(command))
      ArgumentException.throwIfNullOrWhitespace(command, Resources.commandParameterName);
    if (!Object.isNull(scratchDirectory))
      ArgumentException.throwIfNullOrWhitespace(scratchDirectory, Resources.scratchDirectoryParameterName);
    for (const directory of extraDirectories)
      ArgumentException.throwIfNullOrWhitespace(directory, Resources.extraDirectoriesParameterName);

    this.provider = provider;
    this.workingDirectory = workingDirectory;
    this.prompt = prompt;
    this.requested = requested;
    this.resumeNativeSessionId = resumeNativeSessionId;
    this.attachments = [...attachments];
    this.instructions = instructions;
    this.instructionsWithoutTools = instructionsWithoutTools;
    this.freshPrompt = freshPrompt;
    this.environment = { ...environment };
    this.compacts = compacts;
    this.tools = tools;
    this.sharedServers = [...sharedServers];
    this.resumeAt = resumeAt;
    this.senderAdopter = adoptSender;
    this.sharedValues = sharedValues;
    this.isolated = isolated;
    this.command = command;
    this.compactsWhenIdle = compactsWhenIdle;
    this.scratchDirectory = scratchDirectory;
    this.extraDirectories = [...extraDirectories];
    this.memory = memory;
    this.delegates = delegates;
    this.answerSchema = answerSchema;
    this.requiresCompleteAnswer = requiresCompleteAnswer;
    this.instructionEdits = instructionEdits;
    this.serverSelector = selectServers;
    this.leavesSecretFiles = leavesSecretFiles;
    this.confirmSending = confirmSending;
    this.requiresSession = requiresSession;
  }

  public static reading(provider: Provider | null, workingDirectory: string, prompt: string, requested: RequestedSettings,
    resumeNativeSessionId: string | null, freshPrompt: string, confirmSending: (() => Promise<void>) | null = null): TurnRequest {
    return new TurnRequest(provider, workingDirectory, prompt, requested, resumeNativeSessionId, [], null, freshPrompt, undefined, false, null, [], null,
      undefined, undefined, null, false, null, false, null, [], null, false, undefined, undefined, null, false, true, confirmSending);
  }

  public static answering(provider: Provider | null, workingDirectory: string, prompt: string, requested: RequestedSettings,
    confirmSending: (() => Promise<void>) | null = null): TurnRequest {
    return new TurnRequest(provider, workingDirectory, prompt, requested, null, [], null, null, undefined, false, null, [], null, undefined, undefined, null,
      true, null, false, null, [], null, false, undefined, undefined, null, true, true, confirmSending);
  }

  public adoptSender(token: string): boolean {
    return this.senderAdopter(token);
  }

  public selectServersAsync(signal: AbortSignal = AbortSignal.any([])): Promise<SharedMcpSelection> {
    return this.serverSelector(signal);
  }

  public withServers(selection: SharedMcpSelection): TurnRequest {
    return new TurnRequest(this.provider, this.workingDirectory, this.prompt, this.requested, this.resumeNativeSessionId, this.attachments, this.instructions,
      this.freshPrompt, this.environment, this.compacts, this.tools, selection.servers, this.resumeAt, this.senderAdopter, selection.values,
      this.instructionsWithoutTools, this.isolated, this.command, this.compactsWhenIdle, this.scratchDirectory, this.extraDirectories, this.memory,
      this.delegates, this.instructionEdits, this.serverSelector, this.answerSchema, this.requiresCompleteAnswer, this.leavesSecretFiles, this.confirmSending, this.requiresSession);
  }

  public withRequested(requested: RequestedSettings): TurnRequest {
    return new TurnRequest(this.provider, this.workingDirectory, this.prompt, requested, this.resumeNativeSessionId, this.attachments, this.instructions,
      this.freshPrompt, this.environment, this.compacts, this.tools, this.sharedServers, this.resumeAt, this.senderAdopter, this.sharedValues, this.instructionsWithoutTools,
      this.isolated, this.command, this.compactsWhenIdle, this.scratchDirectory, this.extraDirectories, this.memory, this.delegates,
      this.instructionEdits, this.serverSelector, this.answerSchema, this.requiresCompleteAnswer, this.leavesSecretFiles, this.confirmSending, this.requiresSession);
  }

  public continueIn(sessionId: string): TurnRequest {
    return new TurnRequest(this.provider, this.workingDirectory, Resources.continueAfterExit, this.requested, sessionId, [], this.instructions,
      null, this.environment, false, this.tools, this.sharedServers, null, this.senderAdopter, this.sharedValues, this.instructionsWithoutTools,
      this.isolated, null, this.compactsWhenIdle, this.scratchDirectory, this.extraDirectories, this.memory, this.delegates,
      this.instructionEdits, this.serverSelector, this.answerSchema, this.requiresCompleteAnswer, this.leavesSecretFiles, this.confirmSending, true);
  }

  public withoutSession(): TurnRequest {
    return new TurnRequest(this.provider, this.workingDirectory, this.freshPrompt ?? this.prompt, this.requested, null, this.attachments, this.instructions,
      this.freshPrompt, this.environment, this.compacts, this.tools, this.sharedServers, null, this.senderAdopter, this.sharedValues,
      this.instructionsWithoutTools, this.isolated, this.command, this.compactsWhenIdle, this.scratchDirectory, this.extraDirectories, this.memory,
      this.delegates, this.instructionEdits, this.serverSelector, this.answerSchema, this.requiresCompleteAnswer, this.leavesSecretFiles, this.confirmSending, this.requiresSession);
  }

  public withoutImages(): TurnRequest {
    const images = this.attachments.filter(t => t.isImage).map(t => JSON.stringify(t.name));
    if (images.length === 0)
      return this;
    return new TurnRequest(this.provider, this.workingDirectory, Resources.formatImagesLeftOut(this.prompt, images, this.instructionEdits), this.requested, this.resumeNativeSessionId,
      this.attachments.filter(t => !t.isImage), this.instructions, Object.isNull(this.freshPrompt) ? null : Resources.formatImagesLeftOut(this.freshPrompt, images, this.instructionEdits),
      this.environment, this.compacts, this.tools, this.sharedServers, this.resumeAt, this.senderAdopter, this.sharedValues, this.instructionsWithoutTools,
      this.isolated, this.command, this.compactsWhenIdle, this.scratchDirectory, this.extraDirectories, this.memory, this.delegates,
      this.instructionEdits, this.serverSelector, this.answerSchema, this.requiresCompleteAnswer, this.leavesSecretFiles, this.confirmSending, this.requiresSession);
  }
}
