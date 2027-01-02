/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

import { CheckpointsService } from "@noldova/checkpoints/runtime";
import {
  type EventChannel,
  type IMethodHandler,
  type IRuntimePart,
  type IRuntimePartContext,
  type Migration,
  PermissionAccessException,
  ProductInfo,
  type Registration,
  type RequestContext,
  RuntimeBuild
} from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import {
  AccountLimits,
  ApprovalsService,
  AutomationsService,
  BackgroundTasksService,
  ComputerZone,
  AttachmentStore,
  ChangeRecordMove,
  ChatEngine,
  ChatScratchService,
  ScratchRulesService,
  UnusedFilesService,
  ChatsService,
  ConnectionReader,
  DiskRoom,
  QuietTime,
  SpaceMover,
  ApiKeyStore,
  ApiKeysService,
  InstructionsService,
  CommitTextReader,
  IssueRecorder,
  NotPutBackService,
  PersonFlagsService,
  BranchPushesService,
  EarlierPushes,
  OwedPushes,
  PushRecorder,
  DatabaseContext,
  DraftsService,
  EventHub,
  type EventSubscription,
  FolderCheckTimings,
  FolderProbe,
  HeldDatabases,
  HeldTimer,
  type ILog,
  type ITimer,
  KnownDrives,
  MessagesService,
  PlanUsageService,
  ProjectsService,
  ProvidersService,
  type ProviderKindRegistry,
  AcpAgentsService,
  ProviderKindsService,
  ProviderUpdates,
  ReadingPositionsService,
  RequestDispatcher,
  Resources as CoreResources,
  type TeammateCommand,
  SharedMcpServersService,
  ComputerUseGrantsService,
  ComputerUseGrantTimings,
  NodeTimer,
  StoppedBackupStore,
  TeammateIssuesService,
  TeammatesService,
  OrganizationService,
  WindowsService,
  WorksService
} from "@noldova/teamrun.core";
import { CliPart } from "@noldova/teamrun.cli";
import { ClaudeAdapter } from "@noldova/teamrun.providers";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { DataFolder, EventName, FilesNotPutBack, MessageSendParams, MethodName, Resources as ProtocolResources, WaitingMessageAddParams,
  WaitingMessageEditParams, WaitingMessageIdParams } from "@noldova/teamrun.protocol";
import { RuntimeTerminalOwners } from "@noldova/terminal.protocol";

import { ChangeGuard } from "../enums/change-guard.js";
import { RuntimePartException } from "../exceptions/runtime-part.exception.js";
import type { IProviderKindRegistryFactory } from "../interfaces/i-provider-kind-registry-factory.js";
import { Resources } from "../resources.js";
import { AfterFirstAnswerMethod } from "./after-first-answer-method.js";
import { AnswerPersonTool } from "./answer-person-tool.js";
import { TakeWaitingMessagesTool } from "./take-waiting-messages-tool.js";
import { AppDatabaseFiles } from "./app-database-files.js";
import { ChangeSubjects } from "./change-subjects.js";
import { ChatPagesRemover } from "./chat-pages-remover.js";
import { ChatTerminalsCloser } from "./chat-terminals-closer.js";
import { ClaudeMemorySetting } from "./claude-memory-setting.js";
import { ReplyStepLimitSetting } from "./reply-step-limit-setting.js";
import { RestorableBackupMethod } from "./restorable-backup-method.js";
import { CreatedPullRequests } from "./created-pull-requests.js";
import { OutsideSendMethod } from "./outside-send-method.js";
import { PushRemotes } from "./push-remotes.js";
import { CommandMoveTool } from "./command-move-tool.js";
import { CommandTool } from "./command-tool.js";
import { DailyBackupLetGoMethod } from "./daily-backup-let-go-method.js";
import { DailyBackupMethod } from "./daily-backup-method.js";
import { DailyBackupRepair } from "./daily-backup-repair.js";
import { DailyBackupSetting } from "./daily-backup-setting.js";
import { DispatchedMethod } from "./dispatched-method.js";
import { EventForwarder } from "./event-forwarder.js";
import { GitHubAutomationWatcher } from "./github-automation-watcher.js";
import { FittedTools } from "./fitted-tools.js";
import { FileShareMethod } from "./file-share-method.js";
import { GrantedAttachmentMethod } from "./granted-attachment-method.js";
import { HeldRuntime } from "./held-runtime.js";
import { HopLimitSetting } from "./hop-limit-setting.js";
import { IdleCompactionSetting } from "./idle-compaction-setting.js";
import { TitleModelSetting } from "./title-model-setting.js";
import { HostedMigrations } from "./hosted-migrations.js";
import { InProcessCliContext } from "./in-process-cli-context.js";
import { IssueGiveTool } from "./issue-give-tool.js";
import { MainProcessMethod } from "./main-process-method.js";
import { MethodTool } from "./method-tool.js";
import { OwnRemindersTool } from "./own-reminders-tool.js";
import { OwnSettingsTool } from "./own-settings-tool.js";
import { PanelTool } from "./panel-tool.js";
import { DiskWaitNotice } from "./disk-wait-notice.js";
import { DiskWaits } from "./disk-waits.js";
import { ModuleDatabaseProvider } from "./module-database-provider.js";
import { ModuleDatabaseReader } from "./module-database.reader.js";
import { PermissionAnswerer } from "./permission-answerer.js";
import { ProviderKindRegistryFactory } from "./provider-kind-registry-factory.js";
import { ProviderCreateMethod } from "./provider-create-method.js";
import { ProviderUpdateMethod } from "./provider-update-method.js";
import { ProviderUpdateNotices } from "./provider-update-notices.js";
import { ProviderUpdatesSetting } from "./provider-updates-setting.js";
import { AutomationNotices } from "./automation-notices.js";
import { AutomationProposeTool } from "./automation-propose-tool.js";
import { ReplyFailureNotices } from "./reply-failure-notices.js";
import { LastingWorkReport } from "./lasting-work-report.js";
import { VoiceService } from "./voice/voice.service.js";
import { WaitingAnswers } from "./waiting-answers.js";
import { ReplyAwake } from "./reply-awake.js";
import { ReplyWork } from "./reply-work.js";
import { RuntimeAppDescriptions } from "./runtime-app-descriptions.js";
import { RuntimeProcessStarter } from "./runtime-process-starter.js";
import { RuntimeCommandStarter } from "./runtime-command-starter.js";
import { CommandStartTool } from "./command-start-tool.js";
import { CommandTools } from "./command-tools.js";
import { RuntimeRememberedAppGrants } from "./runtime-remembered-app-grants.js";
import { RuntimeScratchTrash } from "./runtime-scratch-trash.js";
import { McpHttpEndpoint } from "./mcp-http-endpoint.js";
import { OutsideConnectionMethod } from "./outside-connection-method.js";
import { OutsideSessions } from "./outside-sessions.js";
import { RuntimeToolSessions } from "./runtime-tool-sessions.js";
import { OrganizationPlaceTool } from "./organization-place-tool.js";
import { OrganizationReadTool } from "./organization-read-tool.js";
import { ReportTool } from "./report-tool.js";
import { ChatSettingsTool } from "./chat-settings-tool.js";
import { SaveLog } from "./save-log.js";
import { SessionResetTool } from "./session-reset-tool.js";
import { SendTool } from "./send-tool.js";
import { ServedCalls } from "./served-calls.js";
import { ToolUpdateChecks } from "./tool-update-checks.js";
import { SharedMcpAccounts } from "./shared-mcp-accounts.js";
import { SharedMcpOauth } from "./shared-mcp-oauth.js";
import { StoppedBackupNotice } from "./stopped-backup-notice.js";
import { SubAgentTool } from "./sub-agent-tool.js";
import { SubAgentTools } from "./sub-agent-tools.js";
import { TeammateCommandFolder } from "./teammate-command-folder.js";
import { AskAccounts } from "./ask-accounts.js";
import { AskCatalogs } from "./ask-catalogs.js";
import { AskListMethod } from "./ask-list-method.js";
import { TeammateAskMethod } from "./teammate-ask-method.js";
import { WindowClients } from "./window-clients.js";
import { TeamRunChanges } from "./teamrun-changes.js";
import { TeamRunPagesHost } from "./teamrun-pages-host.js";
import { PageVersionMove } from "./page-version-move.js";
import { Pages } from "./pages/pages.js";
import { PersonMethod } from "./person-method.js";
import { PersonFlagTool } from "./person-flag-tool.js";
import { TeamRunTools } from "./teamrun-tools.js";
import { WorkingMethod } from "./working-method.js";
import { WrittenTimes } from "./written-times.js";

export class RuntimePart implements IRuntimePart {
  private static readonly WORK: ReadonlyMap<string, string> = new Map([
    [MethodName.ChatRewind, Resources.rewindWork],
    [MethodName.ChatMove, Resources.moveWork],
    [MethodName.ChatScratchClean, Resources.scratchCleanWork],
    [MethodName.ScratchRulesRun, Resources.scratchCleanWork],
    [MethodName.UnusedFilesClean, Resources.unusedCleanWork],
    [MethodName.UnusedCheckpointsDelete, Resources.unusedCheckpointsWork],
    [MethodName.UnusedCheckpointsFinish, Resources.unusedFinishWork],
    [MethodName.ProviderKindInstall, Resources.installWork],
    [MethodName.ProviderSignIn, Resources.signInWork],
    [MethodName.ProviderProfileDiscover, Resources.discoverWork]
  ]);
  private static readonly AWAITED: ReadonlySet<string> = new Set([MethodName.ChatRewind, MethodName.ChatMove, MethodName.ChatScratchClean, MethodName.ScratchRulesRun,
    MethodName.UnusedFilesClean, MethodName.UnusedCheckpointsDelete, MethodName.UnusedCheckpointsFinish]);
  private static readonly UNDISPATCHED: ReadonlySet<string> = new Set([MethodName.TeammateAsk, MethodName.ModelAsk, MethodName.AskProviderList, MethodName.AskTeammateList,
    MethodName.OutsideConnectionRead, MethodName.OutsideTokenReset,
    MethodName.DailyBackupRead, MethodName.DailyBackupLetGo, MethodName.RestorableBackupRead]);
  private static readonly MAIN_PROCESS_ONLY: ReadonlySet<string> = new Set([MethodName.ApprovalDecide, MethodName.WindowFocused, MethodName.WindowClosed,
    MethodName.WindowReload, MethodName.PanelAnswered, MethodName.ChatSetMemberMode, MethodName.ChatSetPlanFirst, MethodName.MessageApprovePlan,
    MethodName.MessageCommandMove, MethodName.MessageSteer, MethodName.ChatResponderSet, MethodName.AcpLocalCommandAdd,
    MethodName.SharedMcpServerCreate, MethodName.SharedMcpServerUpdate, MethodName.SharedMcpProviderSet, MethodName.SharedMcpTeammateSet, MethodName.SharedMcpSecretSet,
    MethodName.ApiKeyCreate, MethodName.ApiKeyRename, MethodName.ApiKeyRemove, MethodName.ProviderApiKeySet,
    MethodName.InstructionEdit, MethodName.InstructionReset, MethodName.InstructionKeep,
    MethodName.ChatScratchClean, MethodName.ScratchRulesSave, MethodName.ScratchRulesRun, MethodName.UnusedFilesClean, MethodName.UnusedCheckpointsDelete,
    MethodName.UnusedCheckpointsFinish, MethodName.AutomationSave, MethodName.AutomationRemove, MethodName.AutomationSwitch, MethodName.AutomationRunNow,
    MethodName.AutomationStop, MethodName.AutomationHold, MethodName.AutomationAgree]);
  private static readonly PERSON: ReadonlySet<string> = new Set([MethodName.DraftSave, MethodName.DraftRead, MethodName.DraftDiscard, MethodName.MessageSearch,
    MethodName.MessageList, MethodName.MessageListOpen, MethodName.MessagePage, MethodName.MessageSummary, MethodName.MessageDetails, MethodName.MessageSend,
    MethodName.WaitingMessageAdd]);
  private static readonly MODE_SETTING: ReadonlySet<string> = new Set([MethodName.TeammateCreate, MethodName.TeammateUpdate]);

  private readonly registries: IProviderKindRegistryFactory;
  private readonly productVersion: string | null;
  private readonly commands: TeammateCommandFolder;
  private database: DatabaseContext | null = null;
  private heldDatabases: HeldDatabases | null = null;
  private engine: ChatEngine | null = null;
  private tasks: BackgroundTasksService | null = null;
  private readonly endpoints: (log: ILog) => McpHttpEndpoint;
  private readonly databaseTimer: ITimer;
  private readonly drives: KnownDrives;
  private readonly voices: (context: IRuntimePartContext) => VoiceService | null;
  private diskWaits: DiskWaits | null = null;
  private held: HeldRuntime | null = null;
  private endpoint: McpHttpEndpoint | null = null;
  private outside: OutsideSessions | null = null;
  private pages: Pages | null = null;
  private readonly quiet: QuietTime;
  private mover: SpaceMover | null = null;
  private checkpointsRelease: (() => void) | null = null;
  private registry: ProviderKindRegistry | null = null;
  private providers: ProvidersService | null = null;
  private work: ReplyWork | null = null;
  private awake: ReplyAwake | null = null;
  private lasting: LastingWorkReport | null = null;
  private waiting: WaitingAnswers | null = null;
  private failures: ReplyFailureNotices | null = null;
  private updates: ProviderUpdates | null = null;
  private planUsage: PlanUsageService | null = null;
  private automations: AutomationsService | null = null;
  private automationNotices: AutomationNotices | null = null;
  private works: WorksService | null = null;
  private voice: VoiceService | null = null;
  private awaited: WorkingMethod[] = [];
  private sweepStop: AbortController | null = null;
  private recorder: PushRecorder | null = null;
  private issues: IssueRecorder | null = null;
  private commitTexts: CommitTextReader | null = null;
  private sweeping: Promise<void> = Promise.resolve();
  private answerer: Registration | null = null;
  private sessionStops: Registration | null = null;
  private agentStops: Registration[] = [];
  private updateStop: (() => void) | null = null;
  private subscriptions: EventSubscription[] = [];
  private backupRelease: (() => void) | null = null;
  private stoppedBackup: StoppedBackupNotice | null = null;

  public readonly migrations: readonly Migration[] = HostedMigrations.all;
  public readonly settlesRestore: boolean = true;

  public constructor(registries: IProviderKindRegistryFactory = ProviderKindRegistryFactory.fromProcess(), productVersion: string | null = null,
    commands: TeammateCommandFolder = TeammateCommandFolder.fromProcess(), endpoints: (log: ILog) => McpHttpEndpoint = t => new McpHttpEndpoint(t),
    databaseTimer: ITimer = new NodeTimer(), drives: KnownDrives = KnownDrives.shared,
    voices: (context: IRuntimePartContext) => VoiceService | null = t => VoiceService.of(t)) {
    this.registries = registries;
    this.productVersion = productVersion;
    this.commands = commands;
    this.endpoints = endpoints;
    this.databaseTimer = databaseTimer;
    this.quiet = new QuietTime(databaseTimer);
    this.drives = drives;
    this.voices = voices;
  }

  public async activateAsync(context: IRuntimePartContext): Promise<void> {
    if (!Object.isNull(this.database))
      throw new RuntimePartException(Resources.partAlreadyActive);

    this.drives.start();
    try {
      await this.composeAsync(context);
    }
    catch (error) {
      await this.deactivateAsync().catch(() => undefined);
      throw error;
    }
  }

  public async deactivateAsync(): Promise<void> {
    this.diskWaits?.close();
    this.diskWaits = null;
    this.held?.[Symbol.dispose]();
    this.held = null;
    this.providers?.stopChecks();
    this.sweepStop?.abort();
    for (const method of this.awaited)
      method.close();
    this.answerer?.[Symbol.dispose]();
    this.answerer = null;
    this.sessionStops?.[Symbol.dispose]();
    this.sessionStops = null;
    for (const registration of this.agentStops)
      registration[Symbol.dispose]();
    this.agentStops = [];
    this.backupRelease?.();
    this.backupRelease = null;
    this.stoppedBackup?.[Symbol.dispose]();
    this.stoppedBackup = null;
    this.updateStop?.();
    this.updateStop = null;
    for (const subscription of this.subscriptions)
      subscription[Symbol.dispose]();
    this.subscriptions = [];
    this.work?.[Symbol.dispose]();
    this.work = null;
    this.awake?.[Symbol.dispose]();
    this.awake = null;
    this.lasting?.[Symbol.dispose]();
    this.lasting = null;
    this.waiting?.[Symbol.dispose]();
    this.waiting = null;
    this.failures?.[Symbol.dispose]();
    this.failures = null;
    this.automationNotices?.[Symbol.dispose]();
    this.automationNotices = null;
    this.updates?.[Symbol.dispose]();
    this.updates = null;
    try {
      await this.automations?.stopClockAsync();
      this.automations = null;
      await this.works?.stopAsync();
      this.works = null;
      await this.voice?.closeAsync();
      this.voice = null;
      await this.mover?.[Symbol.asyncDispose]();
      this.mover = null;
      await this.pages?.closeAsync();
      this.pages = null;
      await this.outside?.closeAsync();
      this.outside = null;
      await this.endpoint?.closeAsync();
      this.endpoint = null;
      await Promise.all(this.awaited.map(t => t.whenIdle()));
      const replies = this.engine?.shutdown() ?? Promise.resolve();
      await this.waitForRepliesAsync(replies);
      const results = await Promise.allSettled((this.registry?.all() ?? []).map(t => t.shutdown()));
      await replies;
      if (results.some(t => t.status === Resources.rejectedStatus))
        throw new RuntimePartException(Resources.providersDidNotStop);
    }
    finally {
      this.drives.stop();
      try {
        await this.sweeping;
        await this.recorder?.whenIdleAsync();
        await this.issues?.whenIdleAsync();
        await this.commitTexts?.whenIdleAsync();
        await this.tasks?.closeAsync();
      }
      finally {
        this.tasks = null;
        this.checkpointsRelease?.();
        this.checkpointsRelease = null;
        this.planUsage?.[Symbol.dispose]();
        await this.planUsage?.whenKeptAsync();
        this.planUsage = null;
        try {
          await this.database?.[Symbol.asyncDispose]();
        }
        finally {
          this.database = null;
          this.heldDatabases?.[Symbol.dispose]();
          this.heldDatabases = null;
          this.engine = null;
          this.registry = null;
          this.providers = null;
          this.awaited = [];
          this.sweepStop = null;
          this.recorder = null;
          this.issues = null;
          this.commitTexts = null;
          this.sweeping = Promise.resolve();
        }
      }
    }
  }

  private async waitForRepliesAsync(replies: Promise<void>): Promise<void> {
    const waited = new AbortController();
    try {
      await Promise.race([replies, this.databaseTimer.delayAsync(Resources.repliesStopWait, waited.signal)]);
    }
    finally {
      waited.abort();
    }
  }

  private static followUpdate(context: IRuntimePartContext, engine: ChatEngine): void {
    if (context.updates.isPreparing)
      engine.prepareUpdate();
    else
      void engine.giveUpUpdateAsync()
        .catch((error: unknown) => context.log.write(Resources.formatResumeFailed(CoreResources.formatFailureKind(error))));
  }

  private async composeAsync(context: IRuntimePartContext): Promise<void> {
    const starter = new RuntimeProcessStarter(context, await context.getWorkFolderAsync(), process.platform,
      origin => this.engine?.noteProgramRefused(origin?.kind ?? null, origin?.providerId ?? null));
    const version = this.productVersion ?? RuntimeBuild.identity.productVersion;
    RuntimePart.startSaves(context);
    const events = new EventHub(context.log);
    const diskWaits = new DiskWaits(this.databaseTimer, new DiskWaitNotice(context));
    this.diskWaits = diskWaits;
    const held = new HeldRuntime(context.log);
    this.held = held;
    const provider = new ModuleDatabaseProvider(context.database, diskWaits, new SaveLog(context.log, this.databaseTimer, performance, held), held);
    const options = new DbContextOptionsBuilder().use(provider, new DataSource(Resources.dataSourceName, context.moduleFolder));
    const databaseFiles = new AppDatabaseFiles(context.moduleFolder);
    this.heldDatabases = new HeldDatabases(() => databaseFiles.list());
    const database = DatabaseContext.attach(options, context.moduleFolder, context.log, this.databaseTimer);
    this.database = database;
    const apiKeyStore = new ApiKeyStore(database, context.secrets, context.log);
    const registry = this.registries.create(version, context.moduleFolder, starter, context.log, apiKeyStore,
      ReplyStepLimitSetting.readerOf(context.settings), new HeldTimer(held));
    this.registry = registry;
    const failed = () => context.log.write(Resources.askModelsNotSaved);
    const askCatalogs = new AskCatalogs(database.database.connection, registry, failed);
    registry.keepCatalogAsync = (owner, list, isolated, account) => askCatalogs.saveAsync(owner, list, isolated, account)
      .catch(failed);
    registry.savedLackingAsync = (accounts, model, transaction) => askCatalogs.lackingAsync(accounts, model, transaction);
    for (const adapter of registry.all())
      if (adapter instanceof ClaudeAdapter)
        adapter.readSpeedCatalogAsync = (owner, read) => registry.keepingAsync(owner, read);
    const attachments = new AttachmentStore(database.dataDirectory);
    const drafts = new DraftsService(database, attachments, context.log);
    const background = new ModuleDatabaseReader(context.database, new ConnectionReader(database));
    const chats = new ChatsService(database, drafts, context.log, background);
    const projects = new ProjectsService(database, chats, drafts, events, new FolderProbe(stat, FolderCheckTimings.createDefault(), new NodeTimer(), undefined, undefined,
      undefined, undefined, held), context.log);
    const messages = new MessagesService(database);
    const approvals = new ApprovalsService(database);
    const tasks = new BackgroundTasksService(events, undefined, undefined, context.log, database);
    this.tasks = tasks;
    const providers = new ProvidersService(database, registry, chats, events, undefined, context.log);
    this.providers = providers;
    const apiKeys = new ApiKeysService(database, apiKeyStore, registry, providers, context.secrets, events, context.log);
    const organization = new OrganizationService(database);
    const teammates = new TeammatesService(database, providers, chats, organization);
    const planUsage = new PlanUsageService(events, undefined, context.log);
    this.planUsage = planUsage;
    const updateChecks = new ToolUpdateChecks(context.settings);
    const kinds = new ProviderKindsService(registry, providers, events, updateChecks, planUsage, teammates, context.log,
      TitleModelSetting.keeperOf(context.settings));
    const accounts = new SharedMcpAccounts(() => context.findService(Resources.gitHubAccessService, SharedMcpAccounts.isGitHubAccess),
      () => context.findService(Resources.gitRepositoriesService, SharedMcpAccounts.isGitRepositories), context.log);
    const sharedServers = new SharedMcpServersService(database, providers, teammates, registry, () => context.readEnvironmentAsync(), context.secrets,
      new SharedMcpOauth(context.secrets, context.log), accounts, events, context.log);
    const catalog = this.registries.createAcpCatalog?.(version, context.moduleFolder, starter, context.secrets, context.log, new HeldTimer(held)) ?? null;
    const acpAgents = Object.isNull(catalog) ? null : new AcpAgentsService(database, registry, kinds, providers, catalog, context.secrets, events, context.log);
    await acpAgents?.startAsync();
    const command = await this.writeCommandAsync(context);
    const endpoint = this.endpoints(context.log);
    this.endpoint = endpoint;
    const url = await RuntimePart.listenAsync(endpoint, context);
    const approvedTools = [...[...TeamRunTools.all.map(t => t.descriptor).filter(t => t.hints?.isReadOnly === true), ...TeamRunChanges.all.map(t => t.descriptor),
      TeamRunChanges.send, TeamRunChanges.messageReport, TeamRunChanges.resetSession, TeamRunChanges.moveCommand, TeamRunChanges.flag, TeamRunChanges.removeFlag, TeamRunChanges.cancelReminder, TeamRunChanges.setChatSettings, TeamRunChanges.proposeAutomation,
      TeamRunTools.answerPerson, TeamRunTools.takeWaitingMessages, TeamRunTools.ownSettings, TeamRunTools.listReminders, TeamRunTools.organizationPlace, TeamRunTools.readOrganization, ...SubAgentTools.all, ...Pages.tools, TeamRunTools.openPanel, TeamRunTools.closePanel].map(t => t.name), ...Resources.terminalTools,
      ...Resources.computerUseTools, ...Resources.browserTools, ...Resources.gitTools];
    const windows = new WindowsService(events, chats);
    const calls = new ServedCalls();
    const checkpoints = context.getService(Resources.checkpointsServiceName, CheckpointsService);
    const notPutBack = new NotPutBackService(database, chats, projects, events);
    this.checkpointsRelease = checkpoints.onFilesNotPutBack(t =>
      notPutBack.keepAsync(t.identity, t.notPutBack.map(u => new FilesNotPutBack(u.folder, u.paths))));
    const engine = new ChatEngine(database, projects, chats, messages, approvals, providers, teammates, registry, events, attachments,
      HopLimitSetting.readerOf(context.settings), context.log, () => this.readCommandAsync(context, command), tasks, planUsage,
      new RuntimeToolSessions(context.tools, approvedTools, url, windows, new NodeTimer(), calls, new CreatedPullRequests(chats, events, context.log)),
      checkpoints, sharedServers, null, new RuntimeCommandStarter(starter),
      TitleModelSetting.readerOf(context.settings), IdleCompactionSetting.readerOf(context.settings), undefined, HopLimitSetting.turnsReaderOf(context.settings),
      ClaudeMemorySetting.readerOf(context.settings), returned => diskWaits.followReturnAsync(returned), kinds);
    this.engine = engine;
    this.sessionStops = context.tools.onSessionStopped((session, reason) => void engine.stopSessionAsync(session, reason)
      .catch((error: unknown) => context.log.write(Resources.formatSessionStopFailed(CoreResources.formatFailureKind(error)))));
    this.agentStops = [
      context.tools.onStopped(() => {
        void engine.stopAgentsAsync()
          .catch((error: unknown) => context.log.write(Resources.formatStopFailed(CoreResources.formatFailureKind(error))));
        this.automations?.wake();
      }),
      context.tools.onResumed(() => {
        void engine.resumeAgentsAsync()
          .catch((error: unknown) => context.log.write(Resources.formatResumeFailed(CoreResources.formatFailureKind(error))));
        this.automations?.wake();
      })
    ];
    this.updateStop = context.updates.onChanged(() => RuntimePart.followUpdate(context, engine));
    if (context.updates.isPreparing)
      engine.prepareUpdate();
    if (context.tools.isStopped)
      await engine.stopAgentsAsync();
    await drafts.sweepAsync();
    endpoint.serve(engine);
    const channels = new Map<string, EventChannel>(Object.values(EventName).map(t => [t, context.declareEvent(Resources.formatQualifiedName(context.moduleId, t))]));
    this.subscriptions.push(events.subscribe(new EventForwarder(channels, context.log, held)));
    await planUsage.restoreAsync(new AccountLimits(database), await providers.listAsync());
    const scratch = new ChatScratchService(database, chats, messages, engine, new RuntimeScratchTrash(context.trash), context.log);
    const scratchRules = new ScratchRulesService(database, scratch, context.log);
    const restoredFrom = context.database.restoredFrom ?? null;
    if (!Object.isNull(restoredFrom))
      await engine.settleRestoredAsync(restoredFrom, async transaction => {
        await scratchRules.noteRestoredAsync(transaction);
        context.database.settleRestored?.();
      });
    this.answerer = RuntimePart.registerAnswerer(context, engine, calls);
    const pages = new Pages(database.database.connection, context.moduleFolder, new TeamRunPagesHost(chats, database.owedRemovals), context.log);
    await pages.sweepAsync();
    this.pages = pages;
    await pages.serveAsync(context, new NodeTimer());
    const remotes = new PushRemotes(() => context.findService(Resources.gitRepositoriesService, SharedMcpAccounts.isGitRepositories));
    const recorder = new PushRecorder(database, messages, remotes, events, context.log);
    this.subscriptions.push(events.subscribe(recorder));
    const issues = new IssueRecorder(database, messages, events, context.log, background);
    this.subscriptions.push(events.subscribe(issues));
    const sweepStop = new AbortController();
    this.sweepStop = sweepStop;
    const commitTexts = new CommitTextReader(database, remotes, events, context.log, sweepStop.signal);
    this.subscriptions.push(events.subscribe(commitTexts));
    this.recorder = recorder;
    this.commitTexts = commitTexts;
    this.issues = issues;
    const folder = new DataFolder(context.moduleFolder, join(context.moduleFolder, Resources.formatDatabaseFileName(context.moduleId)), homedir());
    const apps = new RuntimeAppDescriptions(() => context.findService(Resources.computerUseAppsService, RuntimeAppDescriptions.isApps));
    const grants = Object.isNull(this.answerer) ? null
      : new ComputerUseGrantsService(new RuntimeRememberedAppGrants(context.permissions), chats, teammates, apps,
        ComputerUseGrantTimings.createDefault(), new NodeTimer());
    const automations = new AutomationsService(database, engine, chats, messages, projects, teammates, new ComputerZone(context.log),
      new GitHubAutomationWatcher(() => context.findService(Resources.gitHubEventsService, GitHubAutomationWatcher.isRepositoryEvents)),
      events, new NodeTimer(), context.log);
    this.automations = automations;
    const works = new WorksService(database, windows, events, new NodeTimer(), context.log);
    this.works = works;
    this.subscriptions.push(events.subscribe(works));
    this.voice = this.voices(context);
    const dispatcher = new RequestDispatcher(kinds, providers, projects, chats, messages, approvals, engine, teammates, events, drafts, folder,
      tasks, planUsage, new ReadingPositionsService(database), windows, sharedServers, grants, acpAgents, organization, context.log, apiKeys,
      new InstructionsService(database, events), new PersonFlagsService(database, events), new BranchPushesService(database, events),
      scratch, scratchRules, new UnusedFilesService(database, new RuntimeScratchTrash(context.trash), checkpoints, performance.timeOrigin, context.log),
      notPutBack, new TeammateIssuesService(database, events), automations, works);
    const methods = new Map<string, IMethodHandler>();
    const clients = new WindowClients(new DispatchedMethod(MethodName.WindowFocused, dispatcher, held), windows);
    for (const method of Object.values(MethodName).filter(t => !RuntimePart.UNDISPATCHED.has(t))) {
      const name = Resources.formatQualifiedName(context.moduleId, method);
      const handler = this.handlerOf(context, engine, providers, database, method,
        method === MethodName.WindowFocused ? clients : new DispatchedMethod(method, dispatcher, held));
      methods.set(name, handler);
    }
    await this.registerToolsAsync(context, methods, windows);
    pages.register(context.moduleId, new FittedTools(context.tools));
    const times = new WrittenTimes(context.settings);
    RuntimePart.registerChanges(context, methods, new ChangeSubjects(projects, chats, teammates, providers, organization, engine, times), chats, engine,
      teammates, organization, automations);
    const work = new ReplyWork(context, engine);
    this.work = work;
    const awake = new ReplyAwake(context, context.settings, engine);
    this.awake = awake;
    const failures = new ReplyFailureNotices(context, windows, times);
    this.failures = failures;
    const automationNotices = new AutomationNotices(context, windows, (await automations.listAsync()).automations);
    this.automationNotices = automationNotices;
    const closer = new ChatTerminalsCloser(() => context.getService(Resources.terminalOwnersServiceName, RuntimeTerminalOwners), context.log);
    const lasting = new LastingWorkReport(context, engine);
    this.lasting = lasting;
    this.subscriptions.push(events.subscribe(work), events.subscribe(awake), events.subscribe(lasting), events.subscribe(failures), events.subscribe(automationNotices), events.subscribe(closer),
      events.subscribe(new ChatPagesRemover(pages, context.log)));
    const waiting = new WaitingAnswers(context, approvals, messages, chats, work);
    this.waiting = waiting;
    this.subscriptions.push(events.subscribe(waiting));
    await engine.reconcileAsync();
    await providers.releaseAllAsync();
    const connection = database.database.connection;
    this.mover = new SpaceMover(connection, [new ChangeRecordMove(connection), new PageVersionMove(connection, pages)],
      async () => await context.database.findCheckedBackupAsync?.() ?? null, new Date(performance.timeOrigin), this.quiet, new DiskRoom(context.moduleFolder),
      context.log, this.databaseTimer);
    this.sweeping = Promise.all([scratchRules.followAsync(sweepStop.signal), engine.sweepFoldersAsync(sweepStop.signal),
      new EarlierPushes(database, recorder, remotes, context.log, background).runAsync(sweepStop.signal),
      new OwedPushes(database, recorder, remotes, context.log).runAsync(sweepStop.signal), issues.runAsync(sweepStop.signal), commitTexts.runAsync()]).then(() => undefined);
    context.onClientClosed(t => clients.close(t));
    context.onWindowKeys(t => drafts.sweepWritesAsync(t));
    const outside = new OutsideSessions(context.settings, context.secrets, engine, events, new NodeTimer(),
      () => this.endpoints(context.log), context.log, context.appWindows, events);
    this.outside = outside;
    await outside.startAsync();
    const askAccounts = new AskAccounts(engine, askCatalogs);
    for (const method of [MethodName.TeammateAsk, MethodName.ModelAsk])
      context.registerMethod(Resources.formatQualifiedName(context.moduleId, method),
        new TeammateAskMethod(teammates, providers, registry, planUsage, join(database.dataDirectory, Resources.askFolder), askAccounts, method));
    for (const method of [MethodName.AskProviderList, MethodName.AskTeammateList])
      context.registerMethod(Resources.formatQualifiedName(context.moduleId, method), new AskListMethod(teammates, providers, registry, askCatalogs, askAccounts, method));
    context.registerMethod(Resources.formatQualifiedName(context.moduleId, MethodName.OutsideConnectionRead), new OutsideConnectionMethod(() => outside.readAsync()));
    context.registerMethod(Resources.formatQualifiedName(context.moduleId, MethodName.OutsideTokenReset), new OutsideConnectionMethod(() => outside.resetAsync()));
    context.registerMethod(Resources.formatQualifiedName(context.moduleId, MethodName.DailyBackupRead), new DailyBackupMethod(context.dailyBackup));
    context.registerMethod(Resources.formatQualifiedName(context.moduleId, MethodName.DailyBackupLetGo),
      new MainProcessMethod(new DailyBackupLetGoMethod(context.dailyBackup)));
    context.registerMethod(Resources.formatQualifiedName(context.moduleId, MethodName.RestorableBackupRead), new RestorableBackupMethod(context.database));
    for (const [name, handler] of methods)
      context.registerMethod(name, handler);
    const updates = new ProviderUpdates(database.providerUpdates, kinds, new ProviderUpdatesSetting(context.settings, updateChecks), new ProviderUpdateNotices(context),
      new NodeTimer(), context.log, () => context.beginWork(Resources.installWork));
    this.updates = updates;
    await updates.startAsync();
    context.dailyBackup.repairWith(new DailyBackupRepair(database, events));
    this.stoppedBackup = new StoppedBackupNotice(context, context.dailyBackup, new StoppedBackupStore(database), new WrittenTimes(context.settings));
    this.backupRelease = DailyBackupSetting.follow(context.settings, context.dailyBackup, events);
    void lasting.refresh();
    void waiting.refresh();
    held.start();
    automations.start();
    works.start();
  }

  private async registerToolsAsync(context: IRuntimePartContext, methods: ReadonlyMap<string, IMethodHandler>, windows: WindowsService): Promise<void> {
    const commands = new InProcessCliContext(context.moduleId, methods, context.secrets);
    await new CliPart({}, Readable.from([])).activateAsync(commands);
    const tools = new FittedTools(context.tools);
    for (const tool of TeamRunTools.all)
      tools.register(tool.descriptor, new CommandTool(context.moduleId, tool, RuntimePart.handlerAt(commands.commands, tool.command)));
    tools.register(TeamRunTools.openPanel, new PanelTool(context.moduleId, windows, true));
    tools.register(TeamRunTools.closePanel, new PanelTool(context.moduleId, windows, false));
  }

  private static registerChanges(context: IRuntimePartContext, methods: ReadonlyMap<string, IMethodHandler>, subjects: ChangeSubjects,
    chats: ChatsService, engine: ChatEngine, teammates: TeammatesService, organization: OrganizationService,
    automations: AutomationsService): void {
    const handlerOf = (method: MethodName): IMethodHandler => RuntimePart.handlerAt(methods, Resources.formatQualifiedName(context.moduleId, method));
    const tools = new FittedTools(context.tools);
    for (const change of TeamRunChanges.all) {
      const tool = new MethodTool(context.moduleId, change, handlerOf(change.method), subjects, chats,
        change.method === MethodName.OrganizationCreate ? handlerOf(MethodName.TeammatePlace) : null,
        change.guard === ChangeGuard.ChatFolder ? handlerOf(MethodName.OrganizationReportChatOpen) : null,
        change.method === MethodName.ChatCancel ? engine : null);
      tools.register(change.descriptor, change.method === MethodName.TeammateIssueGive
        ? new IssueGiveTool(tool, () => context.findService(Resources.gitHubReferencesService, IssueGiveTool.isGitHubReferences)) : tool);
    }
    const send = new SendTool(context.moduleId, engine, engine, teammates);
    tools.register(TeamRunChanges.send, send);
    tools.register(TeamRunChanges.messageReport, new ReportTool(context.moduleId, handlerOf(MethodName.OrganizationReportChatOpen), send));
    tools.register(TeamRunChanges.resetSession, new SessionResetTool(context.moduleId, handlerOf(MethodName.ChatSessionReset), engine, chats,
      teammates));
    tools.register(TeamRunChanges.moveCommand, new CommandMoveTool(context.moduleId, handlerOf(MethodName.ReportCommandMove), engine));
    tools.register(TeamRunTools.answerPerson, new AnswerPersonTool(context.moduleId, handlerOf(MethodName.PersonAnswer), engine));
    tools.register(TeamRunTools.takeWaitingMessages, new TakeWaitingMessagesTool(context.moduleId, handlerOf(MethodName.WaitingMessagesTake), engine));
    tools.register(TeamRunChanges.flag, new PersonFlagTool(context.moduleId, TeamRunChanges.flag, handlerOf(MethodName.PersonFlagAdd), engine,
      Resources.lineArgument, ProtocolResources.lineField, new Map([[Resources.suggestedAnswerArgument, ProtocolResources.suggestedAnswerField]])));
    tools.register(TeamRunChanges.removeFlag, new PersonFlagTool(context.moduleId, TeamRunChanges.removeFlag, handlerOf(MethodName.PersonFlagRemove),
      engine, Resources.flagIdArgument, ProtocolResources.flagIdField));
    tools.register(TeamRunChanges.setChatSettings, new ChatSettingsTool(context.moduleId, handlerOf(MethodName.ChatSetMemberSettings), engine,
      chats, teammates));
    tools.register(TeamRunChanges.proposeAutomation, new AutomationProposeTool(context.moduleId, automations, engine, engine, chats, teammates));
    tools.register(TeamRunTools.ownSettings, new OwnSettingsTool(context.moduleId, handlerOf(MethodName.RunningSettingsRead), engine));
    tools.register(TeamRunTools.listReminders, new OwnRemindersTool(context.moduleId, TeamRunTools.listReminders, handlerOf(MethodName.OwnReminderList), engine,
      false));
    tools.register(TeamRunChanges.cancelReminder, new OwnRemindersTool(context.moduleId, TeamRunChanges.cancelReminder, handlerOf(MethodName.OwnReminderCancel),
      engine, true));
    tools.register(TeamRunTools.organizationPlace, new OrganizationPlaceTool(context.moduleId, handlerOf(MethodName.OrganizationPlaceRead)));
    tools.register(TeamRunTools.readOrganization, new OrganizationReadTool(organization, teammates));
    for (const tool of SubAgentTools.methods)
      tools.register(tool.descriptor, new SubAgentTool(context.moduleId, tool.descriptor, handlerOf(tool.method), engine, tool.paramsOf));
    tools.register(CommandTools.run, new CommandStartTool(context.moduleId, engine, engine));
  }

  public static handlerAt<T>(handlers: ReadonlyMap<string, T>, name: string): T {
    const handler = handlers.get(name);
    if (Object.isUndefined(handler))
      throw new RuntimePartException(Resources.formatHandlerMissing(name));
    return handler;
  }

  private static startSaves(context: IRuntimePartContext): void {
    try {
      context.database.backgroundSaves?.start();
    }
    catch (error) {
      context.log.write(Resources.formatBackgroundSavesNotStarted(CoreResources.formatFailureKind(error)));
    }
  }

  private static registerAnswerer(context: IRuntimePartContext, engine: ChatEngine, calls: ServedCalls): Registration | null {
    try {
      return context.permissions.registerAnswerer(new PermissionAnswerer(engine, calls));
    }
    catch (error) {
      if (!(error instanceof PermissionAccessException))
        throw error;
      context.log.write(Resources.answererNotRegistered);
      return null;
    }
  }

  private static async listenAsync(endpoint: McpHttpEndpoint, context: IRuntimePartContext): Promise<string | null> {
    try {
      return await endpoint.listenAsync();
    }
    catch (error) {
      context.log.write(Resources.formatEndpointNotListening(CoreResources.formatFailureKind(error)));
      return null;
    }
  }

  private async readCommandAsync(context: IRuntimePartContext, written: TeammateCommand | null): Promise<TeammateCommand | null> {
    return Object.isNull(written) ? null
      : this.commands.commandOf(context.moduleFolder, ProductInfo.current.slug, context.moduleId, await context.readEnvironmentAsync());
  }

  private async writeCommandAsync(context: IRuntimePartContext): Promise<TeammateCommand | null> {
    try {
      return await this.commands.writeAsync(context.moduleFolder, ProductInfo.current.slug, context.moduleId);
    }
    catch (error) {
      context.log.write(Resources.formatCommandNotWritten(CoreResources.formatFailureKind(error)));
      return null;
    }
  }

  private static async sendOutsideAsync(engine: ChatEngine, request: RequestContext): Promise<JsonValue> {
    const outcome = await engine.sendOrQueueAsync(MessageSendParams.fromJson(request.payload), request.signal, true);
    return DispatchedMethod.replyOf(MethodName.MessageSend, request.payload, outcome.toJson());
  }

  private static async addWaitingOutsideAsync(engine: ChatEngine, request: RequestContext): Promise<JsonValue> {
    const added = await engine.addWaitingAsync(WaitingMessageAddParams.fromJson(request.payload), true, request.signal);
    return DispatchedMethod.replyOf(MethodName.WaitingMessageAdd, request.payload, added.toJson());
  }

  private static async editWaitingOutsideAsync(engine: ChatEngine, request: RequestContext): Promise<JsonValue> {
    const edited = await engine.editWaitingAsync(WaitingMessageEditParams.fromJson(request.payload), true);
    return DispatchedMethod.replyOf(MethodName.WaitingMessageEdit, request.payload, edited.toJson());
  }

  private static async sendWaitingNowOutsideAsync(engine: ChatEngine, request: RequestContext): Promise<JsonValue> {
    const sent = await engine.sendWaitingNowAsync(WaitingMessageIdParams.fromJson(request.payload), true);
    return DispatchedMethod.replyOf(MethodName.WaitingMessageSendNow, request.payload, sent.toJson());
  }

  private tidy(database: DatabaseContext): void {
    database.reclaimOwedSpace();
    this.mover?.start(database.whenReclaimedAsync());
  }

  private handlerOf(context: IRuntimePartContext, engine: ChatEngine, providers: ProvidersService, database: DatabaseContext,
    method: MethodName, dispatched: IMethodHandler): IMethodHandler {
    const handler = RuntimePart.MAIN_PROCESS_ONLY.has(method) ? new MainProcessMethod(dispatched)
      : method === MethodName.ProviderKindInstallationList ? new AfterFirstAnswerMethod(dispatched, () => this.tidy(database))
      : method === MethodName.ProviderCreate ? new ProviderCreateMethod(new MainProcessMethod(dispatched, Resources.serverAddressField))
      : method === MethodName.ProviderUpdate ? new ProviderUpdateMethod(new MainProcessMethod(new MainProcessMethod(dispatched, Resources.binaryPathField),
        Resources.serverAddressField), providers)
      : RuntimePart.MODE_SETTING.has(method) ? new MainProcessMethod(dispatched, Resources.modeField)
      : method === MethodName.MessageSend ? new OutsideSendMethod(dispatched, t => RuntimePart.sendOutsideAsync(engine, t))
      : method === MethodName.WaitingMessageAdd ? new OutsideSendMethod(dispatched, t => RuntimePart.addWaitingOutsideAsync(engine, t))
      : method === MethodName.WaitingMessageEdit ? new OutsideSendMethod(dispatched, t => RuntimePart.editWaitingOutsideAsync(engine, t))
      : method === MethodName.WaitingMessageSendNow ? new OutsideSendMethod(dispatched, t => RuntimePart.sendWaitingNowOutsideAsync(engine, t))
      : method === MethodName.AttachmentShare || method === MethodName.WrittenImageShare ? new FileShareMethod(dispatched, context)
        : method === MethodName.AttachmentPrepare ? new GrantedAttachmentMethod(dispatched, context, engine) : dispatched;
    if (RuntimePart.PERSON.has(method))
      return new PersonMethod(handler, this.quiet);
    const description = RuntimePart.WORK.get(method);
    if (Object.isUndefined(description))
      return handler;
    const working = new WorkingMethod(handler, context, description);
    if (RuntimePart.AWAITED.has(method))
      this.awaited.push(working);
    return working;
  }
}
