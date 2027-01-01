/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { SemanticVersion } from "@noldova/context.text";
import {
  CheckerReach,
  Resources as CoreResources,
  type ForkRequest,
  type ILog,
  type IProviderAdapter,
  type IProviderApiKeys,
  type IProviderKindInstallation,
  type ISignInListener,
  type ISecretWait,
  type ITimer,
  type ITurnListener,
  NodeTimer,
  PlanReading,
  ProfileSearch,
  SessionCarry,
  SharedMcpRefusal,
  SignInCheck,
  TimeoutException,
  TurnDetail,
  type TurnRequest,
  TurnOutcome,
  TurnResult,
  TurnStart,
  type TurnSteer,
  type TurnTools,
  type TurnWake,
  type WakeTurn
} from "@noldova/teamrun.core";
import { RoleApplication,
  ApiKeyVendor,
  AuthStatus,
  DetailKind,
  ForkedSession,
  InstructionKey,
  ObservedSettings,
  OwnMcpServer,
  OwnMcpServerState,
  type Provider,
  ProviderKind,
  ProviderMode,
  ProviderContextWindows,
  ProviderModel,
  ProviderModelList,
  ProviderProfile,
  RequestedSettings,
  Resources as ProtocolResources,
  type MessageAttachment,
  SenderEnvironment,
  type SharedMcpServerDefinition,
  UsageResetAnswer
} from "@noldova/teamrun.protocol";

import { ExecutableNotFoundException } from "../../exceptions/executable-not-found.exception.js";
import { ModelListException } from "../../exceptions/model-list.exception.js";
import { ProviderRefusedException } from "../../exceptions/provider-refused.exception.js";
import { ProviderStoppedException } from "../../exceptions/provider-stopped.exception.js";
import { AppServerException } from "../../exceptions/app-server.exception.js";
import { SessionUnopenedException } from "../../exceptions/session-unopened.exception.js";
import { SignInException } from "../../exceptions/sign-in.exception.js";
import { SignOutException } from "../../exceptions/sign-out.exception.js";
import type { ICodexBackground } from "../../interfaces/i-codex-background.js";
import type { ICodexHold } from "../../interfaces/i-codex-hold.js";
import type { IExitHandler } from "../../interfaces/i-exit-handler.js";
import type { ILeftGit } from "../../interfaces/i-left-git.js";
import type { IOrphanSweep } from "../../interfaces/i-orphan-sweep.js";
import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import { CodexAccount } from "../../models/codex-account.js";
import { CodexCatalog } from "../../models/codex-catalog.js";
import { CodexIdleKeeping } from "../../models/codex-idle-keeping.js";
import { CodexKeptThread } from "../../models/codex-kept-thread.js";
import { CodexSandbox } from "../../models/codex-sandbox.js";
import { CodexServerChoice } from "../../models/codex-server-choice.js";
import { CodexThreadRelease } from "../../models/codex-thread-release.js";
import { CodexToolGrant } from "../../models/codex-tool-grant.js";
import { CodexVersionCheck } from "../../models/codex-version-check.js";
import { CommandSource } from "../../models/command-source.js";
import { LaunchReach } from "../../models/launch-reach.js";
import type { ProcessCommand } from "../../models/process-command.js";
import { ProcessOrigin } from "../../models/process-origin.js";
import { ProviderAbilityTable } from "../../models/provider-ability-table.js";
import type { ProviderTimings } from "../../models/provider-timings.js";
import type { ServedEndpoint } from "../../models/served-endpoint.js";
import { ThreadStartResult } from "../../models/thread-start-result.js";
import { Resources } from "../../resources.js";
import { CommandRefusal } from "../command-refusal.js";
import type { ExecutableVersionReader } from "../executables/executable-version.reader.js";
import { FailureDescriber } from "../failure-describer.js";
import { SessionLoss } from "../session-loss.js";
import { SessionFileCarry } from "../session-file-carry.js";
import { UsualFolder } from "../usual-folder.js";
import { ServedToolNames } from "../mcp/served-tool-names.js";
import { SharedMcpLaunch } from "../mcp/shared-mcp-launch.js";
import { AbortTimer } from "../process/abort-timer.js";
import { CommandRunner } from "../process/command-runner.js";
import { LeftGit } from "../process/left-git.js";
import { PowershellSession } from "../process/powershell-session.js";
import { ProcessTree } from "../process/process-tree.js";
import { AppServerClient } from "./app-server-client.js";
import { CodexActivity } from "./codex-activity.js";
import { ModelServer } from "../local/model-server.js";
import { ToolThinking } from "../local/tool-thinking.js";
import { CodexAppServerProgram } from "./codex-app-server-program.js";
import { CodexCommand } from "./codex-command.js";
import { CodexCompactionReader } from "./codex-compaction.reader.js";
import { CodexEnvironment } from "./codex-environment.js";
import { CodexItemReader } from "./codex-item.reader.js";
import type { CodexLeftAgents } from "./codex-left-agents.js";
import { CodexLogin } from "./codex-login.js";
import { CodexMoveEnds } from "./codex-move-ends.js";
import { CodexMoves } from "./codex-moves.js";
import { CodexRequestRouter } from "./codex-request-router.js";
import { Deadline } from "../deadline.js";
import { WorkSlots } from "../work-slots.js";
import { DeltaStream } from "../delta-stream.js";
import { CodexSubAgents } from "./codex-sub-agents.js";
import { CodexSessionFile } from "./codex-session-file.js";
import { CodexTasks } from "./codex-tasks.js";
import { CodexTurn } from "./codex-turn.js";
import { CodexModelDefaults } from "./codex-model-defaults.js";
import { CodexModelReader } from "./codex-model.reader.js";
import { CodexRateLimits } from "./codex-rate-limits.js";
import { CodexUsage } from "./codex-usage.js";
import { CodexServedSpeed } from "./codex-served-speed.js";
import { CodexSettingsChange } from "./codex-settings-change.js";
import { CodexSharedServerStatuses } from "./codex-shared-server-statuses.js";
import { CodexKeyDelivery } from "./codex-key-delivery.js";
import { CodexKeyStart } from "../../models/codex-key-start.js";
import { CodexKeyTicket } from "../../models/codex-key-ticket.js";
import { TokenTotals } from "../../models/token-totals.js";

export class CodexAdapter implements IProviderAdapter {
  private static readonly launch: SharedMcpLaunch = new SharedMcpLaunch();
  private static readonly modes: readonly ProviderMode[] = [
    new ProviderMode(Resources.codexReadOnlyMode, Resources.codexReadOnlyModeName, Resources.codexReadOnlyModeDescription, false, true),
    new ProviderMode(Resources.codexDefaultMode, Resources.codexDefaultModeName, Resources.codexDefaultModeDescription, false, false, true),
    new ProviderMode(Resources.codexFullAccessMode, Resources.codexFullAccessModeName, Resources.codexFullAccessModeDescription, true),
    new ProviderMode(Resources.codexPlanMode, Resources.codexPlanModeName, Resources.codexPlanModeDescription, false, true)];
  private static readonly defaultSandbox: CodexSandbox = new CodexSandbox(Resources.codexDefaultMode, Resources.workspaceWriteSandbox, Resources.onRequestApprovalPolicy);
  private static readonly sandboxes: readonly CodexSandbox[] = [
    new CodexSandbox(Resources.codexReadOnlyMode, Resources.readOnlySandbox, Resources.onRequestApprovalPolicy),
    CodexAdapter.defaultSandbox,
    new CodexSandbox(Resources.codexFullAccessMode, Resources.dangerFullAccessSandbox, Resources.neverApprovalPolicy),
    new CodexSandbox(Resources.codexPlanMode, Resources.readOnlySandbox, Resources.onRequestApprovalPolicy)];
  public readonly descriptor: ProviderKind;
  public readonly takesTeamRunTools: boolean = true;
  public readonly takesNotes: boolean = true;
  public readonly promptMaximumBytes: number = Resources.codexPromptMaximumBytes;
  public readonly profileSearch: ProfileSearch;
  public readonly modes: readonly ProviderMode[] = CodexAdapter.modes;
  public readonly defaultMode: string = Resources.codexDefaultMode;
  public readonly explorerUnavailable: string = Resources.codexExplorerUnavailable;
  public readonly planMode: string = Resources.codexPlanMode;
  public readonly installation?: IProviderKindInstallation;
  private readonly commands: CommandSource;
  private readonly baseEnvironment: NodeJS.ProcessEnv;
  private readonly clientInfo: AppServerClientInfo;
  private readonly starter: IProcessStarter;
  private readonly timings: ProviderTimings;
  private readonly versionReader: ExecutableVersionReader;
  private readonly serverProgram: CodexAppServerProgram | null;
  private readonly log: ILog | null;
  private readonly platform: string;
  private readonly sweep: IOrphanSweep;
  private readonly leftGit: ILeftGit;
  private readonly router: CodexRequestRouter = new CodexRequestRouter();
  private readonly itemReader: CodexItemReader = new CodexItemReader();
  private readonly clients: Map<string, Promise<AppServerClient>> = new Map();
  private readonly keys: Map<string, string> = new Map();
  private readonly leftKeys: Map<string, Set<string>> = new Map();
  private readonly reaches: Map<string, LaunchReach> = new Map<string, LaunchReach>();
  private readonly totals: Map<string, TokenTotals> = new Map();
  private readonly toldInstructions: Map<string, string> = new Map();
  private readonly reportedWindows: Map<string, number> = new Map();
  private readonly planningThreads: Set<string> = new Set();
  private readonly rateLimits: WeakMap<AppServerClient, CodexRateLimits> = new WeakMap();
  private readonly unsubscribed: WeakMap<AppServerClient, Set<string>> = new WeakMap();
  private readonly holds: WeakMap<AppServerClient, Map<string, ICodexHold>> = new WeakMap();
  private readonly starting: Set<AppServerClient> = new Set();
  private readonly taskLists: Set<CodexTasks | CodexSubAgents> = new Set();
  private readonly leftAgents: Set<CodexLeftAgents> = new Set();
  private readonly childThreads: Map<string, Map<string, JsonObject>> = new Map();
  private readonly pendingResults: Map<string, string[]> = new Map();
  private readonly queuedWakes: Map<WakeTurn, (client: AppServerClient, threadId: string) => Promise<string | null>> = new Map();
  private readonly threadLocks: Map<string, Promise<void>> = new Map();
  private readonly turnEnds: Map<CodexTurn, ((aborted: boolean) => Promise<void>)[]> = new Map();
  private readonly leased: AppServerClient[] = [];
  private readonly previousAccount: WeakSet<AppServerClient> = new WeakSet();
  private readonly retired: Set<AppServerClient> = new Set();
  private readonly trials: WorkSlots = new WorkSlots(Resources.codexTrialLimit);
  private readonly trialStarts: Map<Promise<AppServerClient>, string | null> = new Map();
  private readonly checks: WeakMap<AppServerClient, CodexVersionCheck> = new WeakMap();
  private readonly reading: Set<Promise<void>> = new Set();
  private readonly stopping: AbortController = new AbortController();
  private readonly timer: ITimer;
  private readonly idleTimer: ITimer;
  private readonly idle: Map<AppServerClient, Deadline> = new Map();
  private readonly clientProviders: WeakMap<AppServerClient, string> = new WeakMap();
  private readonly watched: WeakSet<AppServerClient> = new WeakSet();
  private readonly delivery: CodexKeyDelivery;
  private readonly keyStarts: Map<Promise<AppServerClient>, CodexKeyStart> = new Map();
  private readonly stops: Map<AppServerClient, Promise<void>> = new Map();
  private readonly releasing: Set<Promise<void>> = new Set();
  private readonly silences: Map<Deadline, ICodexBackground> = new Map();
  private readonly kept: Map<Deadline, CodexKeptThread> = new Map();
  private readonly releases: Set<CodexThreadRelease> = new Set();
  private readonly closing: Set<string> = new Set();
  private readonly apiKeys: IProviderApiKeys | null;
  private stopped: boolean = false;

  public constructor(
    command: ProcessCommand | null,
    baseEnvironment: NodeJS.ProcessEnv,
    clientInfo: AppServerClientInfo,
    starter: IProcessStarter,
    timings: ProviderTimings,
    versionReader: ExecutableVersionReader,
    timer: ITimer = new NodeTimer(),
    locate: () => ProcessCommand | null = CommandSource.none,
    installation: IProviderKindInstallation | null = null,
    log: ILog | null = null,
    platform: string = process.platform,
    sweep: IOrphanSweep = new ProcessTree(platform, new CommandRunner(starter), process.env, Resources.processListTimeout, timer, timings.stopGrace, undefined,
      PowershellSession.shared, undefined, log),
    idleTimer: ITimer = new NodeTimer(),
    serverProgram: CodexAppServerProgram | null = null,
    apiKeys: IProviderApiKeys | null = null,
    leftGit: ILeftGit = new LeftGit(platform, new CommandRunner(starter), process.env, Resources.processListTimeout, log)) {
    this.log = log;
    this.leftGit = leftGit;
    this.apiKeys = apiKeys;
    this.delivery = new CodexKeyDelivery(apiKeys);
    this.serverProgram = serverProgram;
    this.idleTimer = idleTimer;
    this.platform = platform;
    this.sweep = sweep;
    this.timer = timer;
    this.versionReader = versionReader;
    this.descriptor = new ProviderKind(Resources.codexKindId, Resources.codexDisplayName, true, true, null,
      new ProviderProfile(Resources.codexHomeVariable, null, UsualFolder.of(baseEnvironment, Resources.codexHomeVariable, Resources.codexHomeFolderName)),
      true, null, false, null, true, Resources.codexOwnMcpServersNote, ProviderAbilityTable.codex, false, false, undefined,
      Resources.codexOwnMcpServersShortNote, false, true, true, true, [ApiKeyVendor.OpenAI], true, [], true);
    this.profileSearch = new ProfileSearch(UsualFolder.places(baseEnvironment, Resources.codexHomeVariable, Resources.codexHomeFolderName),
      Resources.codexProfileEntries);
    this.commands = new CommandSource(command, locate);
    if (!Object.isNull(installation))
      this.installation = installation;
    this.baseEnvironment = baseEnvironment;
    this.clientInfo = clientInfo;
    this.starter = starter;
    this.timings = timings;
  }

  public get clientCount(): number {
    return this.clients.size + this.trialStarts.size + this.retired.size;
  }

  public async checkSignIn(provider: Provider): Promise<SignInCheck> {
    if (!Object.isNull(provider.serverAddress))
      return this.checkServer(provider.serverAddress);
    try {
      return await this.useClient(provider, async client => {
        const response = await client.request(Resources.accountReadMethod, { refreshToken: false }, this.timings.requestTimeout);
        const codexAccount = CodexAccount.fromJson(response, Resources.resultPath);
        if (Object.isNull(codexAccount)) {
          const needsSignIn = CodexAdapter.needsSignIn(response);
          return new SignInCheck(needsSignIn ? AuthStatus.LoggedOut : AuthStatus.LoggedIn, null, client.version, null, !needsSignIn);
        }

        return new SignInCheck(AuthStatus.LoggedIn, codexAccount.toIdentity(), client.version, null);
      });
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, null, CodexAdapter.describeFor(provider, error));
    }
  }

  public async checkFoundSignIn(provider: Provider): Promise<SignInCheck> {
    if (!Object.isNull(provider.serverAddress))
      return this.checkServer(provider.serverAddress);
    const command = this.commands.current;
    if (Object.isNull(command))
      return new SignInCheck(AuthStatus.Error, null, null, Resources.codexNotFound);
    const environment = CodexEnvironment.build(await this.starter.readEnvironmentAsync(this.baseEnvironment), provider.profileDir);
    const result = await new CommandRunner(this.starter, undefined, this.timer).run(
      command.withArguments(...Resources.codexLoginStatusArguments).withOrigin(this.originOf(provider)), environment, this.timings.signInCheckTimeout);
    if (result.exitCode === 0)
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    return new SignInCheck(result.exitCode === 1 && !result.timedOut ? AuthStatus.LoggedOut : AuthStatus.Error, null, null, null);
  }

  private checkServer(address: string): Promise<SignInCheck> {
    return Object.isNull(this.commands.current) ? Promise.resolve(new SignInCheck(AuthStatus.Error, null, null, Resources.codexNotFound))
      : ModelServer.checkAsync(address);
  }

  public async listModels(provider: Provider | null, _refresh: boolean = false, workingDirectory: string | null = null,
    wait: ISecretWait | null = null): Promise<ProviderModelList> {
    if (!Object.isNull(provider) && !Object.isNull(provider.serverAddress))
      return ModelServer.listAsync(provider.serverAddress, CodexAdapter.modes, Resources.codexDefaultMode, ToolThinking.codex);
    return this.useClient(provider, async client => {
      const catalog = await this.readCatalog(client, workingDirectory,
        t => CodexAdapter.withWindows(t, this.reportedWindows.get(CodexAdapter.windowKey(provider, t.id)) ?? null));
      return new ProviderModelList(catalog.models, await this.readSignedIn(client), false, null, false, CodexAdapter.modes, Resources.codexDefaultMode,
        false, null, Object.isNull(catalog.defaults));
    }, null, wait);
  }

  private async readCatalog(client: AppServerClient, workingDirectory: string | null,
    map: (model: ProviderModel) => ProviderModel = t => t): Promise<CodexCatalog> {
    const models = (await this.readModels(client)).map(map);
    const defaults = await this.readModelDefaults(client, workingDirectory);
    return new CodexCatalog(defaults?.applyTo(models) ?? models, defaults);
  }

  public async signIn(provider: Provider, signal: AbortSignal, listener: ISignInListener): Promise<void> {
    const ticket = this.delivery.ticketOf(provider, signal);
    try {
      this.delivery.check(ticket);
      const check = this.checkCurrent(provider, ticket);
      if (!Object.isNull(check))
        await CodexAdapter.waitUnlessAborted(check, signal);
      CodexAdapter.throwIfAborted(signal);
      const client = await CodexAdapter.untilAborted(this.connect(provider, ticket), signal);
      await this.useLeased(client, () => this.signInOn(client, signal, listener, CodexKeyDelivery.isKeyed(provider)));
      await this.retireOtherAsync(provider);
    }
    catch (error) {
      throw CodexAdapter.hiddenFor(provider, error);
    }
  }

  public async signOut(provider: Provider): Promise<void> {
    if (Object.isNull(provider.apiKeyId) || !Object.isNull(provider.serverAddress)) {
      await this.useClient(provider, client => client.request(Resources.logoutMethod, null, this.timings.requestTimeout));
      await this.retireOtherAsync(provider);
      return;
    }
    const command = this.commands.current;
    if (Object.isNull(command))
      throw new ExecutableNotFoundException(Resources.codexNotFound);
    const environment = CodexEnvironment.build(await this.starter.readEnvironmentAsync(this.baseEnvironment), provider.profileDir);
    const result = await new CommandRunner(this.starter, undefined, this.timer).run(
      command.withArguments(Resources.codexLogoutArgument).withOrigin(this.originOf(provider)), environment, this.timings.signInCheckTimeout);
    if (result.timedOut)
      throw new TimeoutException(Resources.formatCodexSignOutTimedOut(this.timings.signInCheckTimeout));
    if (!result.succeeded)
      throw new SignOutException(Resources.formatCodexSignOutFailed(String.isNullOrWhitespace(result.output) ? null : result.output));
    await this.retireOtherAsync(provider);
  }

  private async retireOtherAsync(provider: Provider): Promise<void> {
    const key = CodexAdapter.serverKey(CodexAdapter.profileOf(provider), !CodexAdapter.keepsOwnServers(provider));
    const starting = this.clients.get(key);
    if (Object.isUndefined(starting))
      return;
    this.clients.delete(key);
    const client = await starting.catch(() => null);
    if (Object.isNull(client))
      return;
    const holds = this.holds.get(client);
    this.previousAccount.add(client);
    this.retire(client);
    for (const [idle, kept] of this.kept)
      if (holds?.get(kept.threadId) === kept.held) {
        kept.held.reload = true;
        this.endKept(idle);
      }
  }

  private async signInOn(client: AppServerClient, signal: AbortSignal, listener: ISignInListener, isKeyed: boolean): Promise<void> {
    if (!Object.isNull(await CodexAdapter.untilAborted(this.readAccount(client), signal)))
      return;
    if (isKeyed)
      throw new SignInException(Resources.codexKeyLoginRefused);
    CodexAdapter.throwIfAborted(signal);
    const login = new CodexLogin(client, this.timings.abortGrace);
    const notifications = client.subscribe(login);
    const exits = client.subscribeExit(login);
    const cancel = (): void => void login.cancel();
    signal.addEventListener(Resources.abortEvent, cancel, { once: true });
    try {
      const starting = client.request(Resources.loginStartMethod, { [Resources.typeField]: Resources.chatGptLoginType }, this.timings.requestTimeout).then(t => {
        const response = JsonReader.fromValue(t, Resources.resultPath);
        login.begin(response.readNonBlankString(Resources.loginIdField));
        return response;
      });
      void starting.catch(() => undefined);
      try {
        const response = await Promise.race([starting, login.wait().then(() => starting)]);
        const page = response.readNonBlankString(Resources.authUrlField);
        if (!CodexAdapter.isSignInPage(page))
          throw new SignInException(Resources.codexSignInPageRefused);
        if (!signal.aborted)
          listener.openLink(page);
        await login.wait();
      }
      catch (error) {
        await login.cancel();
        throw error;
      }
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, cancel);
      exits[Symbol.dispose]();
      notifications[Symbol.dispose]();
    }
  }

  public async askIsolated(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null> {
    const result = await this.runTurn(request, listener, signal);
    return !result.isSent && CodexAdapter.isBefore(result.observed.harnessVersion, Resources.codexIsolatedVersion) ? null : result;
  }

  public async checkerReachAsync(): Promise<CheckerReach> {
    const command = this.commands.current;
    if (Object.isNull(command) || !Resources.codexCheckingPlatforms.includes(this.platform))
      return CheckerReach.None;
    const version = await this.versionReader.read(command, this.baseEnvironment, this.stopping.signal);
    return CodexAdapter.isAtLeast(version, Resources.codexCheckingVersion) ? CheckerReach.Material : CheckerReach.None;
  }

  public async runTurn(asked: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const command = CodexCommand.of(asked);
    const refused = Object.isNull(command) ? CommandRefusal.of(this.descriptor.displayName, asked, t => Resources.codexCommandNames.includes(t)
      || t.startsWith(Resources.codexPromptCommandPrefix) ? Resources.codexListedCommandsAbility : null) : null;
    if (!Object.isNull(command) || !Object.isNull(refused))
      listener.onCommandAlone?.();
    if (!Object.isNull(refused))
      return CodexAdapter.noteOnlyAsync(listener, refused, asked.resumeNativeSessionId);
    if (!Object.isNull(command) && !command.isReview)
      return this.runThreadCommand(asked, command, listener, signal);
    const ticket = this.delivery.ticketOf(asked.provider, signal, listener.secretWait ?? null);
    let request: TurnRequest;
    try {
      this.delivery.check(ticket);
      request = await ModelServer.withModelAsync(asked, ToolThinking.codex, signal);
    }
    catch (error) {
      return signal.aborted ? CodexAdapter.stoppedBeforeStart(null) : CodexAdapter.failUnsent(asked, CodexAdapter.describeFor(asked.provider, error), null);
    }
    if (!Object.isNull(request.tools) && Object.isNull(request.tools.endpoint))
      return CodexAdapter.failUnsent(request, Resources.formatToolsNotServed(this.descriptor.displayName), null);
    return this.runOnServer(request, ticket, listener, signal);
  }

  private async runOnServer(request: TurnRequest, ticket: CodexKeyTicket, listener: ITurnListener, signal: AbortSignal,
    isTried: boolean = false, loss: SessionLoss | null = null): Promise<TurnResult> {
    let connecting: Promise<AppServerClient>;
    let client: AppServerClient;
    try {
      const check = this.checkCurrent(request.provider, ticket);
      if (!Object.isNull(check) && !await CodexAdapter.waitUnlessAborted(check, signal))
        return CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId);
      connecting = this.connect(request.provider, ticket);
      client = await (ticket.wait?.untilStoppedAsync(connecting) ?? connecting);
    }
    catch (error) {
      return signal.aborted ? CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId) : CodexAdapter.failUnsent(request, CodexAdapter.describeFor(request.provider, error), null);
    }

    const lease = this.lease(client);
    let result: TurnResult | null;
    try {
      result = await this.runTurnOnClient(client, request, listener, signal, isTried, loss);
    }
    finally {
      lease[Symbol.dispose]();
    }
    if (!Object.isNull(result))
      return result;

    this.forget(CodexAdapter.keyOf(request.provider), connecting);
    return this.runAfterStopAsync(request, ticket, listener, signal);
  }

  private async runAfterStopAsync(request: TurnRequest, ticket: CodexKeyTicket, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    let loss: SessionLoss | null;
    try {
      loss = await this.useTrialServerAsync(request.provider, ticket, signal, t => this.tryResumeAsync(t, request, signal));
      this.delivery.check(ticket);
      signal.throwIfAborted();
      if (!Object.isNull(loss))
        await this.showResultsAsync(request.provider, String(request.resumeNativeSessionId), listener);
    }
    catch (error) {
      if (signal.aborted)
        return CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId);
      const reason = CodexAdapter.describeFor(request.provider, SessionUnopenedException.reasonOf(error));
      return error instanceof SessionUnopenedException ? CodexAdapter.failUnopened(request, reason, null) : CodexAdapter.failUnsent(request, reason, null);
    }
    return Object.isNull(loss) ? this.runOnServer(request, ticket, listener, signal, true)
      : this.runOnServer(request.withoutSession(), ticket, listener, signal, false, loss);
  }

  private async tryResumeAsync(client: AppServerClient, request: TurnRequest, signal: AbortSignal): Promise<SessionLoss | null> {
    const servers = await this.serversOffFor(client, request);
    await this.checkServerRouting(client, request);
    const threadId = String(request.resumeNativeSessionId);
    const params = { ...CodexAdapter.createThreadParams(request.workingDirectory, request.requested, servers), [Resources.threadIdField]: threadId };
    try {
      await this.openExisting(client, Resources.threadResumeMethod, params, threadId, signal);
      return null;
    }
    catch (error) {
      if (request.requiresSession || !SessionLoss.isSaidIn(FailureDescriber.describe(error), threadId) || !await SessionLoss.canBeJudgedInAsync(request.workingDirectory))
        throw new SessionUnopenedException(error);
      return new SessionLoss(threadId, CodexAdapter.describeFor(request.provider, error));
    }
  }

  private async useTrialServerAsync<T>(provider: Provider | null, ticket: CodexKeyTicket, signal: AbortSignal | null,
    work: (client: AppServerClient) => Promise<T>): Promise<T> {
    const slot = await this.trials.takeAsync(signal);
    const start = this.delivery.startOf(ticket, provider, true);
    const starting = this.startTrialAsync(provider, ticket, start, signal);
    this.trialStarts.set(starting, provider?.id ?? null);
    void this.freeAfterExitAsync(starting, start, slot);
    const client = Object.isNull(signal) ? await starting : await this.startedUnlessAbortedAsync(starting, start, signal);
    try {
      return await this.useLeased(client, () => {
        this.retire(client);
        signal?.throwIfAborted();
        return Object.isNull(signal) ? work(client) : CodexAdapter.untilAborted(work(client), signal);
      });
    }
    finally {
      await this.stops.get(client);
    }
  }

  private async startTrialAsync(provider: Provider | null, ticket: CodexKeyTicket, start: CodexKeyStart, signal: AbortSignal | null): Promise<AppServerClient> {
    signal?.throwIfAborted();
    this.delivery.check(ticket);
    return this.startClient(provider, this.originOf(provider), CodexAdapter.keepsOwnServers(provider), CodexAdapter.serverArgumentsOf(provider), start);
  }

  private async startedUnlessAbortedAsync(starting: Promise<AppServerClient>, start: CodexKeyStart, signal: AbortSignal): Promise<AppServerClient> {
    try {
      return await CodexAdapter.untilAborted(starting, signal);
    }
    catch (error) {
      start.end();
      for (const client of start.clients)
        void this.stopQuietlyAsync(client);
      throw error;
    }
  }

  private async freeAfterExitAsync(starting: Promise<AppServerClient>, start: CodexKeyStart, slot: Disposable): Promise<void> {
    await Promise.allSettled([starting]);
    this.trialStarts.delete(starting);
    await start.waitForExitAsync();
    slot[Symbol.dispose]();
  }

  private async forkOnServerAsync(client: AppServerClient, provider: Provider | null, ticket: CodexKeyTicket, signal: AbortSignal | null,
    fork: (client: AppServerClient) => Promise<string>): Promise<string> {
    try {
      return await fork(client);
    }
    catch (error) {
      if (client.isAlive || (!Object.isNull(signal) && signal.aborted))
        throw error;
      return this.useTrialServerAsync(provider, ticket, signal, fork);
    }
  }

  private failBefore(error: unknown, client: AppServerClient, request: TurnRequest, signal: AbortSignal, isTried: boolean): TurnResult | null {
    if (signal.aborted)
      return CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId);
    if (this.goesOnAfter(client, request, isTried))
      return null;
    const reason = CodexAdapter.describeFor(request.provider, SessionUnopenedException.reasonOf(error));
    return error instanceof SessionUnopenedException || isTried && !client.isAlive ? CodexAdapter.failUnopened(request, reason, client.version)
      : CodexAdapter.failUnsent(request, reason, client.version);
  }

  private goesOnAfter(client: AppServerClient, request: TurnRequest, isTried: boolean): boolean {
    return !isTried && !Object.isNull(request.resumeNativeSessionId) && !request.compacts && !client.isAlive && !this.stopped;
  }

  private serversOffFor(client: AppServerClient, request: TurnRequest): Promise<readonly string[] | null> {
    return request.isolated ? this.readMcpServers(client, request.workingDirectory)
      : this.readServersToTurnOff(client, request.provider, request.workingDirectory);
  }

  private async runThreadCommand(request: TurnRequest, command: CodexCommand, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const threadId = request.resumeNativeSessionId;
    if (Object.isNull(threadId))
      return CodexAdapter.noteOnlyAsync(listener, Resources.formatCodexCommandNeedsSession(command.shown), null);
    if (command.name === Resources.codexRenameCommand && command.argument.length === 0)
      return CodexAdapter.noteOnlyAsync(listener, Resources.codexRenameNeedsName, threadId);
    const ticket = this.delivery.ticketOf(request.provider, signal, listener.secretWait ?? null);
    let nativeSessionId: string;
    try {
      nativeSessionId = await this.useClient(request.provider, async client => {
        signal.throwIfAborted();
        if (command.name === Resources.codexArchiveCommand) {
          await this.prepareBackgroundAsync(client, threadId, null, listener, signal);
          await this.closeSessions([threadId]);
          if (this.silencesOf(threadId).length === 0)
            await this.waitForReleasesAsync(threadId, signal);
        }
        const release = await this.lockThread(threadId, true, signal);
        try {
          signal.throwIfAborted();
          if (command.name === Resources.codexArchiveCommand) {
            await this.takeWakesAsync(client, threadId);
            await this.showResultsAsync(request.provider, threadId, listener);
          }
          await this.unloadPreviousAsync(client, threadId, signal);
          if (command.name !== Resources.codexForkCommand)
            return await this.runOnThread(client, request, command, threadId, signal);
          const fork = await this.forkOnServerAsync(client, request.provider, ticket, signal, t => this.runOnThread(t, request, command, threadId, signal));
          await this.showResultsAsync(request.provider, threadId, listener);
          return fork;
        }
        finally {
          release();
        }
      }, signal, listener.secretWait ?? null);
    }
    catch (error) {
      return signal.aborted ? CodexAdapter.stoppedCommand(threadId) : CodexAdapter.failedCommand(threadId, CodexAdapter.describeFor(request.provider, error));
    }
    const note = command.name === Resources.codexForkCommand ? Resources.codexForked
      : command.name === Resources.codexRenameCommand ? Resources.formatCodexRenamed(command.argument) : Resources.codexArchived;
    return CodexAdapter.noteOnlyAsync(listener, note, nativeSessionId);
  }

  private async runOnThread(client: AppServerClient, request: TurnRequest, command: CodexCommand, threadId: string, signal: AbortSignal): Promise<string> {
    switch (command.name) {
      case Resources.codexForkCommand: {
        if (!Object.isNull(request.provider) && CodexAdapter.isKeyed(request.provider))
          await this.checkKeyRouteAsync(client, request.workingDirectory);
        const servers = await this.readServersToTurnOff(client, request.provider, request.workingDirectory);
        const params = { ...CodexAdapter.createThreadParams(request.workingDirectory, request.requested, servers), [Resources.threadIdField]: threadId };
        return (await this.openExisting(client, Resources.threadForkMethod, params, threadId, signal)).threadId;
      }
      case Resources.codexRenameCommand:
        await this.renameThread(client, threadId, command.argument, signal);
        return threadId;
      default:
        await this.archiveThreadAsync(client, threadId, signal);
        return threadId;
    }
  }

  private async archiveThreadAsync(client: AppServerClient, threadId: string, signal: AbortSignal | null): Promise<void> {
    for (let tries = 1; ; tries += 1) {
      CodexAdapter.throwIfStopped(signal);
      try {
        await client.request(Resources.threadArchiveMethod, { [Resources.threadIdField]: threadId }, this.timings.requestTimeout);
        return;
      }
      catch (error) {
        if (!CodexAdapter.isBusyRefusal(error) || tries >= Resources.resumeRetryCount)
          throw error;
      }
      await delay(this.timings.resumeRetryDelay, undefined, Object.isNull(signal) ? {} : { signal });
    }
  }

  private static isBusyRefusal(error: unknown): boolean {
    return error instanceof AppServerException
      && (error.error.code === Resources.codexInternalErrorCode || error.error.message.includes(Resources.activeWriterMarker));
  }

  private async renameThread(client: AppServerClient, threadId: string, name: string, signal: AbortSignal): Promise<void> {
    const params = { [Resources.threadIdField]: threadId, [Resources.nameField]: name };
    try {
      await client.request(Resources.threadNameSetMethod, params, this.timings.requestTimeout);
    }
    catch (error) {
      if (!FailureDescriber.describe(error).includes(Resources.threadNotFoundMarker))
        throw error;
      signal.throwIfAborted();
      try {
        await client.request(Resources.threadUnarchiveMethod, { [Resources.threadIdField]: threadId }, this.timings.requestTimeout);
      }
      catch {
        throw error;
      }
      signal.throwIfAborted();
      await client.request(Resources.threadNameSetMethod, params, this.timings.requestTimeout);
    }
  }

  private static async noteOnlyAsync(listener: ITurnListener, note: string, nativeSessionId: string | null): Promise<TurnResult> {
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, note, null, null));
    return new TurnResult(TurnOutcome.Completed, nativeSessionId, new ObservedSettings(Resources.codexKindId, null, null, null), null);
  }

  private async runTurnOnClient(client: AppServerClient, request: TurnRequest, listener: ITurnListener, signal: AbortSignal,
    isTried: boolean, loss: SessionLoss | null): Promise<TurnResult | null> {
    if (request.isolated && CodexAdapter.isBefore(client.version, Resources.codexIsolatedVersion))
      return CodexAdapter.failUnsent(request, Resources.codexNotIsolated, client.version);
    const wanted = request.requested;
    let model: ProviderModel | undefined;
    let isListed = false;
    let catalog: CodexCatalog | null = null;
    try {
      const models = await this.readModels(client);
      const defaults = await this.readModelDefaults(client, request.workingDirectory);
      catalog = new CodexCatalog(defaults?.applyTo(models) ?? models, defaults);
      model = catalog.models.find(t => t.matches(wanted.model));
      isListed = models.some(t => t.id === model?.id);
    }
    catch (error) {
      if (!Object.isNull(wanted.effort) || !Object.isNull(wanted.speed))
        return this.failBefore(error, client, request, signal, isTried);
    }
    if (!Object.isNull(wanted.effort) && isListed && !Object.isNullOrUndefined(model?.effortLevels) && !model.effortLevels.includes(wanted.effort)
      && wanted.effort !== model.configuredEffort)
      return CodexAdapter.failUnsent(request, Resources.formatUnknownEffort(wanted.effort, model.displayName), null);
    const listed = model?.speeds.some(t => t.id === wanted.speed) === true;
    const requested = new RequestedSettings(wanted.kind, wanted.model, wanted.effort, listed ? wanted.speed : CodexAdapter.keepsThread(request) ? null : model?.defaultSpeed ?? null, wanted.mode,
      wanted.planFirst, wanted.contextWindow);

    const tools = await ServedToolNames.listAsync(request.tools, signal);
    let servers: readonly string[] | null;
    try {
      servers = await this.serversOffFor(client, request);
    }
    catch (error) {
      return this.failBefore(error, client, request, signal, isTried);
    }
    const params = CodexAdapter.threadKeyOf(request, requested, servers);
    const notes = await this.prepareBackgroundAsync(client, request.resumeNativeSessionId, requested, listener, signal);
    for (const note of notes)
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, note, null, null));
    await this.reloadIfChanged(client, request.resumeNativeSessionId, tools, params, signal);
    const release = await this.lockThread(request.resumeNativeSessionId, true, signal);
    if (signal.aborted) {
      release();
      return CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId);
    }
    const statuses = new CodexSharedServerStatuses(request.provider?.id ?? this.descriptor.id, request.provider?.label ?? this.descriptor.displayName,
      request.sharedServers.map(t => t.name), listener);
    const subscription = client.subscribe(statuses, listener);
    try {
      if (!Object.isNull(request.resumeNativeSessionId))
        await this.takeWakesAsync(client, request.resumeNativeSessionId);
      try {
        await this.unloadPreviousAsync(client, request.resumeNativeSessionId, signal);
      }
      catch (error) {
        if (signal.aborted)
          return CodexAdapter.stoppedBeforeStart(request.resumeNativeSessionId);
        throw error;
      }
      return await this.runLockedTurn(client, request, requested, listener, signal, statuses, tools, servers, params, isTried, catalog, loss, notes);
    }
    finally {
      subscription[Symbol.dispose]();
      release();
    }
  }

  private async runLockedTurn(client: AppServerClient, request: TurnRequest, requested: RequestedSettings,
    listener: ITurnListener, signal: AbortSignal, statuses: CodexSharedServerStatuses, tools: readonly string[] | null, servers: readonly string[] | null,
    params: string, isTried: boolean, catalog: CodexCatalog | null, loss: SessionLoss | null, notes: readonly string[]): Promise<TurnResult | null> {
    let keyLabel: string | null;
    try {
      keyLabel = await this.readKeyLabel(request.provider);
    }
    catch (error) {
      return CodexAdapter.failUnsent(request, FailureDescriber.describe(error), client.version);
    }
    const endpoint = request.tools?.endpoint ?? null;
    const resumed = this.holdHeld(client, request.resumeNativeSessionId);
    const kept = resumed?.token ?? null;
    const grant = new CodexToolGrant();
    if (!Object.isNull(endpoint)) {
      if (Object.isNull(kept))
        grant.issue(endpoint);
      else
        grant.keep(endpoint.url, kept);
    }
    let started: ThreadStartResult | null;
    let settings: CodexSettingsChange | null = null;
    let resumes = true;
    try {
      if (!Object.isNull(resumed) && !request.compacts)
        settings = await this.changesFor(client, resumed, requested, request.workingDirectory, catalog);
      await this.checkServerRouting(client, request);
      started = await this.openThread(client, request, requested, servers, listener, grant.connection, () => {
        resumes = false;
        if (!Object.isNull(endpoint) && !Object.isNull(kept))
          grant.issue(endpoint);
        return grant.connection;
      }, loss, signal);
    }
    catch (error) {
      grant.revoke();
      await this.unholdResumed(client, request.resumeNativeSessionId, resumed);
      return resumes ? this.failBefore(error, client, request, signal, isTried)
        : CodexAdapter.failUnsent(request, CodexAdapter.describeFor(request.provider, error), client.version);
    }

    if (Object.isNull(started)) {
      grant.revoke();
      await this.unholdResumed(client, request.resumeNativeSessionId, resumed);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, CoreResources.nothingToCompact, null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings(this.descriptor.id, null, null, client.version), null);
    }
    if ((!Object.isNull(request.provider) && !Object.isNull(request.provider.serverAddress) && started.modelProvider !== Resources.codexServerProviderId)
      || (!Object.isNull(request.provider) && CodexAdapter.isKeyed(request.provider) && started.modelProvider !== Resources.codexOpenAiProviderId)) {
      grant.revoke();
      await this.unholdResumed(client, request.resumeNativeSessionId, resumed);
      return CodexAdapter.failUnsent(request, !Object.isNull(request.provider) && CodexAdapter.isKeyed(request.provider) ? Resources.codexKeyRouteOverridden
        : Resources.formatCodexProviderOverridden(started.modelProvider), client.version);
    }
    const keepsRules = !request.leavesSecretFiles || CodexAdapter.isAtLeast(client.version, Resources.codexCheckingVersion);
    if (request.isolated && !(started.isIsolated && keepsRules)) {
      grant.revoke();
      await this.release(client, started.threadId, false);
      return CodexAdapter.failUnsent(request, Resources.codexNotIsolated, client.version);
    }
    if (signal.aborted) {
      const opened = started.threadId === request.resumeNativeSessionId ? resumed : null;
      if (Object.isNull(opened))
        await this.unholdResumed(client, request.resumeNativeSessionId, resumed);
      return this.leaveUnsentAsync(client, started.threadId, opened, new ObservedSettings(this.descriptor.id, null, null, null), grant);
    }
    if (started.threadId === request.resumeNativeSessionId && !Object.isNull(kept) && !Object.isNull(endpoint) && !endpoint.adopt(kept)) {
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.codexToolsAwaitTasks, null, null));
      this.log?.write(Resources.formatCodexHeldTokenRefused(started.threadId));
    }

    await listener.onStartedAsync(new TurnStart(started.threadId, started.threadId === request.resumeNativeSessionId,
      Object.isNull(request.instructions) ? null : RoleApplication.Instructions));
    resumes = started.threadId === request.resumeNativeSessionId;
    const held = resumes ? resumed : null;
    const changes = resumes ? settings : null;
    const model = changes?.model ?? started.model;
    const effort = changes?.effort ?? started.reasoningEffort;
    const served = CodexServedSpeed.of(requested.speed, Object.isUndefined(changes?.serviceTier) ? started.serviceTier : undefined);
    const observed = new ObservedSettings(this.descriptor.id, model, effort, client.version, false, served.speed, served.unavailable);
    await listener.onObservedAsync(observed);
    await client.runInOrderAsync(() => statuses.followAsync(started.threadId));

    const serverAddress = request.provider?.serverAddress ?? null;
    const turn = new CodexTurn(started.threadId, listener, observed, this.itemReader, new DeltaStream(listener, this.timings.streamInterval), keyLabel,
      serverAddress, started.modelProvider, requested.speed, request.isolated && request.leavesSecretFiles);
    const sender = resumes ? resumed?.sender ?? null : null;
    if (!Object.isNull(sender) && !request.adoptSender(sender))
      await client.runInOrderAsync(() => this.refuseSenderAsync(listener, turn.threadId));
    if (!resumes)
      await this.unholdResumed(client, request.resumeNativeSessionId, resumed);
    if (!resumes && !Object.isNull(request.instructions))
      this.toldInstructions.set(turn.threadId, request.instructions);
    const before = this.totals.get(turn.threadId) ?? (resumes ? null : TokenTotals.zero);
    const prompt = resumes ? request.prompt : request.freshPrompt ?? request.prompt;
    const resultKey = resumes ? CodexAdapter.resultKey(request.provider?.id, started.threadId) : null;
    const results = Object.isNull(resultKey) ? [] : this.pendingResults.get(resultKey) ?? [];
    const input = request.compacts ? null : CodexAdapter.inputOf(prompt, request.attachments, [...notes, ...results]);
    const stale = resumes && !Object.isNull(resumed) && !Object.isNull(request.instructions) && resumed.instructions !== request.instructions
      ? CodexAdapter.changedInstructionsOf(request.instructions, request.instructionEdits) : null;
    const review = CodexCommand.of(request)?.reviewTargetWith(stale) ?? null;
    if (Object.isNull(held))
      this.reaches.set(turn.threadId, LaunchReach.of(request, CodexAdapter.keepsOwnServers(request.provider)));
    return this.runTurnOnThread(client, turn, listener, input, before, signal, grant, grant.connection?.token ?? null,
      SenderEnvironment.read(request.environment), tools, held, this.collaborationOf(requested, started, model, effort),
      !resumes && Object.isNull(requested.contextWindow) && !Object.isNull(started.model) ? CodexAdapter.windowKey(request.provider, started.model) : null,
      requested.mode, requested.planFirst, requested.model, requested.effort, CodexAdapter.tierOf(requested.speed), request.workingDirectory, params, changes, review, CodexAdapter.rootsOf(request),
      request.instructionEdits, !Object.isNull(request.requested.speed), request.instructions, resultKey, request.confirmSending);
  }

  private async leaveUnsentAsync(client: AppServerClient, threadId: string, held: ICodexHold | null, observed: ObservedSettings,
    grant: CodexToolGrant): Promise<TurnResult> {
    if (Object.isNull(held)) {
      this.reaches.delete(threadId);
      await this.release(client, threadId, false);
    }
    else
      await this.unhold(client, threadId, held, false);
    grant.revoke();
    return new TurnResult(TurnOutcome.Interrupted, threadId, observed, null, null, null, null, null, false);
  }

  private async changesFor(client: AppServerClient, held: ICodexHold, requested: RequestedSettings, workingDirectory: string,
    known: CodexCatalog | null): Promise<CodexSettingsChange | null> {
    const model = requested.model;
    const effort = requested.effort;
    const tier = CodexAdapter.tierOf(requested.speed);
    const isModelLeft = Object.isNull(model) && (held.isUnsure || !Object.isNull(held.model));
    const isEffortLeft = Object.isNull(effort) && (held.isUnsure || isModelLeft || !Object.isNull(held.effort));
    const needsTier = Object.isUndefined(tier) && (held.isUnsure || held.isSpeedChosen);
    const catalog = known ?? (isModelLeft || isEffortLeft || needsTier ? await this.readCatalog(client, workingDirectory) : null);
    const isTierLeft = needsTier || Object.isUndefined(tier) && !Object.isUndefined(held.serviceTier) && !Object.isNull(catalog);
    const resolved = model ?? catalog?.models.find(t => t.isDefault)?.id;
    const chosen = catalog?.models.find(t => t.id === resolved);
    return CodexSettingsChange.of(held, isModelLeft ? resolved : model, isEffortLeft ? chosen?.configuredEffort ?? chosen?.defaultEffort : effort,
      isTierLeft ? CodexAdapter.tierOf(chosen?.defaultSpeed ?? Resources.codexStandardTier) : tier, workingDirectory);
  }

  public listOwnMcpServers(provider: Provider | null): Promise<readonly OwnMcpServer[]> {
    return this.useClient(provider, async client => {
      const servers = JsonReader.fromValue(await this.readMcpServerEntries(client, provider?.profileDir ?? homedir()));
      return Object.keys(servers.toJson()).filter(t => t !== ProtocolResources.mcpServerName).map(t => {
        const server = servers.readObject(t);
        return new OwnMcpServer(t, server.hasField(Resources.enabledSetting) && !server.readBoolean(Resources.enabledSetting) ? OwnMcpServerState.Disabled
          : OwnMcpServerState.Enabled);
      });
    });
  }

  public async readCompaction(provider: Provider | null, nativeSessionId: string): Promise<string | null> {
    return await CodexCompactionReader.read(this.homeOf(provider), nativeSessionId);
  }

  public async carrySession(from: Provider | null, to: Provider, nativeSessionId: string): Promise<SessionCarry> {
    if (this.silencesOf(nativeSessionId).length > 0)
      return SessionCarry.Held;
    for (const [idle, kept] of [...this.kept].filter(([, t]) => t.threadId === nativeSessionId)) {
      kept.held.reload = true;
      this.endKept(idle);
    }
    await Promise.all([...this.releases].filter(t => t.threadId === nativeSessionId).map(t => t.done.promise));
    try {
      const home = this.homeOf(from);
      const file = await CodexSessionFile.find(home, nativeSessionId);
      return !Object.isNull(file) && await SessionFileCarry.copy(home, to.profileDir, file) ? SessionCarry.Carried : SessionCarry.Unread;
    }
    catch (error) {
      this.log?.write(Resources.formatSessionNotCarried(Resources.codexDisplayName, nativeSessionId, FailureDescriber.describe(error)));
      return SessionCarry.Unread;
    }
  }

  private homeOf(provider: Provider | null): string {
    return provider?.profileDir ?? UsualFolder.of(this.baseEnvironment, Resources.codexHomeVariable, Resources.codexHomeFolderName);
  }

  public async readPlanUsage(provider: Provider | null): Promise<PlanReading | null> {
    if (!Object.isNull(provider) && (!Object.isNull(provider.serverAddress) || !Object.isNull(provider.apiKeyId)))
      return null;
    try {
      return await this.useClient(provider, async client => {
        const answer = JsonReader.fromValue(await client.request(Resources.rateLimitsReadMethod, null, this.timings.requestTimeout), Resources.resultPath).toJson();
        const windows = this.rateLimitsOf(client).read(answer[Resources.rateLimitsField]);
        return Object.isNull(windows) ? null : new PlanReading(windows, null, CodexRateLimits.resetsOf(answer[Resources.resetCreditsField]));
      });
    }
    catch {
      return null;
    }
  }

  public async useUsageResetAsync(provider: Provider, resetId: string | null, attemptKey: string): Promise<UsageResetAnswer> {
    if (!Object.isNull(provider.serverAddress) || !Object.isNull(provider.apiKeyId))
      return UsageResetAnswer.NoneLeft;
    return this.useClient(provider, async client => {
      const params = { [Resources.idempotencyKeyField]: attemptKey, ...Object.isNull(resetId) ? {} : { [Resources.creditIdField]: resetId } };
      const outcome = JsonReader.fromValue(await CodexAdapter.consumeAsync(client, params, this.timings.requestTimeout), Resources.resultPath)
        .readString(Resources.outcomeField);
      const known = Resources.codexResetAnswers.get(outcome);
      if (Object.isUndefined(known))
        throw new ArgumentOutOfRangeException(Resources.formatUnknownResetOutcome(outcome), Resources.outcomeField);
      return known;
    });
  }

  public sharedServerUnavailable(server: SharedMcpServerDefinition): SharedMcpRefusal | null {
    const withheld = server.referencedVariables.find(t => CodexEnvironment.withholds(t));
    return CodexAdapter.launch.refusalOf(server, this.descriptor.displayName)
      ?? (Object.isUndefined(withheld) ? null : new SharedMcpRefusal(Resources.formatSharedMcpVariableWithheld(this.descriptor.displayName, withheld),
        Resources.formatSharedMcpVariableWithheldShort(withheld)));
  }

  public savedSecretsUnavailable(): SharedMcpRefusal | null {
    return new SharedMcpRefusal(Resources.formatSavedSecretsFromEnvironmentOnly(this.descriptor.displayName), Resources.savedSecretsFromEnvironmentOnlyShort);
  }

  public formatQuestionReply(replyTo: string, question: string, answer: string): string {
    const reply = { [Resources.questionItemIdField]: replyTo, [Resources.questionField]: question, [Resources.answerField]: answer };
    return `${Resources.codexQuestionReplyOpen}${JSON.stringify(reply)}${Resources.codexQuestionReplyClose}`;
  }

  public async forkSession(request: ForkRequest): Promise<ForkedSession> {
    const ticket = this.delivery.ticketOf(request.provider);
    const threadId = await this.useClient(request.provider, client => this.forkOnServerAsync(client, request.provider, ticket, null,
      t => this.forkThreadAsync(t, request)));
    return new ForkedSession(this.descriptor.id, request.provider?.id ?? null, threadId);
  }

  private async forkThreadAsync(client: AppServerClient, request: ForkRequest): Promise<string> {
    if (!Object.isNull(request.provider) && CodexAdapter.isKeyed(request.provider))
      await this.checkKeyRouteAsync(client, request.workingDirectory);
    const servers = await this.readServersToTurnOff(client, request.provider, request.workingDirectory);
    const params = {
      ...CodexAdapter.createThreadParams(request.workingDirectory, request.requested, servers),
      [Resources.threadIdField]: request.nativeSessionId,
      [Resources.lastTurnIdField]: request.lastTurnId
    };
    return (await this.openExisting(client, Resources.threadForkMethod, params, request.nativeSessionId, null)).threadId;
  }

  public async releaseProviderAsync(provider: Provider): Promise<void> {
    this.delivery.release(provider);
    const keys = new Set([CodexAdapter.profileOf(provider)]);
    const current = this.keys.get(provider.id);
    if (!Object.isUndefined(current))
      keys.add(current);
    this.keys.delete(provider.id);
    this.leftKeys.delete(provider.id);
    const starting = [...keys].flatMap(key => this.takeClients(key));
    for (const [trial, providerId] of this.trialStarts)
      if (providerId === provider.id)
        starting.push(trial);
    const release = this.stopReleasedProviderAsync(provider.id, starting);
    this.releasing.add(release);
    try {
      await release;
    }
    finally {
      this.releasing.delete(release);
    }
  }

  private async stopReleasedProviderAsync(providerId: string, starting: readonly Promise<AppServerClient>[]): Promise<void> {
    const settled = await Promise.allSettled(starting);
    await this.joinStopsAsync(providerId);
    const released = new Set([...this.retired, ...this.leased].filter(t => this.clientProviders.get(t) === providerId));
    for (const result of settled)
      if (result.status === Resources.fulfilledStatus)
        released.add(result.value);
    const stops = await Promise.allSettled([...released].map(t => this.stopReleasedAsync(t)));
    for (const stop of stops)
      if (stop.status === Resources.rejectedStatus)
        throw stop.reason;
  }

  private async stopReleasedAsync(client: AppServerClient): Promise<void> {
    const idle = this.idle.get(client);
    if (!Object.isUndefined(idle))
      idle.end();
    this.idle.delete(client);
    await this.stopOwnedAsync(client);
  }

  private async stopOwnedAsync(client: AppServerClient): Promise<void> {
    try {
      await client.stop();
    }
    catch (error) {
      if (!client.hasExited)
        this.keepUntilExit(client);
      throw error;
    }
    this.retired.delete(client);
  }

  private keepUntilExit(client: AppServerClient): void {
    this.retired.add(client);
    if (this.watched.has(client))
      return;
    this.watched.add(client);
    client.subscribeExit(this.createRetiredHandler(client));
  }

  public async shutdown(): Promise<void> {
    this.stopped = true;
    const delivering = this.delivery.stopAsync();
    this.stopping.abort();
    this.serverProgram?.stop();
    for (const deadline of [...this.idle.values(), ...this.kept.keys(), ...this.silences.keys()])
      deadline.end();
    this.idle.clear();
    this.kept.clear();
    this.closing.clear();
    const lists = [...this.taskLists];
    const tasks = Promise.all(lists.filter(t => t instanceof CodexTasks).map(t => t.stopAll()));
    await Promise.all([tasks, ...[...lists.filter(t => t instanceof CodexSubAgents), ...this.leftAgents].map(t => t.stopAll(tasks, this.timings.interruptTimeout))]);
    await delivering;
    await this.joinStopsAsync(null);
    await Promise.allSettled(this.releasing);
    const starting = [...this.clients.values(), ...this.trialStarts.keys(), ...[...this.retired].map(t => Promise.resolve(t))];
    this.clients.clear();
    this.retired.clear();
    const failures: unknown[] = [];
    const settle = async (stop: Promise<void>): Promise<void> => {
      try {
        await stop;
      }
      catch (error) {
        failures.push(error);
      }
    };
    await Promise.all([...this.starting].map(t => settle(t.stop())));
    for (const promise of starting) {
      let client: AppServerClient;
      try {
        client = await promise;
      }
      catch {
        continue;
      }
      await settle(this.stopOwnedAsync(client));
    }
    await Promise.allSettled(this.reading);
    if (failures.length > 0)
      throw failures[0];
  }

  private async runTurnOnThread(client: AppServerClient, turn: CodexTurn, listener: ITurnListener, input: readonly JsonObject[] | null,
    before: TokenTotals | null, signal: AbortSignal, grant: CodexToolGrant, token: string | null, sender: string | null, tools: readonly string[] | null,
    resumed: ICodexHold | null, collaboration: JsonObject | null, ownWindow: string | null, permissionMode: string | null, planFirst: boolean, model: string | null,
    effort: string | null, serviceTier: string | null | undefined, cwd: string | null, params: string | null, changes: CodexSettingsChange | null, review: JsonObject | null, roots: readonly string[],
    edits: ReadonlyMap<string, string>, isSpeedChosen: boolean, instructions: string | null = null,
    resultKey: string | null = null, confirm: (() => Promise<void>) | null = null): Promise<TurnResult> {
    if (signal.aborted)
      return this.leaveUnsentAsync(client, turn.threadId, resumed, turn.observed, grant);
    const mode = planFirst ? Resources.codexPlanMode : permissionMode;
    this.router.register(turn);
    this.silencesOf(turn.threadId).forEach(t => t.stop());
    const usage = new CodexUsage(turn.threadId, listener, before, this.rateLimitsOf(client));
    const usageNotifications = client.subscribe(usage, listener);
    const held = resumed ?? this.hold(client, turn);
    const policy = Object.isNull(resumed) || Object.isNull(input) || resumed.mode === mode && !resumed.isPolicyUnsure ? null : CodexAdapter.policyOf(mode, resumed.roots);
    if (Object.isNull(resumed)) {
      held.mode = mode;
      held.model = model;
      held.effort = effort;
      held.serviceTier = serviceTier;
      held.isSpeedChosen = isSpeedChosen;
      held.cwd = cwd;
      held.params = params;
      held.instructions = instructions;
      held.roots = roots;
    }
    if (grant.isIssued)
      held.grants.push(grant);
    if (Object.isNull(resumed)) {
      held.token = token;
      held.sender = sender;
      held.tools = tools;
    }
    const lease = this.lease(client);
    const tasks = new CodexTasks(client, turn.threadId, listener, this.timings.requestTimeout,
      (t, result, isMoved) => this.workEndedAsync(client, turn, listener, held, t, result, isMoved ? CodexAdapter.neverAfter : CodexAdapter.samplesAfter));
    this.taskLists.add(tasks);
    const taskNotifications = client.subscribe(tasks, listener);
    const taskExits = client.subscribeExit(tasks);
    const subAgents = new CodexSubAgents(client, turn, this.childThreadsOf(turn.threadId), listener, this.itemReader, this.timings.requestTimeout,
      (t, result) => this.workEndedAsync(client, turn, listener, held, t, result, CodexAdapter.followUpsAfter), this.platform, this.sweep, this.log);
    this.taskLists.add(subAgents);
    this.router.follow(subAgents);
    const subAgentNotifications = client.subscribe(subAgents, listener);
    const subAgentExits = client.subscribeExit(subAgents);
    const moves = Object.isNull(input) || !Object.isNull(review) ? null : this.createMoves(client, turn, tasks, listener, collaboration, edits, signal);
    const moveNotifications = Object.isNull(moves) ? null : client.subscribe(moves, listener);
    const notifications = client.subscribe(turn, listener);
    const moveEndNotifications = Object.isNull(moves) ? null : client.subscribe(new CodexMoveEnds(moves), listener);
    const exits = client.subscribeExit(CodexAdapter.createExitHandler(client, turn, listener));
    const grace = new AbortTimer(signal, this.timings.interruptGrace);
    const onAbort = (): void => this.interrupt(client, turn, tasks, moves, subAgents);
    signal.addEventListener(Resources.abortEvent, onAbort, { once: true });
    const failures: unknown[] = [];
    const wasUnsure = held.isUnsure;
    let isSent = true;
    try {
      if (Object.isNull(input))
        await client.request(Resources.threadCompactStartMethod, { threadId: turn.threadId }, this.timings.requestTimeout);
      else if (!Object.isNull(review)) {
        if (!Object.isNull(policy) || !Object.isNull(changes)) {
          isSent = false;
          held.isUnsure = true;
          held.isPolicyUnsure ||= !Object.isNull(policy);
          await client.request(Resources.threadSettingsUpdateMethod, { threadId: turn.threadId, ...policy ?? {}, ...changes?.toJson() ?? {} }, this.timings.requestTimeout);
          CodexAdapter.noteSettings(held, turn, policy, mode, changes, wasUnsure, isSpeedChosen);
          isSent = !signal.aborted;
        }
        if (isSent) {
          const response = JsonReader.fromValue(await client.request(Resources.reviewStartMethod, { threadId: turn.threadId, [Resources.reviewTargetField]: review },
            this.timings.requestTimeout), Resources.resultPath);
          turn.beginWithin(response.readObject(Resources.turnField).readNonBlankString(Resources.idField));
          CodexAdapter.countStart(held);
        }
        else
          turn.interrupt();
      }
      else if (!Object.isNull(confirm) && !await CodexAdapter.isConfirmedAsync(confirm, turn, failures, signal)) {
        isSent = false;
        turn.interrupt();
      }
      else {
        const untold = Object.isNull(instructions) || this.toldInstructions.get(turn.threadId) === instructions ? null : instructions;
        held.isUnsure = true;
        held.isPolicyUnsure ||= !Object.isNull(policy);
        await this.startTurnAsync(client, turn, listener, { threadId: turn.threadId, input: [...input], ...policy ?? {}, ...changes?.toJson() ?? {},
          ...CodexAdapter.collaborationParamsOf(collaboration), ...Object.isNull(untold) ? {} : CodexAdapter.contextParamsOf(untold, edits) });
        if (!Object.isNull(resultKey))
          this.pendingResults.delete(resultKey);
        CodexAdapter.noteSettings(held, turn, policy, mode, changes, wasUnsure, isSpeedChosen);
        if (!Object.isNull(untold))
          this.toldInstructions.set(turn.threadId, untold);
        CodexAdapter.countStart(held);
        if (collaboration?.[Resources.codexModeField] === Resources.codexPlanMode)
          this.planningThreads.add(turn.threadId);
        else if (!Object.isNull(collaboration))
          this.planningThreads.delete(turn.threadId);
      }
      if (signal.aborted)
        this.interrupt(client, turn, tasks, moves, subAgents);
      await Promise.race([turn.waitForCompletion(), grace.wait()]);
      held.observed = turn.settings;
      if (grace.elapsed)
        turn.interrupt();
      if (turn.stopsCodex)
        this.interrupt(client, turn, tasks, moves, subAgents);
    }
    catch (error) {
      turn.fail(CodexAdapter.failureOf(turn, error));
    }
    finally {
      await client.settledAsync();
      moves?.close();
      moveNotifications?.[Symbol.dispose]();
      moveEndNotifications?.[Symbol.dispose]();
      notifications[Symbol.dispose]();
      await turn.flushAsync();
      listener.onSteerable?.(null);
      signal.removeEventListener(Resources.abortEvent, onAbort);
      grace[Symbol.dispose]();
      exits[Symbol.dispose]();
      usageNotifications[Symbol.dispose]();
      this.router.unregister(turn);
    }
    if (turn.isModelProviderRefused)
      await CodexAdapter.waitUnlessAborted(this.nameRefusalAsync(client, turn), signal);
    for (const decide of this.turnEnds.get(turn) ?? [])
      failures.push(...await CodexAdapter.failuresOfAsync(() => decide(signal.aborted)));
    this.turnEnds.delete(turn);
    this.silencesOf(turn.threadId).forEach(t => t.start());
    const totals = usage.totals;
    if (!Object.isNull(totals))
      this.totals.set(turn.threadId, totals);
    const window = usage.window;
    if (!Object.isNull(ownWindow) && !Object.isNull(window))
      this.reportedWindows.set(ownWindow, window);

    const reload = turn.outcome === TurnOutcome.Failed || grace.elapsed || this.previousAccount.has(client);
    const closed = this.closing.delete(turn.threadId);
    const keeping = reload || closed || !isSent ? null : this.keepIdle(turn.threadId, held);
    const releaseAfterTasks = (): Promise<void> => {
      this.taskLists.delete(tasks);
      this.taskLists.delete(subAgents);
      this.router.unfollow(subAgents);
      taskExits[Symbol.dispose]();
      taskNotifications[Symbol.dispose]();
      subAgentExits[Symbol.dispose]();
      subAgentNotifications[Symbol.dispose]();
      return this.letGoAsync(client, turn.threadId, held, lease, subAgents.leave(), keeping, reload);
    };
    client.subscribe(tasks);
    client.subscribe(subAgents);
    tasks.finishTurn();
    subAgents.finishTurn();
    const lists = [tasks, subAgents];
    if (lists.every(t => t.isIdle)) {
      const releasing = releaseAfterTasks();
      if (reload)
        await releasing;
    }
    else
      this.holdWhileActive(client, permissionMode, tasks, subAgents, releaseAfterTasks);
    const [failure, ...later] = failures;
    later.forEach(t => this.log?.write(Resources.formatCodexTurnEndStepFailed(turn.threadId, FailureDescriber.describe(t))));
    if (failures.length > 0)
      throw failure;
    return turn.toResult(signal.aborted, isSent);
  }

  private async letGoAsync(client: AppServerClient, threadId: string, held: ICodexHold, lease: Disposable, left: CodexLeftAgents,
    keeping: CodexIdleKeeping | null, reload: boolean): Promise<void> {
    this.leftAgents.add(left);
    const unholdThenFinish = async (): Promise<void> => {
      await this.unhold(client, threadId, held, reload);
      void left.stopped.then(() => {
        this.leftAgents.delete(left);
        lease[Symbol.dispose]();
      });
    };
    await keeping?.ended;
    if (reload)
      await unholdThenFinish();
    else
      await this.releaseKept(threadId, unholdThenFinish, keeping?.release);
  }

  private createMoves(client: AppServerClient, turn: CodexTurn, tasks: CodexTasks, listener: ITurnListener, collaboration: JsonObject | null,
    edits: ReadonlyMap<string, string>, signal: AbortSignal): CodexMoves {
    const noteOf = (commands: ReadonlyMap<string, string>): JsonObject => CodexAdapter.textInputOf(CoreResources.formatInstruction(InstructionKey.CodexMove, edits,
      new Map([[CoreResources.commandVariable, [...commands.values()].map(t => Resources.formatCodexCommandName(t)).join(Resources.listSeparator)]])));
    return new CodexMoves(turn, listener, this.timer, t => this.createDeadline(Resources.codexPollQuiet, t), t => tasks.readListedAsync(t),
      () => client.settledAsync(),
      t => this.goOnAsync(client, turn, tasks, listener, [...t.keys()], noteOf(t), CodexAdapter.collaborationParamsOf(collaboration), signal));
  }

  private async startTurnAsync(client: AppServerClient, turn: CodexTurn, listener: ITurnListener, params: JsonObject): Promise<string> {
    const response = JsonReader.fromValue(await client.request(Resources.turnStartMethod, params, this.timings.requestTimeout), Resources.resultPath);
    const turnId = response.readObject(Resources.turnField).readNonBlankString(Resources.idField);
    turn.begin(turnId);
    this.offerSteer(client, turn, turnId, listener);
    return turnId;
  }

  private offerSteer(client: AppServerClient, turn: CodexTurn, turnId: string, listener: ITurnListener): void {
    listener.onSteerable?.(t => this.steer(client, turn, turnId, t));
  }

  private async goOnAsync(client: AppServerClient, turn: CodexTurn, tasks: CodexTasks, listener: ITurnListener, commands: readonly string[], note: JsonObject,
    params: JsonObject, signal: AbortSignal): Promise<void> {
    const turnId = await turn.waitForId();
    tasks.markMoved(commands);
    const held = turn.hold();
    listener.onSteerable?.(null);
    try {
      await client.request(Resources.turnInterruptMethod, { threadId: turn.threadId, turnId }, this.timings.interruptTimeout);
    }
    catch (error) {
      turn.letGo();
      tasks.unmarkMoved(commands);
      this.offerSteer(client, turn, turnId, listener);
      throw error;
    }
    if (!await held)
      return;
    const unread = await turn.steers.takeUnreadAsync();
    if (signal.aborted) {
      turn.interrupt();
      return;
    }
    let next: string;
    try {
      await client.runInOrderAsync(() => tasks.startMovedAsync());
      next = await this.startTurnAsync(client, turn, listener, { threadId: turn.threadId, input: [...unread, note], ...params });
    }
    catch (error) {
      turn.fail(CodexAdapter.failureOf(turn, error));
      throw error;
    }
    if (signal.aborted)
      await client.request(Resources.turnInterruptMethod, { threadId: turn.threadId, turnId: next }, this.timings.interruptTimeout).catch(() => undefined);
  }

  private static failureOf(turn: CodexTurn, error: unknown): string {
    return Object.isNull(turn.keyLabel) ? FailureDescriber.describe(error) : CodexAdapter.keyedFailureOf(error);
  }

  private static contextParamsOf(instructions: string, edits: ReadonlyMap<string, string>): JsonObject {
    return { [Resources.codexAdditionalContextField]: { [Resources.codexInstructionsContextKey]: { kind: Resources.codexApplicationContextKind,
      value: CodexAdapter.changedInstructionsOf(instructions, edits) } } };
  }

  private static changedInstructionsOf(instructions: string, edits: ReadonlyMap<string, string>): string {
    return CoreResources.formatInstruction(InstructionKey.RoleChanged, edits, new Map([[CoreResources.roleVariable, instructions]]));
  }

  private static collaborationParamsOf(collaboration: JsonObject | null): JsonObject {
    return Object.isNull(collaboration) ? {} : { [Resources.codexCollaborationModeField]: collaboration };
  }

  private static async isConfirmedAsync(confirm: () => Promise<void>, turn: CodexTurn, failures: unknown[], signal: AbortSignal): Promise<boolean> {
    failures.push(...await CodexAdapter.failuresOfAsync(confirm));
    return failures.length === 0 && !signal.aborted && !turn.isComplete;
  }

  private static async failuresOfAsync(step: () => Promise<void>): Promise<readonly unknown[]> {
    try {
      await step();
      return [];
    }
    catch (error) {
      return [error];
    }
  }

  private holdWhileActive(client: AppServerClient, mode: string | null, tasks: CodexTasks, subAgents: CodexSubAgents, release: () => Promise<void>): void {
    const silence = this.createDeadline(this.timings.silenceLimit, () => {
      void subAgents.stopAll(tasks.stopAll(), this.timings.interruptTimeout);
    });
    const activity = client.subscribe(new CodexActivity(tasks.threadId, t => subAgents.follows(t), silence));
    this.silences.set(silence, { client, mode, tasks, subAgents });
    silence.start();
    void Promise.all([tasks.whenIdle(), subAgents.whenIdle()]).then(() => {
      silence.end();
      this.silences.delete(silence);
      activity[Symbol.dispose]();
      return release();
    });
  }

  private keepIdle(threadId: string, held: ICodexHold): CodexIdleKeeping {
    const kept = Promise.withResolvers<void>();
    const idle = this.createDeadline(this.timings.idleLimit, () => this.endKept(idle));
    const release = new CodexThreadRelease(threadId);
    this.releases.add(release);
    this.kept.set(idle, new CodexKeptThread(threadId, held, () => kept.resolve()));
    idle.start();
    return new CodexIdleKeeping(kept.promise, release);
  }

  private createDeadline(limit: number, elapsed: () => void): Deadline {
    const deadline = new Deadline(this.idleTimer, limit, elapsed);
    if (this.stopped)
      deadline.end();
    return deadline;
  }

  private endKept(idle: Deadline): void {
    idle.end();
    this.kept.get(idle)?.resolve();
    this.kept.delete(idle);
  }

  public async retireProgramsAsync(): Promise<void> {
    for (const idle of [...this.kept.keys()])
      this.endKept(idle);
    await Promise.all([...this.releases].map(t => t.done.promise));
    const starting = [...this.clients.values()];
    this.clients.clear();
    await Promise.all(starting.map(t => this.retireStartedAsync(t)));
    await this.joinStopsAsync(null);
  }

  public async hasSessionAsync(provider: Provider | null, nativeSessionId: string): Promise<boolean> {
    return !Object.isNull(await CodexSessionFile.find(this.homeOf(provider), nativeSessionId));
  }

  public closeSessions(nativeSessionIds: readonly string[]): Promise<void> {
    for (const [idle] of [...this.kept].filter(([, t]) => nativeSessionIds.includes(t.threadId)))
      this.endKept(idle);
    for (const threadId of nativeSessionIds.filter(t => this.router.all().some(s => s.threadId === t && !s.isComplete)))
      this.closing.add(threadId);
    return Promise.resolve();
  }

  private async prepareBackgroundAsync(client: AppServerClient, threadId: string | null, requested: RequestedSettings | null,
    listener: ITurnListener, signal: AbortSignal): Promise<string[]> {
    const notes: string[] = [];
    const waiting: Promise<void>[] = [];
    for (const work of this.silences.values()) {
      if (work.tasks.threadId !== threadId || signal.aborted)
        continue;
      const wasReadOnly = CodexAdapter.sandboxOf(work.mode).sandbox === Resources.readOnlySandbox;
      const stop = !Object.isNull(requested)
        && (CodexAdapter.sandboxOf(requested.mode).sandbox === Resources.readOnlySandbox) !== wasReadOnly;
      if (!stop && client === work.client)
        continue;
      const names = [...work.tasks.activeCommands, ...work.subAgents.activeDescriptions];
      if (stop) {
        for (const name of names)
          notes.push(Resources.formatCodexModeStop(name));
        const commands = work.tasks.stopAll();
        await Promise.all([commands, work.subAgents.stopAll(commands, this.timings.interruptTimeout)]);
      }
      const remaining = stop ? [...work.tasks.activeCommands, ...work.subAgents.activeDescriptions] : names;
      if (remaining.length > 0)
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatCodexWaitingForTasks(remaining), null, null));
      this.log?.write(Resources.formatCodexWaitForWork(work.tasks.threadId));
      waiting.push(work.tasks.whenIdle(), work.subAgents.whenIdle());
    }
    if (waiting.length > 0)
      await CodexAdapter.waitUnlessAborted(Promise.all(waiting).then(() => undefined), signal);
    return notes;
  }

  private async waitForReleasesAsync(threadId: string, signal: AbortSignal): Promise<void> {
    const releases = [...this.releases].filter(t => t.threadId === threadId);
    if (releases.length > 0)
      await CodexAdapter.waitUnlessAborted(Promise.all(releases.map(t => t.done.promise)).then(() => undefined), signal);
  }

  private async reloadIfChanged(client: AppServerClient, threadId: string | null, tools: readonly string[] | null, params: string, signal: AbortSignal): Promise<void> {
    if (Object.isNull(threadId) || this.silencesOf(threadId).length > 0)
      return;
    const current = this.holds.get(client)?.get(threadId);
    const changed = [...this.kept].filter(([, t]) => t.threadId === threadId && (t.held !== current
      || !Object.isNull(tools) && JSON.stringify(t.held.tools) !== JSON.stringify(tools)
      || !Object.isNull(t.held.params) && t.held.params !== params));
    if (changed.length === 0 && [...this.kept.values()].some(t => t.threadId === threadId))
      return;
    for (const [idle, kept] of changed) {
      kept.held.reload = true;
      this.endKept(idle);
    }
    await this.waitForReleasesAsync(threadId, signal);
  }

  private async releaseKept(threadId: string, release: () => Promise<void>,
    kept: CodexThreadRelease | undefined): Promise<void> {
    const unlock = await this.lockThread(threadId, false, null);
    try {
      await release();
    }
    finally {
      unlock();
      if (!Object.isUndefined(kept)) {
        this.releases.delete(kept);
        kept.done.resolve();
      }
    }
  }

  private silencesOf(threadId: string): Deadline[] {
    return [...this.silences].filter(([, work]) => work.tasks.threadId === threadId).map(([silence]) => silence);
  }

  private static followUpsAfter(turn: CodexTurn): () => boolean {
    const followUps = turn.followUpItems;
    return () => turn.followUpItems > followUps;
  }

  private static samplesAfter(turn: CodexTurn): () => boolean {
    const samples = turn.answeredSamples;
    return () => turn.answeredSamples > samples + 1;
  }

  private static neverAfter(): () => boolean {
    return () => false;
  }

  private async workEndedAsync(client: AppServerClient, parent: CodexTurn, listener: ITurnListener, held: ICodexHold, wake: TurnWake, result: string,
    readAfter: (turn: CodexTurn) => () => boolean): Promise<void> {
    const running = this.router.all().find(t => t.threadId === parent.threadId && !t.isComplete);
    if (Object.isNullOrUndefined(running)) {
      await this.wakeAsync(client, parent, listener, held, wake, result);
      return;
    }
    const isRead = readAfter(running);
    const ends = this.turnEnds.get(running) ?? [];
    ends.push(async aborted => {
      if (!aborted && !isRead())
        await this.wakeAsync(client, parent, listener, held, wake, result);
      else
        listener.onWakeDropped?.(wake.taskId);
    });
    this.turnEnds.set(running, ends);
  }

  private static resultKey(providerId: string | undefined, threadId: string): string {
    return JSON.stringify([providerId, threadId]);
  }

  private async showResultsAsync(provider: Provider | null, threadId: string, listener: ITurnListener): Promise<void> {
    const key = CodexAdapter.resultKey(provider?.id, threadId);
    const results = this.pendingResults.get(key) ?? [];
    for (const text of results)
      await listener.onDetailAsync(new TurnDetail(DetailKind.Note, text, null, null));
    this.pendingResults.delete(key);
  }

  private async takeWakesAsync(client: AppServerClient, threadId: string): Promise<void> {
    const key = CodexAdapter.resultKey(this.clientProviders.get(client), threadId);
    for (const take of this.queuedWakes.values()) {
      const result = await take(client, threadId);
      if (!Object.isNull(result)) {
        const results = this.pendingResults.get(key) ?? [];
        results.push(result);
        this.pendingResults.set(key, results);
      }
    }
  }

  private async wakeAsync(client: AppServerClient, parent: CodexTurn, listener: ITurnListener, held: ICodexHold, wake: TurnWake,
    result: string): Promise<void> {
    held.results.push(result);
    const starts = held.starts;
    const target = await listener.onWakeAsync(wake.launchedWith(LaunchReach.checkOf(this.reaches.get(parent.threadId))));
    if (Object.isNull(target)) {
      const kept = held.results.lastIndexOf(result);
      held.results = held.results.filter((_, i) => i !== kept);
      return;
    }
    held.count += 1;
    const lease = this.lease(client);
    const release = (): void => lease[Symbol.dispose]();
    const stop = new AbortController();
    this.queuedWakes.set(target, async (next, threadId) => {
      if (next === client || threadId !== parent.threadId || this.clientProviders.get(next) !== this.clientProviders.get(client))
        return null;
      this.queuedWakes.delete(target);
      const current = held.starts === starts;
      held.reload = true;
      await this.endUnrun(client, parent, target, held, TurnOutcome.Completed, Resources.codexWakeTaken).finally(release);
      return current ? result : null;
    });
    target.onInterrupt(() => {
      stop.abort();
      if (!this.queuedWakes.delete(target))
        return;
      void this.endUnrun(client, parent, target, held, TurnOutcome.Interrupted, null).finally(release);
    });
    await target.onToolsAsync(t => {
      if (this.queuedWakes.has(target) && !Object.isNull(held.token))
        t.adopt(held.token);
      return Promise.resolve();
    });
    target.onFollowed(() => {
      if (!this.queuedWakes.delete(target))
        return;
      void this.runWake(client, parent, target, held, starts, stop.signal).finally(release);
    });
  }

  private async runWake(client: AppServerClient, parent: CodexTurn, target: WakeTurn, held: ICodexHold, starts: number,
    signal: AbortSignal): Promise<void> {
    const release = await this.lockThread(parent.threadId, false, null);
    try {
      const edits = await this.beginWakeAsync(client, parent, target, held, starts, signal);
      if (Object.isNull(edits))
        return;
      const turn = new CodexTurn(parent.threadId, target, held.observed, this.itemReader, new DeltaStream(target, this.timings.streamInterval),
        parent.keyLabel, parent.serverAddress, parent.modelProvider);
      target.end(await this.runTurnOnThread(client, turn, target,
        [CodexAdapter.textInputOf(Resources.formatCodexWakePrompt(CoreResources.formatInstruction(InstructionKey.CodexWake, edits), held.results))],
        this.totals.get(parent.threadId) ?? null, signal, new CodexToolGrant(), null, null, null, held, null, null,
        target.mode, target.planFirst, held.model, held.effort, held.serviceTier, held.cwd, held.params,
        held.isUnsure ? CodexSettingsChange.of(held, held.observed.model, held.observed.effort, held.serviceTier, held.cwd) : null, null, held.roots, edits, held.isSpeedChosen)
        .catch((error: unknown) => {
          this.logWakeFailure(parent.threadId, error);
          return new TurnResult(TurnOutcome.Failed, parent.threadId, held.observed, FailureDescriber.describe(error));
        }));
    }
    finally {
      release();
    }
  }

  private async beginWakeAsync(client: AppServerClient, parent: CodexTurn, target: WakeTurn, held: ICodexHold, starts: number,
    signal: AbortSignal): Promise<ReadonlyMap<string, string> | null> {
    try {
      if (signal.aborted || held.starts !== starts) {
        await this.endUnrun(client, parent, target, held, signal.aborted ? TurnOutcome.Interrupted : TurnOutcome.Completed,
          signal.aborted ? null : Resources.codexWakeTaken);
        return null;
      }
      const stop = await LaunchReach.stopNoteAsync(this.reaches.get(parent.threadId), target, this.log);
      if (!Object.isNull(stop)) {
        if (!Object.isNull(this.log))
          this.log.write(Resources.formatCodexWakeExceedsLaunch(parent.threadId));
        held.reload = true;
        await this.closeSessions([parent.threadId]);
        await this.endUnrun(client, parent, target, held, TurnOutcome.Completed, stop);
        return null;
      }
      if (!Object.isNull(held.sender) && !target.adoptSender(held.sender))
        await this.refuseSenderAsync(target, parent.threadId);
      await target.onStartedAsync(new TurnStart(parent.threadId, true, null));
      await target.onObservedAsync(held.observed);
      return await target.instructionEditsNowAsync();
    }
    catch (error) {
      this.logWakeFailure(parent.threadId, error);
      await this.endUnrun(client, parent, target, held, TurnOutcome.Failed, null, FailureDescriber.describe(error));
      return null;
    }
  }

  private async lockThread(threadId: string | null, logs: boolean, signal: AbortSignal | null): Promise<() => void> {
    if (Object.isNull(threadId))
      return () => undefined;
    const previous = this.threadLocks.get(threadId);
    const ended = Promise.withResolvers<void>();
    const lock = (previous ?? Promise.resolve()).then(() => ended.promise);
    this.threadLocks.set(threadId, lock);
    if (logs && !Object.isUndefined(previous))
      this.log?.write(Resources.formatCodexTurnAwaitsThread(threadId));
    let owned = true;
    if (Object.isNull(signal))
      await previous;
    else
      owned = await CodexAdapter.waitUnlessAborted(previous ?? Promise.resolve(), signal);
    const forget = (): void => {
      if (this.threadLocks.get(threadId) === lock)
        this.threadLocks.delete(threadId);
    };
    return () => {
      ended.resolve();
      if (owned)
        forget();
      else
        void lock.then(forget);
    };
  }

  private static countStart(held: ICodexHold): void {
    held.results = [];
    held.starts += 1;
  }

  private async endUnrun(client: AppServerClient, parent: CodexTurn, target: WakeTurn, held: ICodexHold, outcome: TurnOutcome,
    note: string | null, error: string | null = null): Promise<void> {
    try {
      await this.unhold(client, parent.threadId, held, false);
      if (!Object.isNull(note)) {
        await target.onStartedAsync(new TurnStart(parent.threadId, true, null));
        await target.onDetailAsync(new TurnDetail(DetailKind.Note, note, null, null));
      }
    }
    catch (error) {
      this.logWakeFailure(parent.threadId, error);
    }
    finally {
      target.end(new TurnResult(outcome, parent.threadId, held.observed, error));
    }
  }

  private logWakeFailure(threadId: string, error: unknown): void {
    if (!Object.isNull(this.log))
      this.log.write(Resources.formatCodexWakeFailed(threadId, FailureDescriber.describe(error)));
  }

  private async refuseSenderAsync(listener: ITurnListener, threadId: string): Promise<void> {
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.codexSenderRefused, null, null));
    this.log?.write(Resources.formatCodexHeldSenderRefused(threadId));
  }

  private rateLimitsOf(client: AppServerClient): CodexRateLimits {
    const known = this.rateLimits.get(client);
    if (!Object.isUndefined(known))
      return known;
    const limits = new CodexRateLimits();
    this.rateLimits.set(client, limits);
    return limits;
  }

  private holdHeld(client: AppServerClient, threadId: string | null): ICodexHold | null {
    const held = Object.isNull(threadId) ? undefined : this.holds.get(client)?.get(threadId);
    if (Object.isUndefined(held))
      return null;
    held.count += 1;
    return held;
  }

  private async unholdResumed(client: AppServerClient, threadId: string | null,
    resumed: ICodexHold | null): Promise<void> {
    if (!Object.isNull(threadId) && !Object.isNull(resumed))
      await this.unhold(client, threadId, resumed, false);
  }

  private hold(client: AppServerClient, turn: CodexTurn): ICodexHold {
    const { threadId } = turn;
    const threads = this.holds.get(client) ?? new Map<string, ICodexHold>();
    const held = threads.get(threadId) ?? { count: 0, starts: 0, reload: false, grants: [], token: null, sender: null, tools: null, mode: null, model: null,
      effort: null, serviceTier: undefined, isSpeedChosen: false, cwd: null, isUnsure: false, isPolicyUnsure: false, observed: turn.observed, params: null, instructions: null, roots: [], results: [] };
    held.count += 1;
    threads.set(threadId, held);
    this.holds.set(client, threads);
    return held;
  }

  private async unhold(client: AppServerClient, threadId: string, held: ICodexHold, reload: boolean): Promise<void> {
    held.count -= 1;
    held.reload ||= reload;
    if (held.count > 0)
      return;
    this.holds.get(client)!.delete(threadId);
    this.reaches.delete(threadId);
    await this.release(client, threadId, held.reload);
    for (const grant of held.grants)
      grant.revoke();
  }

  private async release(client: AppServerClient, threadId: string, reload: boolean): Promise<void> {
    await client.request(Resources.threadUnsubscribeMethod, { threadId }, this.timings.requestTimeout).catch(() => undefined);
    const threads = this.unsubscribed.get(client) ?? new Set<string>();
    threads.add(threadId);
    this.unsubscribed.set(client, threads);
    if (reload)
      await this.unloadAsync(client, threadId, threads, null).catch(() => undefined);
  }

  private async unloadPreviousAsync(client: AppServerClient, threadId: string | null, signal: AbortSignal): Promise<void> {
    if (Object.isNull(threadId))
      return;
    for (const previous of this.idle.keys()) {
      if (this.clientProviders.get(previous) !== this.clientProviders.get(client))
        continue;
      const threads = this.unsubscribed.get(previous);
      if (Object.isUndefined(threads) || !threads.has(threadId))
        continue;
      if (previous === client || !previous.isAlive)
        threads.delete(threadId);
      else {
        const lease = this.lease(previous);
        try {
          await this.unloadAsync(previous, threadId, threads, signal);
        }
        finally {
          lease[Symbol.dispose]();
        }
      }
    }
    signal.throwIfAborted();
  }

  private async unloadAsync(client: AppServerClient, threadId: string, threads: Set<string>, signal: AbortSignal | null): Promise<void> {
    await this.archiveThreadAsync(client, threadId, signal);
    await client.request(Resources.threadUnarchiveMethod, { threadId }, this.timings.requestTimeout);
    threads.delete(threadId);
  }

  private async useClient<T>(provider: Provider | null, work: (client: AppServerClient) => Promise<T>, signal: AbortSignal | null = null,
    wait: ISecretWait | null = null): Promise<T> {
    const ticket = this.delivery.ticketOf(provider, signal, wait);
    try {
      this.delivery.check(ticket);
      const check = this.checkCurrent(provider, ticket);
      if (!Object.isNull(check) && Object.isNull(signal))
        await check;
      else if (!Object.isNull(check) && !Object.isNull(signal) && !await CodexAdapter.waitUnlessAborted(check, signal))
        signal.throwIfAborted();
      const connecting = this.connect(provider, ticket);
      const client = await (ticket.wait?.untilStoppedAsync(connecting) ?? connecting);
      return await this.useLeased(client, () => work(client));
    }
    catch (error) {
      throw CodexAdapter.hiddenFor(provider, error);
    }
  }

  private async useLeased<T>(client: AppServerClient, work: () => Promise<T>): Promise<T> {
    const lease = this.lease(client);
    try {
      return await work();
    }
    finally {
      lease[Symbol.dispose]();
    }
  }

  private checkCurrent(provider: Provider | null, ticket: CodexKeyTicket): Promise<void> | null {
    const key = CodexAdapter.keyOf(provider);
    const existing = this.clients.get(key);
    const command = this.commands.current;
    if (!Object.isUndefined(existing))
      this.joinStart(existing, ticket);
    return Object.isUndefined(existing) || Object.isNull(command) ? null : this.checkExisting(key, existing, provider, command);
  }

  private async checkExisting(key: string, existing: Promise<AppServerClient>, provider: Provider | null, executable: ProcessCommand): Promise<void> {
    const client = await existing;
    if (!client.isAlive && this.clients.get(key) === existing) {
      this.clients.delete(key);
      this.retire(client);
      return;
    }
    const stamp = this.versionReader.readStamp(executable);
    let check = this.checks.get(client);
    if (Object.isUndefined(check) || check.stamp !== stamp || this.timer.now() >= check.retryAt) {
      const started = new CodexVersionCheck(stamp);
      started.done = this.checkVersion(key, existing, client, executable.withOrigin(this.originOf(provider)), started);
      const done = started.done;
      this.reading.add(done);
      const forget = (): boolean => this.reading.delete(done);
      void done.then(forget, forget);
      this.checks.set(client, started);
      check = started;
    }
    await check.done;
  }

  private async checkVersion(key: string, existing: Promise<AppServerClient>, client: AppServerClient, command: ProcessCommand, check: CodexVersionCheck): Promise<void> {
    const installed = await this.versionReader.read(command, this.baseEnvironment, this.stopping.signal);
    if (Object.isNull(installed))
      check.retryAt = this.timer.now() + this.timings.versionTimeout;
    else if (!Object.isNull(client.version) && installed !== client.version && this.clients.get(key) === existing) {
      this.clients.delete(key);
      this.retire(client);
    }
  }

  private static stoppedBeforeStart(threadId: string | null): TurnResult {
    return new TurnResult(TurnOutcome.Interrupted, threadId, new ObservedSettings(Resources.codexKindId, null, null, null), null, null, null, null, null, false);
  }

  private static stoppedCommand(threadId: string): TurnResult {
    return new TurnResult(TurnOutcome.Interrupted, threadId, new ObservedSettings(Resources.codexKindId, null, null, null), null);
  }

  private static failedCommand(threadId: string, error: string): TurnResult {
    return new TurnResult(TurnOutcome.Failed, threadId, new ObservedSettings(Resources.codexKindId, null, null, null), error);
  }

  private static async waitUnlessAborted(work: Promise<void>, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted)
      return false;
    const aborted = Promise.withResolvers<boolean>();
    const abort = (): void => aborted.resolve(false);
    signal.addEventListener(Resources.abortEvent, abort, { once: true });
    try {
      return await Promise.race([work.then(() => true), aborted.promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, abort);
    }
  }

  private originOf(provider: Provider | null): ProcessOrigin {
    return new ProcessOrigin(this.descriptor.id, provider?.id ?? null);
  }

  private lease(client: AppServerClient): Disposable {
    this.leased.push(client);
    this.idle.get(client)?.stop();
    return {
      [Symbol.dispose]: (): void => {
        this.leased.splice(this.leased.indexOf(client), 1);
        if (this.leased.includes(client))
          return;
        if (this.retired.delete(client)) {
          this.idle.delete(client);
          void this.stopQuietlyAsync(client);
        }
        else
          this.idle.get(client)?.start();
      }
    };
  }

  private closeIdle(key: string, starting: Promise<AppServerClient>, client: AppServerClient): void {
    this.idle.delete(client);
    this.forget(key, starting);
    void this.stopQuietlyAsync(client);
  }

  private retireMoved(provider: Provider | null, key: string): void {
    if (Object.isNull(provider))
      return;
    const current = this.keys.get(provider.id);
    const left = this.leftKeys.get(provider.id) ?? new Set<string>();
    if (current === key || left.has(key))
      return;
    this.keys.set(provider.id, key);
    if (Object.isUndefined(current))
      return;
    this.leftKeys.set(provider.id, left.add(current));
    for (const moved of this.takeClients(current))
      void this.retireStartedAsync(moved);
  }

  private takeClients(profile: string): Promise<AppServerClient>[] {
    const clients: Promise<AppServerClient>[] = [];
    for (const own of [false, true]) {
      const key = CodexAdapter.serverKey(profile, own);
      const client = this.clients.get(key);
      if (!Object.isUndefined(client)) {
        this.clients.delete(key);
        clients.push(client);
      }
    }
    return clients;
  }

  private retireStartedAsync(starting: Promise<AppServerClient>): Promise<void> {
    return starting.then(client => this.retire(client), () => undefined);
  }

  private retire(client: AppServerClient): void {
    if (this.leased.includes(client))
      this.retired.add(client);
    else
      void this.stopQuietlyAsync(client);
  }

  private async stopQuietlyAsync(client: AppServerClient): Promise<void> {
    const stop = this.stopLoggedAsync(client);
    this.stops.set(client, stop);
    try {
      await stop;
    }
    finally {
      if (this.stops.get(client) === stop)
        this.stops.delete(client);
    }
  }

  private async stopLoggedAsync(client: AppServerClient): Promise<void> {
    try {
      await this.stopOwnedAsync(client);
    }
    catch (error) {
      this.log?.write(Resources.formatCodexStopFailed(CoreResources.formatFailureKind(error)));
    }
  }

  private async joinStopsAsync(providerId: string | null): Promise<void> {
    const joined: Promise<void>[] = [];
    for (const [client, stop] of this.stops)
      if (Object.isNull(providerId) || this.clientProviders.get(client) === providerId)
        joined.push(stop);
    await Promise.all(joined);
  }

  private connect(provider: Provider | null, ticket: CodexKeyTicket): Promise<AppServerClient> {
    if (this.stopped)
      return Promise.reject(new ProviderStoppedException(Resources.codexShutDown));
    try {
      this.delivery.check(ticket);
    }
    catch (error) {
      return Promise.reject(error);
    }
    const key = CodexAdapter.keyOf(provider);
    this.retireMoved(provider, CodexAdapter.profileOf(provider));
    const keepsOwnServers = CodexAdapter.keepsOwnServers(provider);
    const existing = this.clients.get(key);
    if (!Object.isUndefined(existing)) {
      this.joinStart(existing, ticket);
      return existing;
    }

    const start = this.delivery.startOf(ticket, provider);
    const starting = this.startClient(provider, this.originOf(provider), keepsOwnServers, CodexAdapter.serverArgumentsOf(provider), start);
    this.clients.set(key, starting);
    this.keyStarts.set(starting, start);
    void starting.then(client => {
      this.keyStarts.delete(starting);
      client.subscribeExit(this.createForgetHandler(key, starting));
      if (this.stopped)
        return;
      const idle = new Deadline(this.idleTimer, this.timings.idleLimit, () => this.closeIdle(key, starting, client));
      this.idle.set(client, idle);
      if (!this.leased.includes(client))
        idle.start();
    }, () => {
      this.keyStarts.delete(starting);
      this.forget(key, starting);
    });

    return starting;
  }

  private joinStart(starting: Promise<AppServerClient>, ticket: CodexKeyTicket): void {
    const pending = this.keyStarts.get(starting);
    if (!Object.isUndefined(pending))
      pending.join(ticket);
  }

  private async startClient(provider: Provider | null, origin: ProcessOrigin, keepsOwnServers: boolean, route: readonly string[],
    start: CodexKeyStart): Promise<AppServerClient> {
    const command = this.commands.current;
    if (Object.isNull(command))
      throw new ExecutableNotFoundException(Resources.codexNotFound);
    await this.delivery.readAsync(start);
    const server = start.isKeyed ? [...route, ...Resources.codexKeyRouteArguments] : route;
    const client = await this.startProgram(command, Object.isNull(provider) ? null : provider.profileDir, origin, keepsOwnServers, server, start);
    if (!Object.isNull(provider))
      this.clientProviders.set(client, provider.id);
    if (start.isKeyed)
      await this.signInWithKeyAsync(client, start);
    return client;
  }

  private async signInWithKeyAsync(client: AppServerClient, start: CodexKeyStart): Promise<void> {
    this.starting.add(client);
    try {
      this.delivery.checkStart(start);
      await this.checkKeyRouteAsync(client, null);
      await this.delivery.handOverAsync(start, key => client.request(Resources.loginStartMethod,
        { [Resources.typeField]: Resources.apiKeyLoginType, [Resources.apiKeyField]: key }, this.timings.requestTimeout));
    }
    catch (error) {
      await this.stopKeyedStart(client);
      throw error instanceof SignInException || error instanceof ProviderStoppedException ? error
        : new SignInException(error instanceof AppServerException ? Resources.codexKeyLoginRefused : Resources.codexKeyLoginFailed);
    }
    finally {
      this.starting.delete(client);
    }
  }

  private async checkKeyRouteAsync(client: AppServerClient, workingDirectory: string | null): Promise<void> {
    let requirements: JsonReader | null;
    let config: JsonReader;
    try {
      const answer = await client.request(Resources.configRequirementsReadMethod, null, this.timings.requestTimeout);
      const required = JsonReader.fromValue(answer, Resources.resultPath);
      requirements = required.readNullableObject(Resources.requirementsField);
      const read = await client.request(Resources.configReadMethod, Object.isNull(workingDirectory) ? {} : { [Resources.cwdField]: workingDirectory },
        this.timings.requestTimeout);
      config = JsonReader.fromValue(read, Resources.resultPath).readObject(Resources.configField);
    }
    catch {
      throw new SignInException(Resources.codexKeyRouteUnread);
    }
    if (!Object.isNull(requirements) && CodexAdapter.requiresOtherRoute(requirements))
      throw new SignInException(Resources.codexKeyRouteManaged);
    CodexAdapter.checkPinned(config, Resources.codexModelProviderSetting, Resources.codexOpenAiProviderId);
    CodexAdapter.checkPinned(config, Resources.codexOpenAiBaseUrlSetting, Resources.codexOpenAiBaseUrl);
    CodexAdapter.checkPinned(config, Resources.codexCredentialsStoreSetting, Resources.codexEphemeralStore);
  }

  private static checkPinned(config: JsonReader, setting: string, wanted: string): void {
    if (!config.hasField(setting) || config.readValue(setting) !== wanted)
      throw new SignInException(Resources.formatCodexKeyRouteChanged(setting));
  }

  private static requiresOtherRoute(requirements: JsonReader): boolean {
    const store = requirements.hasField(Resources.cliAuthCredentialsStoreField) ? requirements.readValue(Resources.cliAuthCredentialsStoreField) : null;
    const provider = requirements.hasField(Resources.modelProviderField) ? requirements.readValue(Resources.modelProviderField) : null;
    const allowed = requirements.hasField(Resources.allowedModelProvidersField) ? requirements.readValue(Resources.allowedModelProvidersField) : null;
    return (!Object.isNull(store) && store !== Resources.codexEphemeralStore) || (!Object.isNull(provider) && provider !== Resources.codexOpenAiProviderId)
      || (Array.isArray(allowed) && !allowed.includes(Resources.codexOpenAiProviderId));
  }

  private async stopKeyedStart(client: AppServerClient): Promise<void> {
    try {
      await client.stop();
    }
    catch (error) {
      this.log?.write(Resources.formatCodexFailedStartStopFailed(CoreResources.formatFailureKind(error)));
      if (!client.hasExited)
        this.keepUntilExit(client);
      throw new SignInException(Resources.codexKeyedStopFailed);
    }
  }

  private createRetiredHandler(client: AppServerClient): IExitHandler {
    return {
      handleExitAsync: (): Promise<void> => {
        this.retired.delete(client);
        return Promise.resolve();
      }
    };
  }

  private async readKeyLabel(provider: Provider | null): Promise<string | null> {
    if (Object.isNull(provider) || !CodexAdapter.isKeyed(provider) || Object.isNull(this.apiKeys))
      return null;
    const label = await this.apiKeys.readLabelAsync(provider);
    return Object.isNull(label) ? Resources.codexUnnamedKey : label;
  }

  private static describeFor(provider: Provider | null, error: unknown): string {
    return Object.isNull(provider) || !CodexAdapter.isKeyed(provider) ? FailureDescriber.describe(error) : CodexAdapter.keyedFailureOf(error);
  }

  private static hiddenFor(provider: Provider | null, error: unknown): unknown {
    if (Object.isNull(provider) || !CodexAdapter.isKeyed(provider) || CodexAdapter.isSafeKeyedFailure(error))
      return error;
    return new ProviderRefusedException(CodexAdapter.keyedFailureOf(error));
  }

  private static keyedFailureOf(error: unknown): string {
    if (CodexAdapter.isSafeKeyedFailure(error) && error instanceof Error)
      return error.message;
    return Resources.formatCodexKeyedFailure(CoreResources.formatFailureKind(error), null);
  }

  private static isSafeKeyedFailure(error: unknown): boolean {
    return error instanceof ProviderStoppedException || (error instanceof SignInException && Resources.codexKeyedSignInMessages.includes(error.message));
  }

  private static isKeyed(provider: Provider): boolean {
    return CodexKeyDelivery.isKeyed(provider);
  }

  private async startProgram(command: ProcessCommand, profileDir: string | null, origin: ProcessOrigin, keepsOwnServers: boolean,
    server: readonly string[], start: CodexKeyStart): Promise<AppServerClient> {
    if (!Object.isNull(profileDir))
      mkdirSync(profileDir, { recursive: true });

    const environment = CodexEnvironment.build(await this.starter.readEnvironmentAsync(this.baseEnvironment), profileDir);
    const shared = new CodexServerChoice(CodexAppServerProgram.sharedOf(command), null);
    const program = this.serverProgram;
    const choice = Object.isNull(program) ? shared : await program.choose(command, environment, this.stopping.signal);
    try {
      return await this.startOn(choice, command, environment, origin, keepsOwnServers, server, start);
    }
    catch (error) {
      if (Object.isNull(program) || Object.isNull(choice.download) || this.stopped || start.isEnded || error instanceof ProviderStoppedException)
        throw error;
      program.refuse(choice.download, FailureDescriber.describe(error));
      if (start.isTrial && !await this.exitsInTimeAsync(start))
        throw error;
      return this.startOn(shared, command, environment, origin, keepsOwnServers, server, start);
    }
  }

  private async exitsInTimeAsync(start: CodexKeyStart): Promise<boolean> {
    const elapsed = new AbortController();
    try {
      await Promise.race([start.waitForExitAsync(), this.timer.delayAsync(this.timings.killWait, elapsed.signal)]);
    }
    finally {
      elapsed.abort();
    }
    return start.hasAllExited;
  }

  private async startOn(choice: CodexServerChoice, command: ProcessCommand, environment: NodeJS.ProcessEnv, origin: ProcessOrigin, keepsOwnServers: boolean,
    route: readonly string[], start: CodexKeyStart): Promise<AppServerClient> {
    this.delivery.checkStart(start);
    const server = choice.command.withArguments(...route);
    const client = new AppServerClient(
      (keepsOwnServers ? server : server.withArguments(Resources.codexConfigArgument, Resources.codexAppsOffArgument)).withOrigin(origin).inOwnGroup(),
      environment, this.clientInfo, this.starter, this.timings, this.log, this.timer, this.leftGit);
    start.add(client);
    this.checks.set(client, new CodexVersionCheck(this.versionReader.readStamp(command)));
    client.setServerRequestHandler(this.router);
    const started = client.start();
    this.starting.add(client);
    try {
      await started;
    }
    catch (error) {
      await this.stopFailedStart(client);
      if (Object.isNull(choice.download) && FailureDescriber.describe(error).includes(Resources.codexPackageMismatch))
        throw new ProviderStoppedException(Resources.codexUpdatedWhileInUse);
      throw error;
    }
    finally {
      this.starting.delete(client);
    }

    return client;
  }

  private async stopFailedStart(client: AppServerClient): Promise<void> {
    try {
      await client.stop();
    }
    catch (error) {
      this.log?.write(Resources.formatCodexFailedStartStopFailed(CoreResources.formatFailureKind(error)));
    }
  }

  private forget(key: string, starting: Promise<AppServerClient>): void {
    if (this.clients.get(key) === starting)
      this.clients.delete(key);
  }

  private createForgetHandler(key: string, starting: Promise<AppServerClient>): IExitHandler {
    return {
      handleExitAsync: (): Promise<void> => {
        this.forget(key, starting);
        return Promise.resolve();
      }
    };
  }

  private async openThread(client: AppServerClient, request: TurnRequest, requested: RequestedSettings, servers: readonly string[] | null, listener: ITurnListener,
    served: ServedEndpoint | null, reissue: () => ServedEndpoint | null, loss: SessionLoss | null, signal: AbortSignal): Promise<ThreadStartResult | null> {
    const paramsOf = (connection: ServedEndpoint | null): JsonObject => CodexAdapter.createThreadParams(request.workingDirectory, requested, servers,
      request.instructions, request.environment, CodexAdapter.teamRunServerOf(request.tools ?? null, connection), request.sharedServers, request.isolated,
      CodexAdapter.rootsOf(request), request.delegates, client.version);
    const params = paramsOf(served);
    const resumeId = request.resumeNativeSessionId;
    if (Object.isNull(resumeId)) {
      const fresh = request.compacts ? null : await this.startThread(client, params);
      await loss?.tellAsync(listener);
      return fresh;
    }

    try {
      const keepsTier = !CodexAdapter.keepsThread(request) || !Object.isNull(requested.speed);
      return await this.resumeTwiceAsync(client, keepsTier ? params : CodexAdapter.withoutTier(params), resumeId, signal);
    }
    catch (error) {
      if (signal.aborted || !client.isAlive)
        throw error;
      if (request.requiresSession || !SessionLoss.isSaidIn(FailureDescriber.describe(error), resumeId) || !await SessionLoss.canBeJudgedInAsync(request.workingDirectory))
        throw new SessionUnopenedException(error);
      if (request.compacts)
        return null;
      const started = await this.startThread(client, paramsOf(reissue()));
      await new SessionLoss(resumeId, CodexAdapter.describeFor(request.provider, error)).tellAsync(listener);
      await this.showResultsAsync(request.provider, resumeId, listener);
      return started;
    }
  }

  private static keepsThread(request: TurnRequest): boolean {
    return !Object.isNull(request.resumeNativeSessionId) && Object.isNull(request.requested.model) && Object.isNull(request.requested.effort);
  }

  private static withoutTier(params: JsonObject): JsonObject {
    return Object.fromEntries(Object.entries(params).filter(([t]) => t !== Resources.codexServiceTierField));
  }

  private async resumeTwiceAsync(client: AppServerClient, params: JsonObject, threadId: string, signal: AbortSignal): Promise<ThreadStartResult> {
    try {
      return await this.resumeThread(client, params, threadId);
    }
    catch (error) {
      const reason = FailureDescriber.describe(error);
      if (signal.aborted || !client.isAlive || SessionLoss.isSaidIn(reason, threadId) || reason.includes(Resources.activeWriterMarker))
        throw error;
      return this.resumeThread(client, params, threadId);
    }
  }

  private resumeThread(client: AppServerClient, params: JsonObject, threadId: string): Promise<ThreadStartResult> {
    return this.openExisting(client, Resources.threadResumeMethod, { ...params, [Resources.threadIdField]: threadId }, threadId, null);
  }

  private async openExisting(client: AppServerClient, method: string, request: JsonObject, threadId: string,
    signal: AbortSignal | null): Promise<ThreadStartResult> {
    let unarchived = false;
    let tries = 0;
    for (;;) {
      CodexAdapter.throwIfStopped(signal);
      try {
        return ThreadStartResult.fromJson(await client.request(method, { ...request, [Resources.excludeTurnsField]: true }, this.timings.requestTimeout),
          Resources.resultPath);
      }
      catch (error) {
        const description = FailureDescriber.describe(error);
        if (description.includes(Resources.archivedMarker) && !unarchived) {
          unarchived = true;
          CodexAdapter.throwIfStopped(signal);
          await client.request(Resources.threadUnarchiveMethod, { threadId }, this.timings.requestTimeout);
          continue;
        }
        tries += 1;
        if (!description.includes(Resources.activeWriterMarker) || tries >= Resources.resumeRetryCount)
          throw error;
        await new Promise(resolve => setTimeout(resolve, this.timings.resumeRetryDelay));
      }
    }
  }

  private static throwIfStopped(signal: AbortSignal | null): void {
    if (!Object.isNull(signal))
      signal.throwIfAborted();
  }

  private async startThread(client: AppServerClient, params: JsonObject): Promise<ThreadStartResult> {
    return ThreadStartResult.fromJson(await client.request(Resources.threadStartMethod, params, this.timings.requestTimeout), Resources.resultPath);
  }

  private async readMcpServers(client: AppServerClient, workingDirectory: string): Promise<readonly string[]> {
    return Object.keys(await this.readMcpServerEntries(client, workingDirectory));
  }

  private async readServersToTurnOff(client: AppServerClient, provider: Provider | null, workingDirectory: string): Promise<readonly string[] | null> {
    return CodexAdapter.keepsOwnServers(provider) ? null : this.readMcpServers(client, workingDirectory);
  }

  private async checkServerRouting(client: AppServerClient, request: TurnRequest): Promise<void> {
    if (!Object.isNull(request.provider) && CodexAdapter.isKeyed(request.provider)) {
      await this.checkKeyRouteAsync(client, request.workingDirectory);
      return;
    }
    if (Object.isNull(request.provider) || Object.isNull(request.provider.serverAddress))
      return;
    const response = await client.request(Resources.configReadMethod, { [Resources.cwdField]: request.workingDirectory }, this.timings.requestTimeout);
    const config = JsonReader.fromValue(response, Resources.resultPath).readObject(Resources.configField);
    const chosen = config.hasField(Resources.codexModelProviderSetting) ? config.readNullableString(Resources.codexModelProviderSetting) : null;
    if (chosen !== Resources.codexServerProviderId)
      throw new Error(Resources.formatCodexProviderOverridden(chosen));
    const entry = config.readObject(Resources.codexModelProvidersSetting).readObject(Resources.codexServerProviderId);
    const extra = Object.entries(entry.toJson())
      .filter(([name, value]) => !Resources.codexServerProviderFields.includes(name) && value !== null && value !== false).map(([name]) => name);
    if (extra.length > 0)
      throw new Error(Resources.formatCodexServerProviderTaken(extra));
  }

  private async readMcpServerEntries(client: AppServerClient, workingDirectory: string): Promise<JsonObject> {
    const response = await client.request(Resources.configReadMethod, { [Resources.cwdField]: workingDirectory }, this.timings.requestTimeout);
    const config = JsonReader.fromValue(response, Resources.resultPath).readObject(Resources.configField);
    return config.hasField(Resources.mcpServersSetting) ? config.readObject(Resources.mcpServersSetting).toJson() : {};
  }

  private static threadKeyOf(request: TurnRequest, requested: RequestedSettings, servers: readonly string[] | null): string {
    const environment = Object.fromEntries(Object.entries(request.environment).filter(([t]) => t !== ProtocolResources.senderTokenVariable));
    const settings = new RequestedSettings(requested.kind, null, null, null, null, false, requested.contextWindow);
    const params = CodexAdapter.createThreadParams(request.workingDirectory, settings, servers, request.instructions, environment, null, request.sharedServers,
      request.isolated, CodexAdapter.rootsOf(request), request.delegates);
    return JSON.stringify([CodexAdapter.keepsOwnServers(request.provider), params]);
  }

  private static createThreadParams(workingDirectory: string, requested: RequestedSettings, servers: readonly string[] | null, instructions: string | null = null,
    environment: Readonly<Record<string, string>> = {}, teamRun: JsonObject | null = null, shared: readonly SharedMcpServerDefinition[] = [], isolated: boolean = false,
    roots: readonly string[] = [], delegates: boolean = true, version: string | null = null): JsonObject {
    const mcpServers: Record<string, JsonValue> = {
      ...Object.fromEntries((servers ?? []).map(t => [t, { [Resources.enabledSetting]: false }])),
      ...Object.fromEntries(shared.map(t => [t.name, CodexAdapter.sharedServerOf(t)]))
    };
    if (!Object.isNull(teamRun))
      mcpServers[ProtocolResources.mcpServerName] = teamRun;
    const config: { [key: string]: JsonValue } = {
      mcp_servers: mcpServers,
      features: { ...Object.isNull(servers) ? {} : { plugins: false, apps: false }, ...Resources.codexOwnComputerToolsOff,
        ...delegates ? {} : Resources.codexDelegationOff },
      tools: { update_plan: { enabled: true } },
      ...isolated ? Resources.codexNoToolsConfig : {},
      ...isolated || !delegates && !CodexAdapter.isBefore(version, Resources.codexAgentsSettingVersion) ? Resources.codexAgentsOff : {}
    };
    if (!Object.isNull(requested.effort))
      config[Resources.modelReasoningEffortSetting] = requested.effort;
    if (!Object.isNull(requested.contextWindow))
      config[Resources.codexModelContextWindowSetting] = requested.contextWindow;
    const sandbox = isolated ? Resources.readOnlySandbox : CodexAdapter.sandboxOf(CodexAdapter.modeOf(requested)).sandbox;
    if (roots.length > 0 && sandbox === Resources.workspaceWriteSandbox)
      config[Resources.codexWorkspaceWriteSetting] = { writable_roots: [...roots] };
    for (const [name, value] of Object.entries(environment))
      config[Resources.formatShellEnvironmentSetting(name.toUpperCase() === Resources.pathVariable ? Resources.pathVariable : name)] = value;

    return {
      ...isolated ? Resources.codexIsolatedStart : {},
      cwd: workingDirectory,
      model: requested.model,
      sandbox,
      approvalPolicy: isolated ? Resources.neverApprovalPolicy : CodexAdapter.sandboxOf(CodexAdapter.modeOf(requested)).approvalPolicy,
      [Resources.approvalsReviewerField]: Resources.personReviewer,
      ephemeral: isolated,
      developerInstructions: instructions ?? String.empty,
      config,
      [Resources.codexServiceTierField]: requested.speed === Resources.codexStandardTier ? null : requested.speed
    };
  }

  private static isBefore(version: string | null, first: string): boolean {
    const read = CodexAdapter.versionOf(version);
    return !Object.isNull(read) && read.compareTo(SemanticVersion.parse(first)) < 0;
  }

  private static isAtLeast(version: string | null, first: string): boolean {
    return !Object.isNull(CodexAdapter.versionOf(version)) && !CodexAdapter.isBefore(version, first);
  }

  private static versionOf(version: string | null): SemanticVersion | null {
    return Object.isNull(version) ? null : SemanticVersion.tryParseShortened(version);
  }

  private static withWindows(model: ProviderModel, reported: number | null): ProviderModel {
    return new ProviderModel(model.id, model.displayName, model.description, model.effortLevels, model.isDefault, model.resolvedModel, model.supportsImages,
      model.defaultEffort, model.effortNames, model.speeds, model.defaultSpeed, CodexAdapter.windowsOf(reported), model.unavailableReason,
      model.configuredEffort, model.effortNotes);
  }

  private static windowsOf(reported: number | null): ProviderContextWindows {
    const rounding = Resources.codexWindowRounding;
    const own = Object.isNull(reported) ? [] : [Math.round(reported / Resources.codexUsableWindowShare / rounding) * rounding];
    const minimum = Resources.codexContextWindowMinimum;
    const presets = [...new Set([...Resources.codexContextWindowPresets, ...own])].filter(t => t >= minimum).toSorted((a, b) => a - b);
    return new ProviderContextWindows(presets, minimum, null, false);
  }

  private static windowKey(provider: Provider | null, model: string): string {
    return JSON.stringify([provider?.id ?? null, model]);
  }

  private static teamRunServerOf(tools: TurnTools | null, served: ServedEndpoint | null): JsonObject | null {
    if (Object.isNull(tools) || Object.isNull(served))
      return null;
    return {
      url: served.url,
      [Resources.codexHttpHeadersSetting]: { [Resources.authorizationHeader]: Resources.formatBearerValue(served.token) },
      [Resources.codexToolTimeoutSetting]: Resources.codexToolTimeoutSeconds,
      [Resources.codexToolsSetting]: Object.fromEntries(tools.approvedTools.map(t => [t, { [Resources.codexToolApprovalSetting]: Resources.codexToolsApprovalMode }]))
    };
  }

  private static sharedServerOf(server: SharedMcpServerDefinition): JsonObject {
    const command = server.command;
    if (!Object.isNull(command))
      return { command: CodexAdapter.launch.program, args: CodexAdapter.launch.argumentsOf(command, server.arguments, server.variables),
        env: CodexAdapter.launch.environmentOf({}), [Resources.codexEnvironmentVariablesSetting]: [...server.variables] };
    const http: Record<string, JsonValue> = { url: String(server.url), [Resources.codexHttpHeaderVariablesSetting]: Object.fromEntries(server.headers.map(t => [t.name, t.variable])) };
    if (!Object.isNull(server.bearerVariable))
      http[Resources.codexBearerVariableSetting] = server.bearerVariable;
    return http;
  }

  private async readModels(client: AppServerClient): Promise<readonly ProviderModel[]> {
    const models: Map<string, ProviderModel> = new Map();
    let cursor: string | null = null;
    for (let page = 0; page < Resources.maximumModelPages; page++) {
      const params: JsonObject = Object.isNull(cursor) ? {} : { [Resources.cursorField]: cursor };
      const response = JsonReader.fromValue(await client.request(Resources.modelListMethod, params, this.timings.requestTimeout), Resources.resultPath);
      for (const row of response.readObjectArray(Resources.dataField).filter(t => !t.readBoolean(Resources.hiddenField))) {
        const model = CodexModelReader.read(row);
        models.set(model.id, model);
      }
      cursor = response.readNullableString(Resources.nextCursorField);
      if (Object.isNull(cursor))
        return [...models.values()];
    }
    throw new ModelListException(Resources.modelCatalogTooLarge);
  }

  private async readModelDefaults(client: AppServerClient, workingDirectory: string | null): Promise<CodexModelDefaults | null> {
    try {
      const params: JsonObject = Object.isNull(workingDirectory) ? {} : { [Resources.cwdField]: workingDirectory };
      const response = await client.request(Resources.configReadMethod, params, this.timings.requestTimeout);
      return CodexModelDefaults.fromConfig(JsonReader.fromValue(response, Resources.resultPath).readObject(Resources.configField));
    }
    catch {
      return null;
    }
  }

  private async readSignedIn(client: AppServerClient): Promise<boolean | null> {
    try {
      const response = await client.request(Resources.accountReadMethod, { refreshToken: false }, this.timings.requestTimeout);
      if (!Object.isNull(CodexAccount.fromJson(response, Resources.resultPath)))
        return true;
      return CodexAdapter.needsSignIn(response) ? false : null;
    }
    catch {
      return null;
    }
  }

  private async nameRefusalAsync(client: AppServerClient, turn: CodexTurn): Promise<void> {
    try {
      if (CodexAdapter.needsSignIn(await client.request(Resources.accountReadMethod, { refreshToken: false }, this.timings.accountTimeout)))
        turn.offerSignIn();
    }
    catch (error) {
      this.log?.write(FailureDescriber.describe(error));
    }
  }

  private static needsSignIn(response: unknown): boolean {
    return JsonReader.fromValue(response, Resources.resultPath).toJson()[Resources.requiresOpenaiAuthField] !== false;
  }

  private async readAccount(client: AppServerClient): Promise<CodexAccount | null> {
    const response = await client.request(Resources.accountReadMethod, { refreshToken: false }, this.timings.requestTimeout);
    return CodexAccount.fromJson(response, Resources.resultPath);
  }

  private childThreadsOf(threadId: string): Map<string, JsonObject> {
    const known = this.childThreads.get(threadId) ?? new Map<string, JsonObject>();
    this.childThreads.set(threadId, known);
    return known;
  }

  private interrupt(client: AppServerClient, turn: CodexTurn, tasks: CodexTasks, moves: CodexMoves | null, subAgents: CodexSubAgents): void {
    const waitedOn = moves?.waitedOn ?? null;
    tasks.interrupt(waitedOn);
    if (!Object.isNull(waitedOn))
      for (const earlier of this.taskLists)
        if (earlier instanceof CodexTasks && earlier !== tasks && earlier.threadId === turn.threadId)
          earlier.silence(waitedOn);
    const interrupted = turn.requestInterrupt()
      ?.then(turnId => client.request(Resources.turnInterruptMethod, { threadId: turn.threadId, turnId }, this.timings.interruptTimeout))
      .catch(() => undefined);
    void subAgents.stopAll(interrupted ?? Promise.resolve(), this.timings.interruptTimeout);
  }

  private async steer(client: AppServerClient, turn: CodexTurn, turnId: string, steer: TurnSteer): Promise<boolean> {
    if (!client.isAlive)
      return false;
    const input = CodexAdapter.inputOf(steer.text, steer.attachments);
    try {
      await turn.steers.sendAsync(input, async clientUserMessageId => {
        await client.request(Resources.turnSteerMethod, { threadId: turn.threadId, clientUserMessageId, input, expectedTurnId: turnId }, this.timings.requestTimeout);
      });
      return true;
    }
    catch (error) {
      if (error instanceof AppServerException)
        return false;
      throw error;
    }
  }

  private static async consumeAsync(client: AppServerClient, params: JsonObject, timeout: number): Promise<unknown> {
    try {
      return await client.request(Resources.resetCreditConsumeMethod, params, timeout);
    }
    catch (error) {
      throw error instanceof AppServerException ? new ProviderRefusedException(Resources.formatCodexSaid(error.error.message), error) : error;
    }
  }

  private static inputOf(text: string, attachments: readonly MessageAttachment[], notes: readonly string[] = []): JsonObject[] {
    return [CodexAdapter.textInputOf(text), ...notes.map(t => CodexAdapter.textInputOf(t)),
      ...attachments.filter(t => t.isImage).map(t => ({ type: Resources.localImageInputType, path: t.path }))];
  }

  private static textInputOf(text: string): JsonObject {
    return { type: Resources.textInputType, text, text_elements: [] };
  }

  private static modeOf(requested: RequestedSettings): string | null {
    return requested.planFirst ? Resources.codexPlanMode : requested.mode;
  }

  private collaborationOf(requested: RequestedSettings, started: ThreadStartResult, model: string, effort: string | null): JsonObject | null {
    const plans = CodexAdapter.modeOf(requested) === Resources.codexPlanMode;
    if (!plans && started.collaborationMode !== Resources.codexPlanMode && !this.planningThreads.has(started.threadId))
      return null;
    return {
      [Resources.codexModeField]: plans ? Resources.codexPlanMode : Resources.codexDefaultCollaboration,
      [Resources.codexCollaborationSettingsField]: { [Resources.modelField]: model, [Resources.codexReasoningEffortSetting]: effort,
        [Resources.codexDeveloperInstructionsSetting]: null }
    };
  }

  private static sandboxOf(requested: string | null): CodexSandbox {
    return CodexAdapter.sandboxes.find(t => t.mode === requested) ?? CodexAdapter.defaultSandbox;
  }

  private static tierOf(speed: string | null): string | null | undefined {
    return Object.isNull(speed) ? undefined : speed === Resources.codexStandardTier ? null : speed;
  }

  private static noteSettings(held: ICodexHold, turn: CodexTurn, policy: JsonObject | null, mode: string | null, changes: CodexSettingsChange | null,
    wasUnsure: boolean, isSpeedChosen: boolean): void {
    held.isUnsure = wasUnsure && Object.isUndefined(changes?.serviceTier);
    held.observed = turn.settings;
    held.isSpeedChosen = isSpeedChosen;
    if (!Object.isNull(policy)) {
      held.mode = mode;
      held.isPolicyUnsure = false;
    }
    changes?.noteIn(held);
  }

  private static rootsOf(request: TurnRequest): readonly string[] {
    return [...Object.isNull(request.scratchDirectory) ? [] : [request.scratchDirectory], ...request.extraDirectories];
  }

  private static policyOf(mode: string | null, roots: readonly string[]): JsonObject {
    const { sandbox, approvalPolicy: approval } = CodexAdapter.sandboxOf(mode);
    const policy = sandbox === Resources.dangerFullAccessSandbox ? { type: Resources.dangerFullAccessPolicy }
      : sandbox === Resources.readOnlySandbox ? { type: Resources.readOnlyPolicy, networkAccess: false }
        : { type: Resources.workspaceWritePolicy, writableRoots: [...roots], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false };
    return { [Resources.approvalPolicyField]: approval, [Resources.approvalsReviewerField]: Resources.personReviewer, [Resources.sandboxPolicyField]: policy };
  }

  private static keepsOwnServers(provider: Provider | null): boolean {
    return provider?.ownMcpServers === true;
  }

  private static keyOf(provider: Provider | null): string {
    return CodexAdapter.serverKey(CodexAdapter.profileOf(provider), CodexAdapter.keepsOwnServers(provider));
  }

  private static serverKey(profile: string, own: boolean): string {
    return JSON.stringify([profile, own]);
  }

  private static profileOf(provider: Provider | null): string {
    return Object.isNull(provider) ? Resources.defaultProfileKey
      : JSON.stringify([provider.id, provider.profileDir, provider.serverAddress, provider.apiKeyId]);
  }

  private static serverArgumentsOf(provider: Provider | null): readonly string[] {
    if (Object.isNull(provider) || Object.isNull(provider.serverAddress))
      return [];
    const settings = [[Resources.codexModelProviderSetting, Resources.codexServerProviderId], [Resources.codexServerNameSetting, Resources.codexServerName],
      [Resources.codexServerBaseUrlSetting, `${provider.serverAddress}${Resources.codexServerApiPath}`],
      [Resources.codexServerWireApiSetting, Resources.codexServerWireApi]];
    return settings.flatMap(([name, value]) => [Resources.codexConfigArgument, `${name}=${JSON.stringify(value)}`]);
  }

  private static createExitHandler(client: AppServerClient, turn: CodexTurn, listener: ITurnListener): IExitHandler {
    return {
      handleExitAsync: exit => {
        if (Object.isNull(client.stopReason))
          listener.onProgramExit?.(exit.code, exit.signal);
        turn.fail(client.stopReason ?? Resources.appServerExitedDuringTurn);
        return Promise.resolve();
      }
    };
  }

  private static isSignInPage(url: string): boolean {
    if (!URL.canParse(url))
      return false;
    const page = new URL(url);
    return page.protocol === Resources.httpsProtocol && page.host === Resources.codexSignInHost && page.username.length === 0 && page.password.length === 0;
  }

  private static async untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
    const aborted = Promise.withResolvers<never>();
    const abort = (): void => aborted.reject(new SignInException(Resources.codexSignInCancelled));
    signal.addEventListener(Resources.abortEvent, abort, { once: true });
    try {
      return await Promise.race([work, aborted.promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, abort);
    }
  }

  private static throwIfAborted(signal: AbortSignal): void {
    if (signal.aborted)
      throw new SignInException(Resources.codexSignInCancelled);
  }

  private static failUnopened(request: TurnRequest, error: string, harnessVersion: string | null): TurnResult {
    return TurnResult.ofUnopenedSession(String(request.resumeNativeSessionId), new ObservedSettings(Resources.codexKindId, null, null, harnessVersion), error);
  }

  private static failUnsent(request: TurnRequest, error: string, harnessVersion: string | null): TurnResult {
    return new TurnResult(TurnOutcome.Failed, request.resumeNativeSessionId, new ObservedSettings(Resources.codexKindId, null, null, harnessVersion),
      error, null, null, null, null, false);
  }
}
