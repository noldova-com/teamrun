/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

import type { CanUseTool, EffortLevel, McpServerConfig, McpServerStatus, Options, PermissionMode, SDKUserMessage }
  from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { CheckerReach,
  Resources as CoreResources, type ForkRequest, type ILog, type IProviderAdapter, type IProviderApiKeys, type IProviderKindInstallation,
  type ISecretWait, type ITimer, type ITurnListener, NodeTimer, PlanReading, ProfileSearch, SessionCarry, SharedMcpFailure, SharedMcpFailureKind,
  SharedMcpRefusal, SignInCheck,
  TimeoutException, TurnDetail, type TurnReminder, type TurnRequest, TurnOutcome, TurnResult, type TurnTools } from "@noldova/teamrun.core";
import { ApiKeyVendor, RoleApplication, AuthStatus, DetailKind, ForkedSession, ObservedSettings, type OwnMcpServer, type Provider, ProviderKind,
  ProfileFolderPath, ProviderContextWindows, ProviderIdentity, ProviderModel, ProviderProfile, type ProviderMode, ProviderModelList, type ProviderSignInCommand,
  ProviderSpeed, RequestedSettings, Resources as ProtocolResources, type SharedMcpServerDefinition }
  from "@noldova/teamrun.protocol";

import { ExecutableNotFoundException } from "../../exceptions/executable-not-found.exception.js";
import { ProviderStoppedException } from "../../exceptions/provider-stopped.exception.js";
import { SignOutException } from "../../exceptions/sign-out.exception.js";
import { ToolsUnavailableException } from "../../exceptions/tools-unavailable.exception.js";
import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import type { IClaudeQueryFactory } from "../../interfaces/i-claude-query-factory.js";
import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ClaudeRun } from "../../models/claude-run.js";
import { ClaudeVersion } from "../../models/claude-version.js";
import { CommandSource } from "../../models/command-source.js";
import { ClaudeLaunch } from "../../models/claude-launch.js";
import { LaunchReach } from "../../models/launch-reach.js";
import type { ProcessCommand } from "../../models/process-command.js";
import { ProcessOrigin } from "../../models/process-origin.js";
import { ProviderAbilityTable } from "../../models/provider-ability-table.js";
import type { ProviderTimings } from "../../models/provider-timings.js";
import { Resources } from "../../resources.js";
import { AcpCommands } from "../acp/acp-commands.js";
import type { ExecutableVersionReader } from "../executables/executable-version.reader.js";
import { JsonlTail } from "../jsonl-tail.js";
import { ScratchFolder } from "../scratch-folder.js";
import { SessionFileCarry } from "../session-file-carry.js";
import { SessionLoss } from "../session-loss.js";
import { TerminalSignIn } from "../terminal-sign-in.js";
import { UsualFolder } from "../usual-folder.js";
import { SharedMcpLaunch } from "../mcp/shared-mcp-launch.js";
import { ReadOnlyMcpTools } from "../mcp/read-only-mcp-tools.js";
import { ServedToolNames } from "../mcp/served-tool-names.js";
import type { CommandRunner } from "../process/command-runner.js";
import { ModelServer } from "../local/model-server.js";
import type { ServedModel } from "../local/served-model.js";
import { ToolThinking } from "../local/tool-thinking.js";
import { ClaudeEnvironment } from "./claude-environment.js";
import { ClaudeCutTasks } from "./claude-cut-tasks.js";
import { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudeHiddenListener } from "./claude-hidden-listener.js";
import { ApiKeyCommand } from "../keys/api-key-command.js";
import { ClaudeKeyHandoffs } from "./claude-key-handoffs.js";
import { ApiKeyServer } from "../keys/api-key-server.js";
import { ClaudeMcpServers } from "./claude-mcp-servers.js";
import { ClaudeMemoryFolder } from "./claude-memory-folder.js";
import { ClaudeSignInReader } from "./claude-sign-in.reader.js";
import { DeltaStream } from "../delta-stream.js";
import { ClaudeChat } from "./claude-chat.js";
import { ClaudeCheckGate } from "./claude-check-gate.js";
import { ClaudeCompactionReader } from "./claude-compaction.reader.js";
import { ClaudeModelRows } from "./claude-model-rows.js";
import { ClaudeModes } from "./claude-modes.js";
import { ClaudeSessionFile } from "./claude-session-file.js";
import { ClaudeStopWait } from "./claude-stop-wait.js";
import { ClaudePlan } from "./claude-plan.js";
import { ClaudeTasks } from "./claude-tasks.js";
import { ClaudeToolServer } from "./claude-tool-server.js";
import { ClaudeTurn } from "./claude-turn.js";
import { ClaudeProjectSetup } from "./claude-project-setup.js";
import { ClaudePrompt } from "./claude-prompt.js";
import { ClaudeUsageReader } from "./claude-usage.reader.js";

export class ClaudeAdapter implements IProviderAdapter {
  private static readonly launch: SharedMcpLaunch = new SharedMcpLaunch();
  private static readonly speeds: readonly ProviderSpeed[] = [new ProviderSpeed(Resources.claudeStandardSpeed, Resources.claudeStandardSpeedName),
    new ProviderSpeed(Resources.claudeFastSpeed, Resources.claudeFastSpeedName)];
  public readSpeedCatalogAsync: ((provider: Provider, read: () => Promise<ProviderModelList>) => Promise<ProviderModelList>) | null = null;
  public readonly takesTeamRunTools: boolean = true;
  public readonly answersPersonByTool: boolean = true;
  public readonly takesNotes: boolean = true;
  public readonly profileSearch: ProfileSearch;
  public readonly modes: readonly ProviderMode[] = ClaudeModes.all;
  public readonly defaultMode: string = Resources.acceptEditsPermissionMode;
  public readonly explorerMode: string = Resources.planPermissionMode;
  public readonly planMode: string = Resources.planPermissionMode;
  public readonly planExitKind: string = Resources.claudeExitPlanModeTool;
  private readonly commands: CommandSource;
  private readonly baseEnvironment: NodeJS.ProcessEnv;
  private kind: ProviderKind;
  private readonly homeDirectory: string;
  private readonly appVersion: string;
  private readonly queryFactory: IClaudeQueryFactory;
  private readonly runner: CommandRunner;
  private readonly versionReader: ExecutableVersionReader;
  private readonly timings: ProviderTimings;
  private readonly timer: ITimer;
  private readonly idleTimer: ITimer;
  private readonly diagnostics: ClaudeDiagnostics;
  private readonly keys: ClaudeKeyHandoffs;
  private readonly platform: string;
  private readonly readStepLimit: () => number | null;
  private readonly versions: Map<string, string> = new Map();
  private readonly checks: Set<AbortController> = new Set();
  private readonly apiKeys: IProviderApiKeys | null;
  private readonly signInReader: ClaudeSignInReader = new ClaudeSignInReader();
  private readonly runs: Set<ClaudeRun> = new Set();
  private readonly chats: Set<ClaudeChat> = new Set();
  private readonly chatProviders: WeakMap<ClaudeChat, string | null> = new WeakMap();
  private readonly unplacedMemory: WeakSet<ClaudeChat> = new WeakSet();
  private readonly untrustedChats: WeakSet<ClaudeChat> = new WeakSet();
  private readonly untrustedSessions: Set<string> = new Set();
  private readonly reportedEfforts: Map<string, string> = new Map();
  private readonly reportedWindows: Map<string, number> = new Map();
  private readonly listed: Map<string | null, readonly ProviderModel[]> = new Map();
  private readonly plans: Map<string, ClaudePlan> = new Map();
  private readonly sessionsWithoutChat: Set<string> = new Set();
  private readonly cutTasks: ClaudeCutTasks = new ClaudeCutTasks();
  private readonly opening: Map<string, Promise<void>> = new Map();
  private shutdowns: number = 0;

  public readonly installation?: IProviderKindInstallation;

  public constructor(
    command: ProcessCommand | null,
    baseEnvironment: NodeJS.ProcessEnv,
    appVersion: string,
    queryFactory: IClaudeQueryFactory,
    runner: CommandRunner,
    versionReader: ExecutableVersionReader,
    timings: ProviderTimings,
    timer: ITimer = new NodeTimer(),
    locate: () => ProcessCommand | null = CommandSource.none,
    installation: IProviderKindInstallation | null = null,
    homeDirectory: string = homedir(),
    log: ILog | null = null,
    idleTimer: ITimer = new NodeTimer(),
    apiKeys: IProviderApiKeys | null = null,
    keyFolder: string = join(tmpdir(), `${Resources.claudeKeyProcessFolderPrefix}${process.pid}`),
    platform: string = process.platform,
    readStepLimit: () => number | null = () => Resources.claudeStepLimit) {
    this.readStepLimit = readStepLimit;
    this.diagnostics = ClaudeDiagnostics.of(log);
    this.idleTimer = idleTimer;
    this.keys = new ClaudeKeyHandoffs(apiKeys, keyFolder, platform, new ApiKeyServer(keyFolder), new ApiKeyCommand(platform),
      ClaudeKeyHandoffs.readPolicyAsync, this.diagnostics);
    this.platform = platform;
    this.apiKeys = apiKeys;
    this.kind = ClaudeAdapter.kindOf(UsualFolder.of(baseEnvironment, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, homeDirectory));
    this.profileSearch = new ProfileSearch(UsualFolder.places(baseEnvironment, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, homeDirectory),
      Resources.claudeProfileEntries);
    this.commands = new CommandSource(command, locate);
    if (!Object.isNull(installation))
      this.installation = installation;
    this.baseEnvironment = baseEnvironment;
    this.homeDirectory = homeDirectory;
    this.appVersion = appVersion;
    this.queryFactory = queryFactory;
    this.runner = runner;
    this.versionReader = versionReader;
    this.timings = timings;
    this.timer = timer;
  }

  public get descriptor(): ProviderKind {
    return this.kind;
  }

  public get activeRunCount(): number {
    return this.runs.size + this.chats.size;
  }

  public async refreshDescriptorAsync(): Promise<void> {
    const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    this.kind = ClaudeAdapter.kindOf(UsualFolder.of(passed, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, this.homeDirectory));
  }

  public async readSignInCommand(_provider: Provider): Promise<ProviderSignInCommand | null> {
    return TerminalSignIn.of(this.commands.current, Resources.claudeSignInCommand, await this.runner.readEnvironmentAsync(this.baseEnvironment));
  }

  public checkSignIn(provider: Provider): Promise<SignInCheck> {
    return Object.isNull(provider.serverAddress) ? this.check(provider, {}) : this.checkServer(provider.serverAddress);
  }

  public async checkFoundSignIn(provider: Provider): Promise<SignInCheck> {
    if (!Object.isNull(provider.serverAddress))
      return this.checkServer(provider.serverAddress);
    const check = await this.check(provider, { [Resources.claudeNonessentialTrafficVariable]: Resources.enabledValue });
    return new SignInCheck(check.authStatus, null, check.harnessVersion, check.error);
  }

  private checkServer(address: string): Promise<SignInCheck> {
    return Object.isNull(this.commands.current) ? Promise.resolve(new SignInCheck(AuthStatus.Error, null, null, Resources.claudeNotFound))
      : ModelServer.checkAsync(address);
  }

  private async check(provider: Provider, quiet: NodeJS.ProcessEnv): Promise<SignInCheck> {
    const command = this.commands.current;
    if (Object.isNull(command))
      return new SignInCheck(AuthStatus.Error, null, null, Resources.claudeNotFound);

    const stopped = new AbortController();
    this.checks.add(stopped);
    try {
      return await this.checkUntilStopped(command, provider, quiet, stopped.signal);
    }
    finally {
      this.checks.delete(stopped);
    }
  }

  private async checkUntilStopped(command: ProcessCommand, provider: Provider, quiet: NodeJS.ProcessEnv, stopped: AbortSignal): Promise<SignInCheck> {
    mkdirSync(provider.profileDir, { recursive: true });
    const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    const environment = { ...ClaudeEnvironment.build(passed, this.ownFolderOf(passed, provider.profileDir), this.appVersion), ...quiet };
    const own = command.withOrigin(this.originOf(provider));
    const stamp = this.versionReader.readStamp(own);
    const version = await this.versionReader.read(own, environment);
    const usable = this.keepKeyedVersion(provider, own, stamp, version);
    let handoff: ClaudeKeyHandoff;
    try {
      handoff = await this.confirmAsync(provider, own, stamp, await this.keys.handOffAsync(provider, usable, environment), environment);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, this.versionOf(own, stamp, version), this.diagnostics.describe(error));
    }
    try {
      if (stopped.aborted)
        return new SignInCheck(AuthStatus.Error, null, this.versionOf(own, stamp, version), this.stoppedForShutdown().message);
      const status = own.withArguments(...ClaudeAdapter.keyArgumentsOf(handoff), Resources.authArgument, Resources.statusArgument, Resources.jsonArgument)
        .withSecret(handoff.secret);
      const check = await this.readStatusAsync(status, { ...environment, ...handoff.environment }, version, stopped);
      return this.hiddenCheck(check, this.versionOf(own, stamp, version));
    }
    finally {
      await this.keys.revokeAsync(handoff);
    }
  }

  private async readStatusAsync(status: ProcessCommand, environment: NodeJS.ProcessEnv, version: string | null, stopped: AbortSignal): Promise<SignInCheck> {
    try {
      const result = await this.runner.run(status, environment, this.timings.signInCheckTimeout, stopped);
      return this.signInReader.read(this.diagnostics.hide(result.output), version);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, version, this.diagnostics.describe(error));
    }
  }

  public listModels(provider: Provider | null, _refresh: boolean = false, workingDirectory: string | null = null,
    wait: ISecretWait | null = null): Promise<ProviderModelList> {
    if (!Object.isNull(provider) && !Object.isNull(provider.serverAddress))
      return ModelServer.listAsync(provider.serverAddress, ClaudeModes.all, Resources.acceptEditsPermissionMode, ToolThinking.claude);
    return this.control(provider, Resources.modelDiscoveryTimedOut, async (query, timeout) => {
      const signedIn = query.accountInfo().then(t => this.signInReader.signedIn(t), () => null);
      const models = await Promise.race([query.supportedModels(), timeout]);
      const clean = models.filter(t => this.diagnostics.isClean(t.value)
        && (Object.isUndefined(t.resolvedModel) || this.diagnostics.isClean(t.resolvedModel)));
      const isSignedIn = await Promise.race([signedIn, timeout]).catch(() => null);
      const isOpen = isSignedIn === false && !Object.isNull(workingDirectory) && await this.signInReader.folderMaySignInAsync(workingDirectory);
      const list = new ProviderModelList(ClaudeModelRows.of(clean).map(({ id, name, info: t, resolvedModel, movingIds }) => {
        const levels = t.supportedEffortLevels ?? (t.supportsEffort === false ? [] : null);
        const reported = this.reportedEfforts.get(ClaudeAdapter.effortKey(provider, t.resolvedModel ?? t.value)) ?? null;
        return new ProviderModel(id, this.diagnostics.hide(name), this.diagnostics.hide(t.description), levels,
          id === Resources.claudeDefaultModel, resolvedModel, null,
          !Object.isNull(reported) && (levels ?? []).includes(reported as EffortLevel) ? reported : null, {},
          t.supportsFastMode === true ? ClaudeAdapter.speeds : [], t.supportsFastMode === true ? Resources.claudeStandardSpeed : null,
          ClaudeAdapter.windowsOf(this.reportedWindows.get(ClaudeAdapter.effortKey(provider, t.resolvedModel ?? t.value)) ?? null), null, null, {}, movingIds);
      }),
        isOpen ? null : isSignedIn, false, null, false, ClaudeModes.all, Resources.acceptEditsPermissionMode);
      this.listed.set(provider?.id ?? null, list.models);
      return list;
    }, wait);
  }

  public async listOwnMcpServers(provider: Provider | null): Promise<readonly OwnMcpServer[]> {
    return await ClaudeMcpServers.listInAsync(this.configFileOf(provider, await this.runner.readEnvironmentAsync(this.baseEnvironment)));
  }

  public async readPlanUsage(provider: Provider | null): Promise<PlanReading | null> {
    if (!Object.isNull(provider) && !Object.isNull(provider.serverAddress))
      return null;
    try {
      const windows = await this.control(provider, Resources.planUsageTimedOut, async (query, timeout) => ClaudeUsageReader.readPlan(
        await Promise.race([query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }), timeout])));
      return Object.isNull(windows) ? null : new PlanReading(windows);
    }
    catch {
      return null;
    }
  }

  private async control<T>(provider: Provider | null, timedOut: string, read: (query: IClaudeQuery, timeout: Promise<never>) => Promise<T>,
    wait: ISecretWait | null = null): Promise<T> {
    const command = this.commands.current;
    if (Object.isNull(command))
      throw new ExecutableNotFoundException(Resources.claudeNotFound);
    const abort = new AbortController();
    const shutdowns = this.shutdowns;
    const passed = await this.readBeforeStartAsync(shutdowns);
    const environment = ClaudeEnvironment.build(passed, this.ownFolderOf(passed, provider?.profileDir ?? null), this.appVersion);
    let handoff = ClaudeKeyHandoff.none;
    let run: ClaudeRun | null = null;
    const ended = new AbortController();
    try {
      handoff = await this.handOffCurrentAsync(provider, command, environment, wait);
      if (shutdowns !== this.shutdowns)
        throw this.stoppedForShutdown();
      const query = this.queryFactory.start(ClaudeAdapter.emptyPrompt(), {
        pathToClaudeCodeExecutable: command.executable,
        env: { ...environment, ...handoff.environment },
        ...handoff.isKeyed ? { settings: handoff.flagSettings } : {},
        settingSources: [], strictMcpConfig: true, mcpServers: {}, plugins: [], tools: [], persistSession: false, abortController: abort
      }, this.originOf(provider), handoff.secret);
      run = new ClaudeRun(query, abort, this.timings.interruptTimeout);
      this.runs.add(run);
      const timeout = new Promise<never>((_resolve, reject) => {
        this.timer.delayAsync(this.timings.requestTimeout, ended.signal).then(() => reject(new TimeoutException(timedOut)), () => undefined);
      });
      return await read(query, timeout);
    }
    catch (error) {
      throw this.diagnostics.hiddenFailure(error);
    }
    finally {
      ended.abort();
      if (!Object.isNull(run)) {
        this.runs.delete(run);
        run.close();
      }
      await this.keys.revokeAsync(handoff);
    }
  }

  private static async *emptyPrompt(): AsyncGenerator<SDKUserMessage> {}


  private static async answerNothingToCompactAsync(listener: ITurnListener, observed: ObservedSettings): Promise<TurnResult> {
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, CoreResources.nothingToCompact, null, null));
    return new TurnResult(TurnOutcome.Completed, null, observed, null);
  }

  public signIn(_provider: Provider, _signal: AbortSignal): Promise<void> {
    return Promise.reject(new InvalidOperationException(Resources.signInNotSupported));
  }

  public async signOut(provider: Provider): Promise<void> {
    const command = this.commands.current;
    if (Object.isNull(command))
      throw new ExecutableNotFoundException(Resources.claudeNotFound);

    const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    const environment = ClaudeEnvironment.build(passed, this.ownFolderOf(passed, provider.profileDir), this.appVersion);
    const logout = command.withOrigin(this.originOf(provider)).withArguments(Resources.authArgument, Resources.logoutArgument);
    const result = await this.runner.run(logout, environment, this.timings.signInCheckTimeout);
    if (result.timedOut)
      throw new TimeoutException(Resources.formatClaudeSignOutTimedOut(this.timings.signInCheckTimeout));
    if (!result.succeeded)
      throw new SignOutException(Resources.formatClaudeSignOutFailed(String.isNullOrWhitespace(result.output) ? null : this.diagnostics.hide(result.output)));
    for (const chat of [...this.chats].filter(t => this.chatProviders.get(t) === provider.id)) {
      if (chat.isBusy) {
        chat.retire(Resources.claudeSignOutCause);
        continue;
      }
      this.chats.delete(chat);
      void this.cutTasks.endAsync(chat, Resources.claudeEndedForSignOut);
    }
  }

  public sharedServerUnavailable(server: SharedMcpServerDefinition): SharedMcpRefusal | null {
    const withheld = server.referencedVariables.find(t => ClaudeEnvironment.withholds(t));
    return ClaudeAdapter.launch.refusalOf(server, this.descriptor.displayName)
      ?? (Object.isUndefined(withheld) ? null : new SharedMcpRefusal(Resources.formatSharedMcpVariableWithheld(this.descriptor.displayName, withheld),
        Resources.formatSharedMcpVariableWithheldShort(withheld)));
  }

  public savedSecretsUnavailable(server: SharedMcpServerDefinition): SharedMcpRefusal | null {
    return Object.isNull(server.command)
      ? new SharedMcpRefusal(Resources.formatSavedSecretsStdioOnly(this.descriptor.displayName), Resources.savedSecretsStdioOnlyShort)
      : null;
  }

  public async askIsolated(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null> {
    const command = this.commands.current;
    if (!request.isolated || Object.isNull(command))
      return null;
    const stamp = this.versionReader.readStamp(command);
    const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    const environment = ClaudeEnvironment.build(passed, this.ownFolderOf(passed, request.provider?.profileDir ?? null), this.appVersion);
    const version = await this.versionReader.read(command, environment, signal);
    if (Object.isNull(stamp) || this.commands.current !== command || this.versionReader.readStamp(command) !== stamp
      || Object.isNull(version) || !ClaudeVersion.isAtLeast(version, Resources.claudeIsolatedVersion))
      return null;
    return this.runTurn(request, listener, signal);
  }

  public async checkerReachAsync(): Promise<CheckerReach> {
    const command = this.commands.current;
    if (Object.isNull(command) || !Resources.claudeCheckingPlatforms.includes(this.platform))
      return CheckerReach.None;
    const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    const version = await this.steadyVersionAsync(command, ClaudeEnvironment.build(passed, this.ownFolderOf(passed, null), this.appVersion));
    return !Object.isNull(version) && ClaudeVersion.isAtLeast(version, Resources.claudeCheckingVersion) ? CheckerReach.Folder : CheckerReach.None;
  }

  public async runTurn(asked: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    let result: TurnResult;
    try {
      result = await this.runShownTurn(asked, new ClaudeHiddenListener(listener, this.diagnostics), signal);
    }
    catch (error) {
      throw this.diagnostics.hiddenFailure(error);
    }
    return this.diagnostics.hideResult(result);
  }

  private async runShownTurn(asked: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const shutdowns = this.shutdowns;
    const command = this.commands.current;
    if (Object.isNull(command))
      return ClaudeAdapter.fail(Resources.claudeNotFound);

    const listed = await this.withListedSpeed(asked, signal);
    if (Object.isNull(listed))
      return ClaudeAdapter.stoppedResult();
    let served: ServedModel | null;
    try {
      served = await ModelServer.servedAsync(listed, ToolThinking.claude, signal);
    }
    catch (error) {
      return signal.aborted ? ClaudeAdapter.stoppedResult()
        : ClaudeAdapter.fail(this.diagnostics.describe(error));
    }
    const request = Object.isNull(served) ? listed : ModelServer.withServed(listed, served);

    const effort = request.requested.effort as EffortLevel | null;

    const profileDir = Object.isNull(request.provider) ? null : request.provider.profileDir;
    if (!Object.isNull(profileDir))
      mkdirSync(profileDir, { recursive: true });

    const resume = request.resumeNativeSessionId;
    if (!Object.isNull(resume))
      await this.opening.get(resume);
    if (request.compacts && Object.isNull(resume))
      return await ClaudeAdapter.answerNothingToCompactAsync(listener, new ObservedSettings(Resources.claudeKindId, null, null, null));
    const prompt = request.compacts ? CoreResources.compactCommand : request.prompt;
    let turn: ClaudeTurn;
    let reason: string;
    for (let isTried = false; ; isTried = true) {
      turn = await this.runQuery(command, request, served, resume, prompt, effort, profileDir, listener, signal, shutdowns);
      if (!isTried && !Object.isNull(resume) && turn.outcome === TurnOutcome.Failed && await turn.canSendAfterWakeAsync(signal) && shutdowns === this.shutdowns)
        continue;
      if (Object.isNull(resume) || turn.hasStarted || turn.outcome !== TurnOutcome.Failed || signal.aborted || shutdowns !== this.shutdowns)
        return this.remember(request, turn);
      if (request.requiresSession) {
        const failed = turn.toResult();
        return TurnResult.ofUnopenedSession(resume, failed.observed, String(failed.error), failed.action, failed.limit);
      }
      if (turn.isAccountRefused) {
        reason = Resources.claudeAccountRefused;
        break;
      }
      reason = String(turn.error);
      if (SessionLoss.isSaidIn(ClaudeAdapter.withoutStderr(reason), resume) && await SessionLoss.canBeJudgedInAsync(request.workingDirectory))
        break;
      if (isTried) {
        const failed = turn.toResult();
        return TurnResult.ofUnopenedSession(resume, failed.observed, reason, failed.action, failed.limit);
      }
    }

    if (request.compacts)
      return await ClaudeAdapter.answerNothingToCompactAsync(listener, turn.toResult().observed);
    await new SessionLoss(resume, reason).tellAsync(listener);
    const fresh = await this.runQuery(command, request, served, null, request.freshPrompt ?? request.prompt, effort, profileDir, listener, signal, shutdowns);
    return this.remember(request, fresh);
  }

  private static withoutStderr(reason: string): string {
    const heading = reason.indexOf(`${Resources.lineSeparator}${Resources.stderrHeading}${Resources.lineSeparator}`);
    return heading < 0 ? reason : reason.slice(0, heading);
  }

  private async withListedSpeed(request: TurnRequest, signal: AbortSignal): Promise<TurnRequest | null> {
    const requested = request.requested;
    if (Object.isNull(requested.speed))
      return request;
    const models = this.listed.get(request.provider?.id ?? null) ?? await this.listUntilStopped(request.provider, signal);
    if (Object.isNull(models))
      return null;
    return ProviderModel.findIn(models, requested.model)?.speeds.some(t => t.id === requested.speed) === true ? request
      : request.withRequested(new RequestedSettings(requested.kind, requested.model, requested.effort, null, requested.mode, requested.planFirst,
        requested.contextWindow));
  }

  private async listUntilStopped(provider: Provider | null, signal: AbortSignal): Promise<readonly ProviderModel[] | null> {
    if (signal.aborted)
      return null;
    const stopped = Promise.withResolvers<null>();
    const stop = (): void => stopped.resolve(null);
    signal.addEventListener(Resources.abortEvent, stop, { once: true });
    try {
      const list = Object.isNull(provider) || Object.isNull(this.readSpeedCatalogAsync) ? this.listModels(provider)
        : this.readSpeedCatalogAsync(provider, () => this.listModels(provider));
      const models = list.then(t => t.models, () => []);
      return await Promise.race([models, stopped.promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
    }
  }

  private remember(request: TurnRequest, turn: ClaudeTurn): TurnResult {
    const result = turn.toResult();
    const { model, effort } = result.observed;
    if (Object.isNull(request.requested.effort) && !Object.isNull(model) && !Object.isNull(effort))
      this.reportedEfforts.set(ClaudeAdapter.effortKey(request.provider, model), effort);
    const window = turn.modelWindow;
    if (!Object.isNull(model) && !Object.isNull(window))
      this.reportedWindows.set(ClaudeAdapter.effortKey(request.provider, model), window);
    return result;
  }

  private static serverEnvironmentOf(served: ServedModel | null, environment: NodeJS.ProcessEnv): Readonly<Record<string, string>> {
    return Object.isNull(served) ? {} : ClaudeEnvironment.serverOf(served.address, served.model, served.window, environment);
  }

  private static windowsOf(reported: number | null): ProviderContextWindows | null {
    if (Object.isNull(reported))
      return new ProviderContextWindows(Resources.claudeContextWindowPresets, Resources.claudeAutoCompactWindowMinimum, null, false);
    return reported < Resources.claudeAutoCompactWindowMinimum ? null
      : new ProviderContextWindows(Resources.claudeContextWindowPresets.filter(t => t <= reported), Resources.claudeAutoCompactWindowMinimum, reported, true);
  }

  private static effortKey(provider: Provider | null, model: string): string {
    return JSON.stringify([provider?.id ?? null, model]);
  }

  private static startModeOf(request: TurnRequest): PermissionMode {
    return request.requested.planFirst ? Resources.planPermissionMode : ClaudeModes.of(request.requested.mode);
  }

  public sessionOpenedAt(nativeSessionId: string): number | null {
    return [...this.chats].find(t => !t.isClosed && t.heldSessionId === nativeSessionId)?.openedAt ?? null;
  }

  public async openSessionAsync(asked: TurnRequest, reminder: TurnReminder, listener: ITurnListener, signal: AbortSignal): Promise<void> {
    const session = asked.resumeNativeSessionId;
    if (Object.isNull(session) || !Object.isNull(this.sessionOpenedAt(session)))
      return;
    const opening = this.openForReminderAsync(asked, session, reminder, new ClaudeHiddenListener(listener, this.diagnostics), signal);
    const settled = opening.catch(() => undefined);
    this.opening.set(session, settled);
    try {
      await opening;
    }
    catch (error) {
      throw this.diagnostics.hiddenFailure(error);
    }
    finally {
      this.opening.delete(session);
    }
  }

  private async openForReminderAsync(asked: TurnRequest, session: string, reminder: TurnReminder, listener: ITurnListener, signal: AbortSignal): Promise<void> {
    const shutdowns = this.shutdowns;
    const command = this.commands.current;
    if (Object.isNull(command))
      throw new ExecutableNotFoundException(Resources.claudeNotFound);
    const listed = await this.withListedSpeed(asked, signal);
    if (Object.isNull(listed))
      return;
    const served = await ModelServer.servedAsync(listed, ToolThinking.claude, signal);
    const request = Object.isNull(served) ? listed : ModelServer.withServed(listed, served);
    const profileDir = request.provider?.profileDir ?? null;
    if (!Object.isNull(profileDir))
      mkdirSync(profileDir, { recursive: true });
    const stopWait = new ClaudeStopWait(this.timings.abortGrace);
    try {
      const opened = await this.openChat(command, request, served, session, request.requested.effort as EffortLevel | null, profileDir, listener, shutdowns,
        await ServedToolNames.listAsync(request.tools, signal), signal, stopWait);
      if (Object.isNull(opened))
        return;
      const [chat, settle] = opened;
      void settle?.(AbortSignal.any([chat.abort.signal, signal]))
        .catch(error => this.diagnostics.write(Resources.formatClaudeServerSettleFailed(this.diagnostics.describe(error))));
      chat.allowIdleCompaction(request.compactsWhenIdle);
      chat.waitForReminder(session, reminder, listener);
    }
    finally {
      stopWait.stop();
    }
  }

  public async plansFirst(nativeSessionIds: readonly string[]): Promise<readonly string[]> {
    const refused: string[] = [];
    for (const session of nativeSessionIds)
      for (const chat of [...this.chats].filter(t => !t.isClosed && (!t.isPlanning || t.isLeavingPlan) && t.sessionId === session)) {
        try {
          await chat.returnToPlan();
        }
        catch (error) {
          this.diagnostics.write(Resources.formatClaudePlanModeNotReturned(session, this.diagnostics.describe(error)));
          refused.push(session);
        }
      }
    return refused;
  }

  public async retireProgramsAsync(replacesFiles: boolean): Promise<void> {
    const open = [...this.chats].filter(t => !t.isClosed);
    for (const chat of open)
      if (replacesFiles && this.platform === Resources.windowsPlatform)
        chat.retire(Resources.claudeUpdateCause);
      else
        chat.outdate();
    await Promise.all(open.filter(t => t.isClosed).map(t => t.closing));
  }

  public async hasSessionAsync(provider: Provider | null, nativeSessionId: string): Promise<boolean> {
    return !Object.isNull(await ClaudeSessionFile.find(this.folderOf(provider), nativeSessionId));
  }

  public closeSessions(nativeSessionIds: readonly string[]): Promise<void> {
    for (const chat of [...this.chats].filter(t => !t.isClosed && nativeSessionIds.some(s => s === t.sessionId)))
      chat.retire(Resources.claudeClosedCause);
    return Promise.resolve();
  }

  public forkSession(request: ForkRequest): Promise<ForkedSession> {
    return Promise.resolve(new ForkedSession(this.descriptor.id, request.provider?.id ?? null, request.nativeSessionId, request.lastTurnId));
  }

  public async shutdown(): Promise<void> {
    this.shutdowns += 1;
    for (const check of this.checks)
      check.abort();
    this.checks.clear();
    const runs = [...this.runs];
    this.runs.clear();
    const chats = [...this.chats];
    this.chats.clear();
    await Promise.all([...runs.map(t => t.stop()), ...chats.map(t => t.stop())]);
  }

  private async readBeforeStartAsync(shutdowns: number = this.shutdowns): Promise<NodeJS.ProcessEnv> {
    const environment = await this.runner.readEnvironmentAsync(this.baseEnvironment);
    if (shutdowns !== this.shutdowns)
      throw this.stoppedForShutdown();
    return environment;
  }

  private throwIfStopped(shutdowns: number): void {
    if (shutdowns !== this.shutdowns)
      throw this.stoppedForShutdown();
  }

    private stoppedForShutdown(): ProviderStoppedException {
    return new ProviderStoppedException(Resources.formatStoppedForShutdown(this.descriptor.displayName));
  }

  private originOf(provider: Provider | null): ProcessOrigin {
    return new ProcessOrigin(this.descriptor.id, provider?.id ?? null);
  }

  private static kindOf(usual: string): ProviderKind {
    return new ProviderKind(Resources.claudeKindId, Resources.claudeDisplayName, true, false, null,
      new ProviderProfile(Resources.claudeConfigDirVariable, Resources.claudeSignInCommand, usual, null, {}, {}, [usual]),
      true, null, false, null, false, Resources.claudeOwnMcpServersNote, ProviderAbilityTable.claude, false, false, undefined,
      Resources.claudeOwnMcpServersShortNote, false, true, true, false, [ApiKeyVendor.Anthropic], true);
  }

  private static keyArgumentsOf(handoff: ClaudeKeyHandoff): readonly string[] {
    return handoff.isKeyed ? [Resources.claudeSettingsArgument, JSON.stringify(handoff.flagSettings)] : [];
  }

  private hiddenCheck(check: SignInCheck, version: string | null): SignInCheck {
    const identity = Object.isNull(check.identity) ? null : this.hiddenIdentity(check.identity);
    return new SignInCheck(check.authStatus, identity, version, this.diagnostics.hideOrNull(check.error));
  }

  private hiddenIdentity(identity: ProviderIdentity): ProviderIdentity {
    return new ProviderIdentity(this.hiddenField(identity.email), this.hiddenField(identity.plan), this.hiddenField(identity.organization),
      this.hiddenField(identity.authMethod), this.hiddenField(identity.userName));
  }

  private hiddenField(value: string | undefined): string | undefined {
    return Object.isUndefined(value) ? undefined : this.diagnostics.hide(value);
  }

  private async handOffCurrentAsync(provider: Provider | null, command: ProcessCommand, environment: NodeJS.ProcessEnv,
    wait: ISecretWait | null = null): Promise<ClaudeKeyHandoff> {
    if (Object.isNull(provider) || Object.isNull(provider.apiKeyId) || this.platform === Resources.windowsPlatform)
      return await this.keys.handOffAsync(provider, null, environment, wait);
    const stamp = this.versionReader.readStamp(command);
    const known = Object.isNull(stamp) ? undefined : this.versions.get(stamp);
    const version = Object.isUndefined(known) ? this.keepKeyedVersion(provider, command, stamp, await this.versionReader.read(command, environment)) : known;
    return await this.confirmAsync(provider, command, stamp, await this.keys.handOffAsync(provider, version, environment, wait), environment, wait);
  }

  private async readsRoleAnewAsync(resume: string | null, command: ProcessCommand, environment: NodeJS.ProcessEnv): Promise<boolean> {
    if (Object.isNull(resume))
      return false;
    const version = await this.steadyVersionAsync(command, environment);
    return !Object.isNull(version) && ClaudeVersion.isAtLeast(version, Resources.claudePromptSnapshotVersion);
  }

  private async steadyVersionAsync(command: ProcessCommand, environment: NodeJS.ProcessEnv): Promise<string | null> {
    const stamp = this.versionReader.readStamp(command);
    const known = Object.isNull(stamp) ? undefined : this.versions.get(stamp);
    const version = known ?? await this.versionReader.read(command, environment);
    if (Object.isNull(version) || this.versionReader.readStamp(command) !== stamp)
      return null;
    if (!Object.isNull(stamp))
      this.versions.set(stamp, version);
    return version;
  }

  private versionOf(command: ProcessCommand, stamp: string | null, version: string | null): string | null {
    return this.versionReader.readStamp(command) === stamp ? version : null;
  }

  private keepKeyedVersion(provider: Provider, command: ProcessCommand, stamp: string | null, version: string | null): string | null {
    if (this.versionReader.readStamp(command) !== stamp)
      return null;
    if (!Object.isNull(provider.apiKeyId) && !Object.isNull(stamp) && !Object.isNull(version))
      this.versions.set(stamp, version);
    return version;
  }

  private async confirmAsync(provider: Provider, command: ProcessCommand, stamp: string | null, handoff: ClaudeKeyHandoff,
    environment: NodeJS.ProcessEnv, wait: ISecretWait | null = null): Promise<ClaudeKeyHandoff> {
    if (Object.isNull(handoff.secret) || this.versionReader.readStamp(command) === stamp)
      return handoff;
    await this.keys.revokeAsync(handoff);
    return await this.keys.handOffAsync(provider, null, environment, wait);
  }

  private ownFolderOf(passed: NodeJS.ProcessEnv, profileDir: string | null): string | null {
    const usual = UsualFolder.of(passed, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, this.homeDirectory);
    return Object.isNull(profileDir) || ProfileFolderPath.isSame(profileDir, usual) ? null : profileDir;
  }

  private async runQuery(command: ProcessCommand, request: TurnRequest, served: ServedModel | null, resume: string | null, text: string,
    effort: EffortLevel | null, profileDir: string | null, listener: ITurnListener, signal: AbortSignal, shutdowns: number): Promise<ClaudeTurn> {
    const stopWait = new ClaudeStopWait(this.timings.abortGrace);
    const opened = await this.openChat(command, request, served, resume, effort, profileDir, listener, shutdowns,
      await ServedToolNames.listAsync(request.tools, signal), signal, stopWait).catch(error => {
      stopWait.stop();
      if (signal.aborted)
        return null;
      throw error;
    });
    if (Object.isNull(opened)) {
      stopWait.stop();
      return await this.endUnsentAsync(listener, resume);
    }
    const [chat, settle] = opened;
    let started = false;
    try {
      const keyLabel = Object.isNull(request.provider) || Object.isNull(this.apiKeys) ? null : await this.apiKeys.readLabelAsync(request.provider);
      const work = ClaudeModes.of(request.requested.mode);
      const turn = new ClaudeTurn(listener, resume, new DeltaStream(listener, this.timings.streamInterval, this.diagnostics),
        Object.isNull(request.instructions) ? null : RoleApplication.Instructions, chat.tasks, this.timings.requestTimeout, chat.plan, chat.subAgents,
        request.requested.planFirst ? () => chat.leavePlan(chat.workModeOf(work)) : () => chat.leaveReturnedPlan(chat.workModeOf(work)),
        request.requested.contextWindow,
        ProviderModel.findIn(this.listed.get(request.provider?.id ?? null) ?? [], request.requested.model)?.displayName ?? request.requested.model
          ?? Resources.claudeDisplayName, chat.terminalSecrets, keyLabel, Object.isNull(served) ? null : served.address, this.diagnostics, chat.stepLimit,
        t => chat.planAgainAsync(t), () => chat.workingMode, chat.usage);
      const asked = request.compacts ? null : request.command;
      const listed = Object.isNull(asked) ? [] : await chat.listedCommands(signal);
      const alone = !Object.isNull(asked) && listed.includes(AcpCommands.nameOf(asked)) ? asked : null;
      const refusal = this.commandRefusalOf(request, asked, alone, listed);
      if (!Object.isNull(alone) || !Object.isNull(refusal))
        listener.onCommandAlone?.();
      const session = request.resumeNativeSessionId;
      for (let ends = this.cutTasks.endsOf(session); ends.length > 0; ends = this.cutTasks.endsOf(session))
        await Promise.allSettled(ends);
      if (signal.aborted)
        await turn.endUnsentAsync(null);
      else if (!Object.isNull(refusal))
        await turn.endUnsentAsync(refusal);
      if (!Object.isNull(turn.outcome)) {
        stopWait.stop();
        chat.endUnused();
        return turn;
      }
      const withChat = Object.isNull(alone) && !Object.isNull(resume) && this.sessionsWithoutChat.delete(resume);
      const tells = !request.compacts && Object.isNull(alone);
      const untold = Object.isNull(session) ? [] : this.cutTasks.untoldOf(session, request.resumeAt);
      const sent = alone ?? [...tells ? untold.map(t => t.notice) : [], withChat ? request.freshPrompt ?? text : text].join(CoreResources.transcriptSeparator);
      const message = ClaudePrompt.create(request, sent, randomUUID());
      const onAbort = (): void => chat.interrupt(turn);
      signal.addEventListener(Resources.abortEvent, onAbort, { once: true });

      const settling = new AbortController();
      void settle?.(AbortSignal.any([settling.signal, chat.abort.signal, signal]))
        .catch(error => this.diagnostics.write(Resources.formatClaudeServerSettleFailed(this.diagnostics.describe(error))));

      try {
        chat.allowIdleCompaction(request.compactsWhenIdle);
        started = true;
        await chat.run(turn, message, ClaudeAdapter.senderOf(request), () => stopWait.start(() => chat.abortStopped(turn)),
          request.confirmSending);
      }
      finally {
        settling.abort();
        signal.removeEventListener(Resources.abortEvent, onAbort);
        if (!Object.isNull(alone) && Object.isNull(resume) && !Object.isNull(turn.sessionId))
          this.sessionsWithoutChat.add(turn.sessionId);
        if (withChat && (!turn.isSent || !turn.hasStarted && turn.outcome === TurnOutcome.Failed))
          this.sessionsWithoutChat.add(resume);
        if (!Object.isNull(turn.sessionId))
          this.cutTasks.noteReply(turn.sessionId, untold, tells && turn.isSent && turn.hasStarted, turn.toResult().nativeTurnId);
        stopWait.stop();
        if (!Object.isNull(chat.sessionId)) {
          this.keepPlan(chat.sessionId, chat.plan);
          if (this.untrustedChats.has(chat))
            this.untrustedSessions.add(chat.sessionId);
        }
        if (request.isolated) {
          this.chats.delete(chat);
          void chat.stop();
        }
      }

      if (!Object.isNull(resume) && !SessionLoss.isSaidIn(ClaudeAdapter.withoutStderr(String(turn.error)), resume))
        await turn.readAccountRefusalAsync(chat.stderr, this.timings.refusalWait, signal);
      return turn;
    }
    catch (error) {
      stopWait.stop();
      if (!started)
        chat.endUnused();
      throw this.diagnostics.hiddenFailure(error);
    }
  }

  private async endUnsentAsync(listener: ITurnListener, resume: string | null): Promise<ClaudeTurn> {
    const turn = new ClaudeTurn(listener, resume, new DeltaStream(listener, this.timings.streamInterval, this.diagnostics));
    await turn.endUnsentAsync(null);
    return turn;
  }

  private static stoppedResult(): TurnResult {
    return new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings(Resources.claudeKindId, null, null, null), null, null, null, null, null, false);
  }

  private static endStopped(chat: ClaudeChat | undefined): null {
    chat?.endUnused();
    return null;
  }

  private commandRefusalOf(request: TurnRequest, asked: string | null, alone: string | null, listed: readonly string[]): string | null {
    if (!Object.isNull(alone))
      return request.attachments.length === 0 ? null : Resources.formatCommandWithFiles(this.descriptor.displayName, AcpCommands.shownOf(alone));
    return Object.isNull(asked) || !Resources.claudeCommandNames.includes(AcpCommands.nameOf(asked)) ? null
      : Resources.formatCommandUnlisted(this.descriptor.displayName, AcpCommands.shownOf(asked), listed);
  }

  private keepPlan(sessionId: string, plan: ClaudePlan): void {
    this.plans.delete(sessionId);
    this.plans.set(sessionId, plan);
    if (this.plans.size > Resources.maximumClaudePlans)
      this.plans.delete(this.plans.keys().next().value!);
  }

  private async openChat(command: ProcessCommand, request: TurnRequest, model: ServedModel | null, resume: string | null, effort: EffortLevel | null,
    profileDir: string | null, listener: ITurnListener, shutdowns: number, tools: readonly string[] | null,
    signal: AbortSignal, stopWait: ClaudeStopWait): Promise<readonly [ClaudeChat, ((signal: AbortSignal) => Promise<void>) | null] | null> {
    const endpoint = request.tools?.endpoint ?? null;
    if (!Object.isNull(request.tools) && Object.isNull(endpoint))
      throw new ToolsUnavailableException(Resources.formatToolsNotServed(this.descriptor.displayName));
    const trust = request.isolated || request.leavesSecretFiles ? false : await this.trustsAsync(request);
    const trusted = trust === true;
    const stepLimit = request.isolated ? null : this.readStepLimit();
    const launch = ClaudeLaunch.of(command.executable, request, effort, profileDir, tools, stepLimit, trusted);
    const continued = Object.isNull(request.resumeAt) ? resume : null;
    await Promise.all([...this.chats].filter(t => !Object.isNull(resume) && t.sessionId === resume).map(t => t.closing));
    for (let ends = this.cutTasks.endsOf(resume); ends.length > 0; ends = this.cutTasks.endsOf(resume))
      await Promise.allSettled(ends);
    const open = Object.isNull(continued) ? undefined : [...this.chats].find(t => t.sessionId === continued && !t.isClosed && !t.isBusy && !t.isReserved);
    if (signal.aborted)
      return null;
    if (!Object.isUndefined(open))
      stopWait.follow(signal, () => open.giveUpUnsent());
    const wanted = Object.isUndefined(open) ? launch : ClaudeAdapter.wantedOf(open, launch, trust);
    let refusedCause: string | null = null;
    try {
      if (!Object.isUndefined(open) && open.stepLimit !== stepLimit) {
        await open.finishWakeAsync(signal);
        if (signal.aborted)
          return ClaudeAdapter.endStopped(open);
      }
      await open?.modeSettledAsync();
      const isPrepared = !Object.isUndefined(open) && Object.isNull(open.retirement) && !this.unplacedMemory.has(open) && open.launch.causesOf(wanted).length === 0
        && !(request.requested.planFirst && !open.isPlanning)
        && await open.prepare(ClaudeAdapter.senderOf(request), listener, signal);
      if (signal.aborted)
        return ClaudeAdapter.endStopped(open);
      if (isPrepared && !open.isClosed) {
        const isServed = open.adopts(request.tools) || !Object.isNull(request.tools) && await open.renewAsync(request.tools, signal);
        if (signal.aborted)
          return ClaudeAdapter.endStopped(open);
        if (isServed) {
          await this.keys.keepStoredMasksAsync(listener.secretWait ?? null);
          const mode = ClaudeModes.of(request.requested.mode);
          const refusal = request.requested.planFirst ? null : await open.ensureMode(mode, listener, signal);
          if (signal.aborted)
            return ClaudeAdapter.endStopped(open);
          if (Object.isNull(refusal) && !open.isClosed)
            return [open, null];
          if (!Object.isNull(refusal)) {
            const note = open.isRunningTasks ? Resources.formatClaudeChatAndTasksEndedForMode(ClaudeModes.nameOf(mode), refusal)
              : Resources.formatClaudeChatEndedForMode(ClaudeModes.nameOf(mode), refusal);
            await listener.onDetailAsync(new TurnDetail(DetailKind.Note, note, null, null));
            refusedCause = Resources.formatClaudeModeCause(ClaudeModes.nameOf(mode));
          }
        }
        else if (open.isServed && !Object.isNull(endpoint)) {
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.claudeChatEndedForTools, null, null));
          refusedCause = Resources.claudeToolTokenCause;
        }
      }
      if (!Object.isUndefined(open)) {
        const causes = Object.isNull(refusedCause) ? this.endCausesOf(open, wanted, request) : [refusedCause];
        const changed = Object.isNull(open.retirement) ? open.launch.causesOf(wanted) : [open.retirement];
        if (open.isRunningTasks && open.retirement === Resources.claudeSignOutCause)
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.claudeChatEndedForSignOut, null, null));
        else if (open.isRunningTasks && changed.length > 0)
          await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatClaudeChatEndedForChange(changed), null, null));
        stopWait.stop();
        this.chats.delete(open);
        await this.cutTasks.endAsync(open, Resources.formatClaudeStartedAgain(causes));
      }
    }
    catch (error) {
      open?.endUnused();
      throw this.diagnostics.hiddenFailure(error);
    }

    const base = await this.readBeforeStartAsync(shutdowns);
    let handoff = ClaudeKeyHandoff.none;
    let served: { url: string; token: string } | null = null;
    if (!Object.isNull(endpoint))
      served = { url: endpoint.url, token: endpoint.issueKept() };
    let passed: readonly string[] = [];
    const withheld = Object.isNull(served) && ClaudeAdapter.startsOwnServers(request);
    const fromProject = withheld ? await this.projectServerNamesOf(request, base) : [];
    const chat = new ClaudeChat(launch, this.timings.interruptTimeout, this.timings.streamInterval, this.timings.wakeGrace, t => {
      this.chats.delete(t);
      if (!Object.isNull(endpoint))
        t.revokeToken(endpoint);
      void this.keys.revokeAsync(handoff);
    }, () => this.keys.keepStoredMasksAsync(), new ClaudeTasks(this.timer, this.timings.taskOutputInterval),
      (Object.isNull(continued) ? undefined : this.plans.get(continued)) ?? new ClaudePlan(),
      undefined, served?.token ?? null, this.diagnostics, this.timings.requestTimeout,
      withheld ? (t, named, stopped) => this.ownServersStartedAsync(t, passed, [...fromProject, ...named], stopped) : null,
      this.idleTimer, this.timings.silenceLimit, this.timings.idleLimit, LaunchReach.of(request, ClaudeAdapter.startsOwnServers(request)),
      stepLimit, continued);
    const environment: Record<string, string | undefined> = { ...ClaudeEnvironment.build(base, this.ownFolderOf(base, profileDir), this.appVersion, !request.isolated),
      [Resources.claudeSessionStateEventsVariable]: Resources.enabledValue, ...Object.fromEntries(Object.entries(request.environment)
        .filter(([name]) => (Object.isNull(served) && !withheld) || name !== ProtocolResources.senderTokenVariable)),
      ...ClaudeAdapter.serverEnvironmentOf(model, base) };
    let query: IClaudeQuery;
    try {
      const reading = this.readsRoleAnewAsync(resume, command, environment);
      const memory = await this.memoryFolderOfAsync(request, base, listener, chat);
      if (trust === false && !request.isolated && !request.leavesSecretFiles)
        await this.tellUntrustedAsync(request, base, resume, listener, chat);
      await reading;
      this.throwIfStopped(shutdowns);
      if (Object.isNull(request.provider) || Object.isNull(request.provider.serverAddress))
        handoff = await this.handOffCurrentAsync(request.provider, command, environment, listener.secretWait ?? null);
      else
        await this.keys.keepStoredMasksAsync(listener.secretWait ?? null);
      if (signal.aborted)
        return ClaudeAdapter.endStopped(chat);
      this.throwIfStopped(shutdowns);
      chat.keepKeyHandoff(handoff);
      const readsRoleAnew = await this.readsRoleAnewAsync(resume, command, environment);
      this.throwIfStopped(shutdowns);
      query = this.queryFactory.start(chat.input,
        this.createOptions(command, request, model, resume, effort, chat, { ...environment, ...handoff.environment }, trusted, memory, handoff, readsRoleAnew),
        this.originOf(request.provider), handoff.secret, (code, endedBy) => chat.onProgramExit(code, endedBy));
    }
    catch (error) {
      chat.close();
      throw this.diagnostics.hiddenFailure(error);
    }
    stopWait.follow(signal, () => chat.giveUpUnsent());
    chat.attach(query, ClaudeAdapter.startModeOf(request), !Object.isNull(resume));
    this.chats.add(chat);
    this.chatProviders.set(chat, request.provider?.id ?? null);
    try {
      if (request.leavesSecretFiles)
        await chat.checkGate.passAsync(chat.input, query, this.timer, this.timings.initializeTimeout);
      const own = await this.ownServersOf(request, base, environment);
      const others = ClaudeAdapter.serversOf(request, served, environment);
      const servers = { ...own, ...others };
      passed = Object.keys(servers);
      const settle = Object.keys(servers).length > 0 ? await this.serve(chat, query, servers, Object.keys(own).filter(t => !Object.hasOwn(others, t)), request, listener) : null;
      const sender = ClaudeAdapter.senderOf(request);
      if (withheld && Object.keys(sender).length > 0 && !signal.aborted)
        await chat.setSender(query, sender, listener, signal);
      return signal.aborted ? ClaudeAdapter.endStopped(chat) : [chat, settle];
    }
    catch (error) {
      chat.endUnused();
      throw this.diagnostics.hiddenFailure(error);
    }
  }

  public isMovingModel(provider: Provider, model: string): boolean {
    return Object.isNull(provider.serverAddress) && ClaudeModelRows.isMoving(model);
  }

  public compactsOwnSessionAt(windowTokens: number): boolean {
    return windowTokens >= Resources.claudeAutoCompactWindowMinimum;
  }

  public async readCompaction(provider: Provider | null, nativeSessionId: string, wait: ISecretWait | null = null): Promise<string | null> {
    try {
      await this.keys.keepMasksAsync(provider, wait);
    }
    catch {
      return null;
    }
    return this.diagnostics.hideOrNull(await ClaudeCompactionReader.read(this.folderOf(provider), nativeSessionId));
  }

  public async carrySession(from: Provider | null, to: Provider, nativeSessionId: string): Promise<SessionCarry> {
    const open = [...this.chats].filter(t => !t.isClosed && t.sessionId === nativeSessionId);
    for (const chat of open.filter(t => !t.isRunningTasks))
      chat.retire(Resources.claudeClosedCause);
    if (open.some(t => !t.isClosed))
      return SessionCarry.Held;
    await Promise.all(open.map(t => t.closing));
    try {
      const folder = this.folderOf(from);
      const file = await ClaudeSessionFile.find(folder, nativeSessionId);
      if (!Object.isNull(file) && !Object.isNull(await JsonlTail.lastLineWith(file, Resources.claudeCompactSummaryMarker)))
        return SessionCarry.Refused;
      return !Object.isNull(file) && await SessionFileCarry.copy(folder, to.profileDir, file) ? SessionCarry.Carried : SessionCarry.Unread;
    }
    catch (error) {
      this.diagnostics.write(Resources.formatSessionNotCarried(Resources.claudeDisplayName, nativeSessionId, this.diagnostics.describe(error)));
      return SessionCarry.Unread;
    }
  }

  private folderOf(provider: Provider | null): string {
    return provider?.profileDir ?? UsualFolder.of(this.baseEnvironment, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, this.homeDirectory);
  }

  private configFileOf(provider: Provider | null, passed: NodeJS.ProcessEnv): string {
    const own = this.ownFolderOf(passed, provider?.profileDir ?? null);
    const older = join(own ?? UsualFolder.of(passed, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, this.homeDirectory),
      Resources.claudeOlderConfigFile);
    const found = statSync(older, { throwIfNoEntry: false });
    return !Object.isUndefined(found) && found.size > 0 ? older
      : join(own ?? UsualFolder.of(passed, Resources.claudeConfigDirVariable, String.empty, this.homeDirectory), Resources.claudeConfigFile);
  }

  private static startsOwnServers(request: TurnRequest): boolean {
    return request.provider?.ownMcpServers === true && !request.isolated && !request.leavesSecretFiles;
  }

  private async ownServersOf(request: TurnRequest, passed: NodeJS.ProcessEnv,
    environment: Readonly<Record<string, string | undefined>>): Promise<Record<string, McpServerConfig>> {
    if (!ClaudeAdapter.startsOwnServers(request))
      return {};
    try {
      return await ClaudeMcpServers.readInAsync(this.configFileOf(request.provider, passed), request.workingDirectory, environment);
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeOwnServersUnread(this.diagnostics.describe(error)));
      return {};
    }
  }

  private async projectServerNamesOf(request: TurnRequest, passed: NodeJS.ProcessEnv): Promise<readonly string[]> {
    try {
      return await ClaudeMcpServers.projectServerNamesAsync(this.configFileOf(request.provider, passed), request.workingDirectory);
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeProjectServersUnread(this.diagnostics.describe(error)));
      return [];
    }
  }

  private async memoryFolderOfAsync(request: TurnRequest, base: NodeJS.ProcessEnv, listener: ITurnListener, chat: ClaudeChat): Promise<string | null> {
    if (request.isolated || Object.isNull(request.memory))
      return null;
    try {
      return await ClaudeMemoryFolder.placeAsync(request.memory, request.workingDirectory,
        UsualFolder.of(base, Resources.claudeConfigDirVariable, Resources.claudeHomeFolderName, this.homeDirectory), this.homeDirectory);
    }
    catch (error) {
      const text = Resources.formatClaudeMemoryUnplaced(this.diagnostics.describe(error));
      this.diagnostics.write(text);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, text, null, null));
      this.unplacedMemory.add(chat);
      return null;
    }
  }

  private async tellUntrustedAsync(request: TurnRequest, base: NodeJS.ProcessEnv, resume: string | null, listener: ITurnListener,
    chat: ClaudeChat): Promise<void> {
    if (!ClaudeProjectSetup.isIn(request.workingDirectory, this.folderOf(request.provider), this.homeDirectory))
      return;
    this.untrustedChats.add(chat);
    if (!Object.isNull(resume) && this.untrustedSessions.has(resume))
      return;
    const command = ClaudeProjectSetup.trustCommandOf(request.workingDirectory, this.ownFolderOf(base, request.provider?.profileDir ?? null), this.platform);
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatClaudeProjectUntrusted(command), null, null));
  }

  private async trustsAsync(request: TurnRequest): Promise<boolean | null> {
    try {
      const passed = await this.runner.readEnvironmentAsync(this.baseEnvironment);
      return await ClaudeMcpServers.trustsAsync(this.configFileOf(request.provider, passed), request.workingDirectory);
    }
    catch (error) {
      this.diagnostics.write(Resources.formatClaudeTrustUnread(this.diagnostics.describe(error)));
      return null;
    }
  }

  private async serve(chat: ClaudeChat, query: IClaudeQuery, servers: Record<string, McpServerConfig>, own: readonly string[], request: TurnRequest,
    listener: ITurnListener): Promise<((signal: AbortSignal) => Promise<void>) | null> {
    let errors: Readonly<Record<string, string>> | null;
    try {
      errors = await chat.setServersAsync(query, servers);
    }
    catch (error) {
      chat.close();
      throw own.length > 0 ? new ToolsUnavailableException(Resources.claudeOwnServersNotSet) : this.diagnostics.hiddenFailure(error);
    }
    if (Object.isNull(errors))
      return null;
    const unset = errors;
    for (const [name, error] of Object.entries(unset))
      this.diagnostics.write(own.includes(name) ? Resources.formatClaudeOwnServerNotSet(name)
        : Resources.formatClaudeServerNotSet(name, error));
    const shared = request.sharedServers.map(t => t.name);
    return shared.length === 0 ? null : signal => this.settleServers(query, request, shared, unset, listener, signal);
  }

  private async settleServers(query: IClaudeQuery, request: TurnRequest, shared: readonly string[], errors: Readonly<Record<string, string>>,
    listener: ITurnListener, signal: AbortSignal): Promise<void> {
    const report = (name: string, kind: SharedMcpFailureKind): Promise<void> => listener.onSharedServerFailedAsync(new SharedMcpFailure(
      request.provider?.id ?? this.descriptor.id, request.provider?.label ?? this.descriptor.displayName, name, kind));
    for (const name of shared.filter(t => Object.hasOwn(errors, t)))
      await report(name, SharedMcpFailureKind.Connection);
    let waiting = shared.filter(t => !Object.hasOwn(errors, t));
    let stopped = false;
    const stop = (): void => {
      if (!stopped)
        for (const name of waiting)
          this.diagnostics.write(Resources.formatClaudeServerPendingAtTurnEnd(name));
      stopped = true;
    };
    signal.addEventListener(Resources.abortEvent, stop, { once: true });
    try {
      const deadline = this.timer.now() + Resources.claudeServerSettleTimeout;
      while (waiting.length > 0) {
        const statuses = await this.readServerStatuses(query, signal);
        if (signal.aborted)
          return;
        const pending: string[] = [];
        for (const name of waiting) {
          const status = statuses.find(t => t.name === name)?.status;
          if (status === Resources.claudeNeedsAuthStatus)
            await report(name, SharedMcpFailureKind.SignIn);
          else if (status === Resources.claudeFailedStatus)
            await report(name, SharedMcpFailureKind.Connection);
          else if (status === Resources.claudePendingStatus)
            pending.push(name);
        }
        waiting = pending;
        if (waiting.length > 0 && this.timer.now() >= deadline) {
          for (const name of waiting)
            this.diagnostics.write(Resources.formatClaudeServerStillPending(name, Resources.claudeServerSettleTimeout));
          return;
        }
        if (waiting.length > 0 && !await this.timer.delayAsync(Resources.claudeServerSettleInterval, signal).then(() => true, () => false))
          return;
      }
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
      if (signal.aborted)
        stop();
      stopped = true;
    }
  }

  private async ownServersStartedAsync(query: IClaudeQuery, passed: readonly string[], named: readonly string[], signal: AbortSignal): Promise<boolean> {
    const deadline = this.timer.now() + Resources.claudeServerSettleTimeout;
    for (;;) {
      let statuses: readonly McpServerStatus[];
      try {
        statuses = await query.mcpServerStatus();
      }
      catch (error) {
        this.diagnostics.write(Resources.formatClaudeServerStatusUnread(this.diagnostics.describe(error)));
        return false;
      }
      if (!statuses.some(t => t.status === Resources.claudePendingStatus && !passed.includes(t.name))
        && named.every(name => passed.includes(name) || statuses.some(t => t.name === name)))
        return true;
      if (this.timer.now() >= deadline
        || !await this.timer.delayAsync(Resources.claudeServerSettleInterval, signal).then(() => true, () => false))
        return false;
    }
  }

  private async readServerStatuses(query: IClaudeQuery, signal: AbortSignal): Promise<readonly McpServerStatus[]> {
    try {
      return await query.mcpServerStatus();
    }
    catch (error) {
      if (!signal.aborted)
        this.diagnostics.write(Resources.formatClaudeServerStatusUnread(this.diagnostics.describe(error)));
      return [];
    }
  }

  private static senderOf(request: TurnRequest): Record<string, string> {
    return Object.fromEntries(Object.entries(request.environment).filter(([name]) => name === ProtocolResources.senderTokenVariable));
  }

  private static wantedOf(open: ClaudeChat, launch: ClaudeLaunch, trust: boolean | null): ClaudeLaunch {
    const kept = launch.withTrustOf(open.launch);
    const waits = trust === true && open.isRunningTasks && open.launch.causesOf(kept).length === 0;
    return Object.isNull(trust) || waits ? kept : launch;
  }

  private endCausesOf(open: ClaudeChat, launch: ClaudeLaunch, request: TurnRequest): readonly string[] {
    if (!Object.isNull(open.retirement))
      return [open.retirement];
    const changed = open.launch.causesOf(launch);
    if (changed.length > 0)
      return changed;
    if (this.unplacedMemory.has(open))
      return [Resources.claudeMemoryFolderCause];
    return [request.requested.planFirst && !open.isPlanning ? Resources.claudePlanAgainCause : Resources.claudeConnectionCause];
  }

  private static writesScratch(scratch: string | null, toolName: string, input: Record<string, unknown>): boolean {
    const key = Resources.claudeFileToolPathKeys.get(toolName);
    return !Object.isNullOrUndefined(key) && ScratchFolder.holds(scratch, input[key]);
  }

  private createOptions(
    command: ProcessCommand,
    request: TurnRequest,
    served: ServedModel | null,
    resume: string | null,
    effort: EffortLevel | null,
    chat: ClaudeChat,
    environment: Record<string, string | undefined>,
    trusted: boolean,
    memory: string | null,
    handoff: ClaudeKeyHandoff,
    readsRoleAnew: boolean): Options {
    const mode = ClaudeModes.of(request.requested.mode);
    const ownServers = ClaudeAdapter.startsOwnServers(request);
    const options: Options = {
      cwd: request.workingDirectory,
      env: environment,
      pathToClaudeCodeExecutable: command.executable,
      settingSources: request.isolated || request.leavesSecretFiles ? []
        : [...trusted ? Resources.claudeChatSettingSources : Resources.claudeUntrustedSettingSources],
      strictMcpConfig: !ownServers,
      mcpServers: {},
      systemPrompt: ClaudeAdapter.createSystemPrompt(request.instructions),
      abortController: chat.abort,
      includePartialMessages: true,
      extraArgs: { [Resources.claudeThinkingDisplayArgument]: Resources.claudeSummarizedThinkingDisplay,
        ...readsRoleAnew ? { [Resources.claudePromptSnapshotArgument]: Resources.claudePromptSnapshotOff } : {} },
      stderr: (data: string) => chat.stderr.push(data),
      canUseTool: async (toolName, input, permission) => {
        const server = ClaudeAdapter.mcpServerOf(toolName);
        if (server === ProtocolResources.mcpServerName && !Object.isNull(request.tools) && await ClaudeAdapter.runsWithoutAskingAsync(request.tools, toolName, permission.signal))
          return { behavior: Resources.allowBehavior, updatedInput: input };
        if (server !== ProtocolResources.mcpServerName && !ownServers && !Object.isNull(server) && !request.sharedServers.some(t => t.name === server))
          return { behavior: Resources.denyBehavior, message: CoreResources.claudeOtherMcpToolDenied };
        return ClaudeAdapter.writesScratch(request.scratchDirectory, toolName, input)
          ? { behavior: Resources.allowBehavior, updatedInput: input }
          : chat.decide(toolName, input, permission.signal, permission.toolUseID, permission.agentID,
            ClaudeAdapter.askReasonOf(permission.decisionReason, permission.matchedAskRule?.toolName, permission.matchedAskRule?.ruleContent),
            ClaudeAdapter.followsMode(permission));
      },
      hooks: { [Resources.preToolUseHookEvent]: [{ timeout: Resources.claudeToolGateHookSeconds,
        hooks: [async (input, _toolUseId, options) => await chat.admitsToolAsync(!Object.isUndefined(input.agent_id), options.signal) ? {}
          : { hookSpecificOutput: { hookEventName: Resources.preToolUseHookEvent, permissionDecision: Resources.denyBehavior,
            permissionDecisionReason: Resources.claudeUnownedToolDenied } }] }],
        [Resources.postToolUseHookEvent]: [{ matcher: Resources.claudeReminderTools, hooks: [async input => {
          if (input.hook_event_name === Resources.postToolUseHookEvent)
            await chat.noteReminderToolAsync(input);
          return {};
        }] }],
        [Resources.userPromptSubmitHookEvent]: [{ hooks: [async input =>
          request.leavesSecretFiles && input.hook_event_name === Resources.userPromptSubmitHookEvent && input.prompt === Resources.claudeCheckGateQuestion
            ? chat.checkGate.block()
            : input.hook_event_name === Resources.userPromptSubmitHookEvent && await chat.refusesPromptAsync(input.session_id, input.prompt)
              ? ClaudeCheckGate.blocked(Resources.claudeReminderCancelled) : {}] }],
        [Resources.stopHookEvent]: [{ hooks: [async input => {
          if (input.hook_event_name === Resources.stopHookEvent)
            await chat.noteRemindersAsync(input);
          return {};
        }] }] },
      permissionMode: ClaudeAdapter.startModeOf(request),
      allowDangerouslySkipPermissions: mode === Resources.bypassPermissionMode,
      perTaskStopAffordance: true,
      disallowedTools: [...!ownServers && Object.isNull(request.tools) && request.sharedServers.length === 0 ? [Resources.claudeMcpToolPattern] : [],
        ...request.delegates ? [] : Resources.claudeDelegationTools, ...request.leavesSecretFiles ? Resources.claudeSecretFileRules : []]
    };
    if (!Object.isNull(request.requested.model))
      options.model = request.requested.model;
    if (!Object.isNull(effort))
      options.effort = effort;
    if (!Object.isNull(chat.stepLimit))
      options.maxTurns = chat.stepLimit;
    const directories = [...Object.isNull(request.scratchDirectory) ? [] : [request.scratchDirectory], ...request.extraDirectories];
    if (directories.length > 0)
      options.additionalDirectories = directories;
    if (request.isolated) {
      options.env = { ...environment, [Resources.claudeAutoMemoryOffVariable]: Resources.enabledValue,
        [Resources.claudeAttachmentsOffVariable]: Resources.enabledValue };
      options.tools = [];
      options.persistSession = false;
      options.maxTurns = 1;
      options.systemPrompt = String.empty;
    }
    if (request.leavesSecretFiles) {
      options.env = { ...environment, [Resources.claudeAttachmentsOffVariable]: Resources.enabledValue };
      options.tools = [...Resources.claudeCheckingTools];
      options.extraArgs = { ...options.extraArgs, [Resources.claudeRestrictedArgument]: null };
    }
    const chosen = request.requested.contextWindow;
    const window = Object.isNull(chosen) || chosen < Resources.claudeAutoCompactWindowMinimum ? null : chosen;
    const settingsEnvironment = { ...Object.isNull(window) ? {} : { [Resources.claudeAutoCompactWindowVariable]: String(window) },
      ...ClaudeAdapter.serverEnvironmentOf(served, environment), ...handoff.settingsEnvironment };
    options.settings = { fastMode: request.requested.speed === Resources.claudeFastSpeed,
      spinnerTipsOverride: { excludeDefault: true, tips: [Resources.claudeOnlyTip] },
      ...Object.isNull(window) ? {} : { autoCompactWindow: window },
      ...Object.keys(settingsEnvironment).length === 0 ? {} : { env: settingsEnvironment },
      ...Object.isNull(memory) ? {} : { autoMemoryDirectory: memory }, ...handoff.settings };
    if (!Object.isNull(resume))
      options.resume = resume;
    if (!Object.isNull(resume) && !Object.isNull(request.resumeAt)) {
      options.resumeSessionAt = request.resumeAt;
      options.forkSession = true;
    }

    return options;
  }


  private static async runsWithoutAskingAsync(tools: TurnTools, toolName: string, signal: AbortSignal): Promise<boolean> {
    const tool = toolName.slice(toolName.lastIndexOf(Resources.claudeMcpNameSeparator) + Resources.claudeMcpNameSeparator.length);
    return tools.approvedTools.includes(tool) || (await ReadOnlyMcpTools.listAsync(tools, signal).catch((): readonly string[] => [])).includes(tool);
  }

  private static followsMode(permission: Parameters<CanUseTool>[2]): boolean {
    if (!Object.isUndefined(permission.matchedAskRule) || "requiresUserInteraction" in permission && permission.requiresUserInteraction === true)
      return false;
    const type = "decisionReasonType" in permission ? permission.decisionReasonType : undefined;
    return Object.isUndefined(type) ? Object.isUndefined(permission.decisionReason) : Resources.claudeModeReasonTypes.some(t => t === type);
  }

  public static askReasonOf(decisionReason: string | undefined, ruleTool: string | undefined, ruleContent: string | undefined): string | null {
    const reasons: string[] = [];
    const rule = Object.isUndefined(ruleTool) ? null : ClaudeAdapter.plainOf(Object.isUndefined(ruleContent) ? ruleTool
      : Resources.formatClaudeAskRuleContent(ruleTool, ruleContent));
    if (!Object.isNull(rule))
      reasons.push(Resources.formatClaudeAskRule(rule));
    const said = Object.isUndefined(decisionReason) ? null : ClaudeAdapter.plainOf(decisionReason);
    if (!Object.isNull(said))
      reasons.push(Resources.formatClaudeAskReason(said));
    return reasons.length === 0 ? null : ClaudeAdapter.cutOf(reasons.join(" "));
  }

  private static plainOf(text: string): string | null {
    const plain = text.replace(Resources.terminalEscapes, String.empty).replace(Resources.controlCharacters, " ").replace(Resources.spaceRuns, " ").trim();
    return plain.length === 0 ? null : plain;
  }

  private static cutOf(text: string): string {
    const cut = text.slice(0, Resources.maximumSummaryLength);
    return cut.isWellFormed() ? cut : cut.slice(0, -1);
  }

  private static mcpServerOf(toolName: string): string | null {
    const parts = toolName.split(Resources.claudeMcpNameSeparator);
    return parts.length === 3 && parts[0] === Resources.claudeMcpToolKind ? parts[1]! : null;
  }

  private static serversOf(request: TurnRequest, served: { url: string; token: string } | null, environment: Record<string, string | undefined>)
    : Record<string, McpServerConfig> {
    const servers: Record<string, McpServerConfig> = Object.fromEntries(request.sharedServers.map(t => [t.name,
      ClaudeAdapter.sharedServerOf(t, (variable: string) => request.sharedValues.valueOf(t.name, variable) ?? environment[variable])]));
    if (!Object.isNull(served))
      servers[ProtocolResources.mcpServerName] = ClaudeToolServer.of(served.url, served.token);
    return servers;
  }

  private static sharedServerOf(server: SharedMcpServerDefinition, valueOf: (variable: string) => string | undefined): McpServerConfig {
    const command = server.command;
    if (!Object.isNull(command))
      return { type: Resources.claudeStdioServerType, command: ClaudeAdapter.launch.program, args: ClaudeAdapter.launch.argumentsOf(command, server.arguments, server.variables),
        env: ClaudeAdapter.launch.environmentOf(Object.fromEntries(server.variables.flatMap(t => ClaudeAdapter.entryOf(t, valueOf(t))))) };
    const headers: Record<string, string> = Object.fromEntries(server.headers.map(t => [t.name, Resources.formatEnvironmentReference(t.variable)]));
    if (!Object.isNull(server.bearerVariable))
      headers[Resources.authorizationHeader] = Resources.formatBearerReference(server.bearerVariable);
    return { type: Resources.claudeHttpServerType, url: server.url!, headers };
  }

  private static entryOf(variable: string, value: string | undefined): [string, string][] {
    return Object.isUndefined(value) ? [] : [[variable, value]];
  }

  private static createSystemPrompt(role: string | null): { type: "preset"; preset: "claude_code"; append?: string } {
    if (Object.isNull(role))
      return { type: Resources.presetSystemPromptType, preset: Resources.claudeCodePreset };

    return { type: Resources.presetSystemPromptType, preset: Resources.claudeCodePreset, append: role };
  }

  private static fail(error: string): TurnResult {
    return new TurnResult(TurnOutcome.Failed, null, new ObservedSettings(Resources.claudeKindId, null, null, null), error);
  }
}
