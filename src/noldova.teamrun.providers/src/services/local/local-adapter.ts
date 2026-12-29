/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { CheckerReach,
  Resources as CoreResources, type ForkRequest, type IProviderAdapter, type ITimer, type ITurnListener, NodeTimer, type SessionCompaction, type SharedMcpRefusal,
  SignInCheck, TurnDetail, TurnOutcome, type TurnRequest, TurnResult,
  TurnStart } from "@noldova/teamrun.core";
import { AuthStatus, DetailKind, ForkedSession, InstructionKey, ObservedSettings, type Provider, ProviderContextWindows, ProviderKind, ProviderMode, ProviderModel, ProviderModelList,
  type SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

import type { ILeftoverSweep } from "../../interfaces/i-leftover-sweep.js";
import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import type { IProcessTree } from "../../interfaces/i-process-tree.js";
import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import type { LocalChatMessage } from "../../models/local-chat-message.js";
import { LocalEndpoint } from "../../models/local-endpoint.js";
import type { ProcessCommand } from "../../models/process-command.js";
import { ProviderAbilityTable } from "../../models/provider-ability-table.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";
import { LlamaServerProcess } from "./llama-server-process.js";
import { LocalCommands } from "./local-commands.js";
import { LocalMcpLaunch } from "./local-mcp-launch.js";
import { LocalMcpServers } from "./local-mcp-servers.js";
import type { LocalModel } from "./local-model.js";
import { LocalResources } from "./local-resources.js";
import { LocalSession } from "./local-session.js";
import { LocalSources } from "./local-sources.js";
import type { LocalThinking } from "./local-thinking.js";
import { LocalTurn } from "./local-turn.js";
import { ModelServer } from "./model-server.js";

export class LocalAdapter implements IProviderAdapter {
  public readonly descriptor: ProviderKind = new ProviderKind(LocalResources.kindId, LocalResources.displayName, true, false, null, null, false, null, false,
    null, false, null, ProviderAbilityTable.local, false, false, undefined, null, false, false, true, false, [], true);
  public readonly modes: readonly ProviderMode[] = [
    new ProviderMode(LocalResources.askMode, "Ask", "Asks before it changes a file or runs a command.", false, false, false, true),
    new ProviderMode(LocalResources.readOnlyMode, "Read only", "Reads files only; it can't change them or run commands.", false, true),
    new ProviderMode(LocalResources.planMode, Resources.claudePlanModeName, Resources.claudePlanModeDescription, false, true),
    new ProviderMode(LocalResources.allowAllMode, "Allow all", "Changes files and runs commands without asking.", true)];
  public readonly defaultMode: string | null = LocalResources.askMode;
  public readonly explorerMode: string = LocalResources.readOnlyMode;
  public readonly planMode: string = LocalResources.planMode;
  public readonly planExitKind: string = LocalResources.submitPlan;
  public readonly takesTeamRunTools: boolean = true;
  public readonly hasSlowSummaries: boolean = true;
  private readonly sources: LocalSources;
  private readonly shared: LocalMcpServers;
  private readonly commands: LocalCommands;
  private readonly turns: Map<string, LocalTurn> = new Map<string, LocalTurn>();
  private readonly running: Map<string, Promise<TurnResult>> = new Map<string, Promise<TurnResult>>();
  private readonly fileThinkings: Map<string, LocalThinking> = new Map<string, LocalThinking>();
  private readonly imagesUnseen: Set<string> = new Set<string>();
  private server: LlamaServerProcess | null = null;
  private starting: Promise<LlamaServerProcess> | null = null;
  private using: number = 0;
  private drained: (() => void)[] = [];

  public constructor(environment: NodeJS.ProcessEnv, starter: IProcessStarter, clientInfo: AppServerClientInfo, platform: string = process.platform,
    serverCommand: ProcessCommand | null = null, startTimeout: number = LocalResources.startTimeout,
    commandTimeout: number = LocalResources.commandTimeout, connectTimeout: number = LocalResources.mcpConnectTimeout,
    timer: ITimer = new NodeTimer(), idleLimit: number = Resources.idleLimit, tree: (IProcessTree & ILeftoverSweep) | null = null) {
    this.sources = new LocalSources(environment, starter, platform, serverCommand, startTimeout, commandTimeout, timer, tree);
    this.shared = new LocalMcpServers(this.sources, clientInfo, connectTimeout, timer, idleLimit);
    this.commands = new LocalCommands(this.sources, this.runTurn.bind(this));
    process.once("exit", () => {
      void this.stopServerAsync();
    });
  }

  public checkSignIn(provider: Provider): Promise<SignInCheck> {
    if (Object.isNull(provider.serverAddress))
      return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, null, null));
    return ModelServer.checkAsync(provider.serverAddress);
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
    const models = listed.map((t, index) => {
      const thinking = this.thinkingOf(t);
      return new ProviderModel(t.id, t.name, t.description, thinking.levels, index === 0, null, t.facts.images, thinking.recommended, thinking.names, [], null,
        LocalAdapter.windowsOf(t), null, thinking.initial);
    });
    return new ProviderModelList(models, true, models.length === 0, null, false, this.modes, this.defaultMode);
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const sessionId = Object.isNull(request.resumeNativeSessionId) ? randomUUID() : request.resumeNativeSessionId;
    const running = this.runSessionAsync(request, listener, signal, sessionId);
    this.running.set(sessionId, running);
    try {
      return await running;
    }
    finally {
      this.running.delete(sessionId);
      this.turns.delete(sessionId);
      this.commands.endTurn(sessionId, signal.aborted);
    }
  }

  public async compactSessionAsync(compaction: SessionCompaction, signal: AbortSignal): Promise<void> {
    const running = this.running.get(compaction.nativeSessionId);
    if (!Object.isUndefined(running))
      await running;
    signal.throwIfAborted();
    const file = join(this.sessionsFolder(compaction.provider), `${compaction.nativeSessionId}.json`);
    LocalSession.compact(file, compaction.summary, compaction.keptTokens, CoreResources.formatInstruction(InstructionKey.LocalSummary, compaction.instructionEdits));
  }

  private async runSessionAsync(request: TurnRequest, listener: ITurnListener, signal: AbortSignal, sessionId: string): Promise<TurnResult> {
    const file = join(this.sessionsFolder(request.provider), `${sessionId}.json`);
    const wanted = request.requested.effort ?? (request.isolated ? LocalResources.thinkingOff : null);
    let observed = new ObservedSettings(LocalResources.kindId, request.requested.model, wanted, null);
    let leased = false;
    let begun: LocalTurn | null = null;
    try {
      const model = await this.sources.findAsync(Object.isNull(request.provider) ? null : request.provider.serverAddress, request.requested.model, signal);
      const window = LocalAdapter.windowOf(model, request.requested.contextWindow);
      observed = LocalAdapter.observedOf(model, this.thinkingOf(model), wanted);
      const saved = Object.isNull(request.resumeNativeSessionId) ? null : LocalSession.open(file);
      const lostReason = Object.isNull(saved) ? null : saved.lostReason;
      const earlier = Object.isNull(saved) || !Object.isNull(lostReason) ? null : saved.history;
      if (!Object.isNull(lostReason) && Object.isNull(request.freshPrompt) && request.prompt === LocalResources.commandsEnded) {
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.formatWakeWaits(lostReason), null, null));
        return new TurnResult(TurnOutcome.Completed, sessionId, observed, null, null, null, null, null, false);
      }
      if (!Object.isNull(lostReason))
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatResumeFailed(lostReason), Resources.resumeNotePayload, null));
      await listener.onStartedAsync(new TurnStart(sessionId, !Object.isNull(earlier)));
      await listener.onObservedAsync(observed);
      const shared = await this.shared.openAsync(sessionId, request, listener, signal);
      const endpoint = await this.endpointOf(model, request.requested.contextWindow, listener, signal);
      leased = Object.isNull(model.address);
      const thinking = this.thinkingOf(model);
      const run = LocalAdapter.observedOf(model, thinking, wanted);
      if (run.effort !== observed.effort) {
        observed = run;
        await listener.onObservedAsync(observed);
      }
      const sees = Object.isNull(model.address) ? !Object.isNull(this.server) && this.server.vision : model.facts.images;
      await this.noteUnseenImagesAsync(sessionId, sees, earlier ?? [], listener);
      const commands = this.commands.beginTurn(sessionId, request, listener);
      const turn = new LocalTurn(request, listener, signal, model, endpoint, sees, window,
        thinking.requestOf(model.remoteId, thinking.settle(wanted)), this.sources, file, shared,
        async stop => {
          return await this.shared.openAsync(sessionId, request.withServers(await request.selectServersAsync(stop)), listener, stop);
        }, commands);
      begun = turn;
      this.turns.set(sessionId, turn);
      await turn.runAsync(earlier);
      return new TurnResult(signal.aborted ? TurnOutcome.Interrupted : TurnOutcome.Completed, sessionId, observed, null, turn.id);
    }
    catch (error) {
      const isSent = begun?.isSaved === true;
      return signal.aborted ? new TurnResult(TurnOutcome.Interrupted, sessionId, observed, null, null, null, null, null, isSent)
        : new TurnResult(TurnOutcome.Failed, sessionId, observed, FailureDescriber.describe(error), null, null, null, null, isSent);
    }
    finally {
      this.shared.rest(sessionId);
      if (leased)
        this.release();
    }
  }

  private async noteUnseenImagesAsync(sessionId: string, sees: boolean, earlier: readonly LocalChatMessage[], listener: ITurnListener): Promise<void> {
    if (sees) {
      this.imagesUnseen.delete(sessionId);
      return;
    }
    if (this.imagesUnseen.has(sessionId) || !earlier.some(t => t.imageCount > 0))
      return;
    this.imagesUnseen.add(sessionId);
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.earlierImagesUnseen, null, null));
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

  public askIsolated(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null> {
    return this.runTurn(request, listener, signal);
  }

  public checkerReachAsync(): Promise<CheckerReach> {
    return Promise.resolve(CheckerReach.Material);
  }

  public plansFirst(nativeSessionIds: readonly string[]): Promise<readonly string[]> {
    for (const sessionId of nativeSessionIds)
      this.turns.get(sessionId)?.planFirst();
    return Promise.resolve(nativeSessionIds.filter(t => this.running.has(t) && !this.turns.has(t)));
  }

  public forkSession(request: ForkRequest): Promise<ForkedSession> {
    const folder = this.sessionsFolder(request.provider);
    const id = randomUUID();
    LocalSession.fork(join(folder, `${request.nativeSessionId}.json`), join(folder, `${id}.json`), request.lastTurnId);
    return Promise.resolve(new ForkedSession(LocalResources.kindId, Object.isNull(request.provider) ? null : request.provider.id, id));
  }

  public sharedServerUnavailable(server: SharedMcpServerDefinition): SharedMcpRefusal | null {
    return LocalMcpLaunch.shared.refusalOf(server, this.descriptor.displayName);
  }

  public savedSecretsUnavailable(): SharedMcpRefusal | null {
    return null;
  }

  public leaveSessionsAsync(nativeSessionIds: readonly string[]): Promise<void> {
    return this.shared.closeAsync(nativeSessionIds);
  }

  public async closeSessions(nativeSessionIds: readonly string[]): Promise<void> {
    for (const sessionId of nativeSessionIds)
      this.imagesUnseen.delete(sessionId);
    await Promise.all([this.shared.closeAsync(nativeSessionIds), this.commands.closeAsync(nativeSessionIds)]);
  }

  public async shutdown(): Promise<void> {
    await Promise.all([this.stopServerAsync(), this.shared.closeAllAsync(), this.commands.closeAllAsync()]);
  }

  private stopServerAsync(): Promise<void> {
    const server = this.server;
    this.server = null;
    return Object.isNull(server) ? Promise.resolve() : server.stopAsync();
  }

  private thinkingOf(model: LocalModel): LocalThinking {
    return this.fileThinkings.get(model.file) ?? model.facts.thinking;
  }

  private static observedOf(model: LocalModel, thinking: LocalThinking, wanted: string | null): ObservedSettings {
    return new ObservedSettings(LocalResources.kindId, model.id, thinking.settle(wanted) ?? thinking.recommended, null);
  }

  private static windowsOf(model: LocalModel): ProviderContextWindows {
    const length = model.facts.contextLength;
    if (Object.isNull(length))
      return new ProviderContextWindows([], LocalResources.smallestWindow, null, false);
    if (!Object.isNull(model.address) || length <= LocalResources.smallestWindow)
      return new ProviderContextWindows([length], length, length, true);
    return new ProviderContextWindows(LocalResources.windowPresets.filter(t => t < length).concat([length]), LocalResources.smallestWindow, length, true);
  }

  private static windowOf(model: LocalModel, chosen: number | null): number | null {
    if (Object.isNull(model.address))
      return LocalAdapter.managedWindowOf(model, chosen);
    return model.facts.contextLength ?? chosen;
  }

  private static managedWindowOf(model: LocalModel, chosen: number | null): number {
    if (!Object.isNull(chosen))
      return chosen;
    const length = model.facts.contextLength;
    return Object.isNull(length) ? LocalResources.contextSize : Math.min(length, LocalResources.contextSize);
  }

  private async endpointOf(model: LocalModel, chosen: number | null, listener: ITurnListener, signal: AbortSignal): Promise<LocalEndpoint> {
    if (!Object.isNull(model.address))
      return new LocalEndpoint(model.address, null);
    const file = model.file;
    const size = LocalAdapter.managedWindowOf(model, chosen);
    let isTold = false;
    for (;;) {
      signal.throwIfAborted();
      if (!Object.isNull(this.starting))
        await Promise.race([this.starting.catch(LocalAdapter.nothing), once(signal, LocalResources.abortEvent)]);
      signal.throwIfAborted();
      const server = this.server;
      if (!Object.isNull(server) && server.isRunning && server.file === file && server.contextSize === size) {
        this.using += 1;
        return server.endpoint;
      }
      if (this.using > 0) {
        if (!isTold) {
          isTold = true;
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.serverTaken, null, null));
          continue;
        }
        await Promise.race([new Promise<void>(resume => this.drained.push(resume)), once(signal, LocalResources.abortEvent)]);
        continue;
      }
      if (Object.isNull(this.starting))
        break;
    }
    const starting = this.restartServerAsync(file, model.projector, size, signal);
    this.starting = starting;
    try {
      this.server = await starting;
      this.fileThinkings.set(file, this.server.thinking);
      this.using += 1;
      return this.server.endpoint;
    }
    finally {
      this.starting = null;
    }
  }

  private async restartServerAsync(file: string, projector: string | null, size: number, signal: AbortSignal): Promise<LlamaServerProcess> {
    await this.stopServerAsync();
    return await LlamaServerProcess.startAsync(this.sources, file, projector, size, signal);
  }

  private static nothing(): null {
    return null;
  }

  private sessionsFolder(provider: Provider | null): string {
    const root = Object.isNull(provider) || Object.isNull(provider.profileDir) ? this.sources.folder : provider.profileDir;
    const folder = join(root, LocalResources.sessionsFolderName);
    mkdirSync(folder, { recursive: true });
    return folder;
  }
}
