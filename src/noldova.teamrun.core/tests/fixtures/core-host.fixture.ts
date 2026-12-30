/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import {
  AccountLimits,
  TeammatesService,
  OrganizationService,
  ApprovalsService,
  AutomationsService,
  BackgroundTasksService,
  AttachmentStore,
  ChatEngine,
  ChatScratchService,
  ScratchRulesService,
  UnusedFilesService,
  ChatsService,
  DatabaseContext,
  DraftsService,
  EventHub,
  FolderCheckTimings,
  FolderMarks,
  FolderProbe,
  MessagesService,
  ModelListWaits,
  PlanUsageService,
  ProjectsService,
  ProvidersService,
  ProviderKindRegistry,
  ProviderKindsService,
  NotPutBackService,
  PersonFlagsService,
  BranchPushesService,
  TeammateIssuesService,
  ReadingPositionsService,
  RequestDispatcher,
  Resources,
  SharedMcpServersService,
  ComputerUseGrantsService,
  ComputerUseGrantTimings,
  WindowsService,
  type ITurnToolSessions,
  type TeammateCommand
} from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import {
  Approval,
  ApprovalDecideParams,
  ApprovalStatus,
  type Chat,
  ChatCreateParams,
  ChatMemberParams,
  ChatResponder,
  ChatResponderParams,
  type Event,
  EventName,
  Harness,
  type MessageSendParams,
  NodeTypeCreateParams,
  Organization,
  type Project,
  ProjectOpenParams,
  type Provider,
  ProviderCreateParams,
  type RequestedSettings,
  type Teammate,
  TeammateCreateParams,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { BoundingWork } from "./bounding-work.fixture.js";
import { ChangeSignal } from "./change-signal.fixture.js";
import { FakeAutomationWatcher } from "./fake-automation-watcher.fixture.js";
import { FakeComputerZone } from "./fake-computer-zone.fixture.js";
import { FakeCommandStarter } from "./fake-command-starter.fixture.js";
import { FakeCheckpoints } from "./fake-checkpoints.fixture.js";
import { FakeProviderAdapter } from "./fake-provider-adapter.fixture.js";
import { FakeAppDescriptions } from "./fake-app-descriptions.fixture.js";
import { FakeRememberedAppGrants } from "./fake-remembered-app-grants.fixture.js";
import { FakeScratchTrash } from "./fake-scratch-trash.fixture.js";
import { FakeSharedMcpSecrets } from "./fake-shared-mcp-secrets.fixture.js";
import { FakeSharedMcpAccounts } from "./fake-shared-mcp-accounts.fixture.js";
import { FakeSharedMcpSignIn } from "./fake-shared-mcp-sign-in.fixture.js";
import { FakeToolUpdateChecks } from "./fake-tool-update-checks.fixture.js";
import { HeldFolderStat } from "./held-folder-stat.fixture.js";
import { HeldPictureReads } from "./held-picture-reads.fixture.js";
import { RecordingEventListener } from "./recording-event-listener.fixture.js";
import { RecordingLog } from "./recording-log.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";
import { TestDatabase } from "./test-database.fixture.js";

export class CoreHost implements AsyncDisposable {

  public readonly directory: TemporaryDataDirectory;
  public readonly context: DatabaseContext;
  public readonly adapter: FakeProviderAdapter;
  public readonly registry: ProviderKindRegistry = new ProviderKindRegistry();
  public readonly events: EventHub = new EventHub();
  public readonly listener: RecordingEventListener = new RecordingEventListener();
  public readonly log: RecordingLog;
  public readonly checkpoints: FakeCheckpoints = new FakeCheckpoints();
  public readonly folderStat: HeldFolderStat = new HeldFolderStat();
  public readonly timer: ManualTimer = new ManualTimer();
  public readonly followedReturns: Promise<void>[] = [];
  public readonly pictureReads: HeldPictureReads = new HeldPictureReads();
  public readonly folders: FolderProbe = new FolderProbe(this.folderStat.statAsync, new FolderCheckTimings(1_000, 500), this.timer, undefined, undefined,
    (path, within) => this.pictureReads.readAsync(path, within));
  public readonly attachments: AttachmentStore;
  public readonly drafts: DraftsService;
  public readonly projects: ProjectsService;
  public readonly chats: ChatsService;
  public readonly messages: MessagesService;
  public readonly approvals: ApprovalsService;
  public readonly tasks: BackgroundTasksService;
  public readonly commands: FakeCommandStarter = new FakeCommandStarter();
  public readonly providers: ProvidersService;
  public readonly teammates: TeammatesService;
  public readonly organization: OrganizationService;
  public readonly kinds: ProviderKindsService;
  public readonly planUsage: PlanUsageService;
  public readonly engine: ChatEngine;
  public readonly dispatcher: RequestDispatcher;
  public readonly zone: FakeComputerZone = new FakeComputerZone();
  public readonly automationWatcher: FakeAutomationWatcher = new FakeAutomationWatcher();
  public readonly automations: AutomationsService;
  public readonly readingPositions: ReadingPositionsService;
  public readonly personFlags: PersonFlagsService;
  public readonly notPutBack: NotPutBackService;
  public readonly environment: Record<string, string> = {};
  public readonly secrets: FakeSharedMcpSecrets = new FakeSharedMcpSecrets();
  public readonly signIns: FakeSharedMcpSignIn = new FakeSharedMcpSignIn();
  public readonly accounts: FakeSharedMcpAccounts = new FakeSharedMcpAccounts();
  public readonly sharedServers: SharedMcpServersService;
  public readonly windows: WindowsService;
  public readonly rememberedGrants: FakeRememberedAppGrants = new FakeRememberedAppGrants();
  public readonly appDescriptions: FakeAppDescriptions = new FakeAppDescriptions();
  public readonly computerUseGrants: ComputerUseGrantsService;
  public readonly trash: FakeScratchTrash;
  public readonly scratch: ChatScratchService;
  public readonly scratchRules: ScratchRulesService;
  public readonly unusedFiles: UnusedFilesService;
  public allowsSends: boolean = true;
  public allowsCommands: boolean = true;
  public readonly commandCards: Approval[] = [];
  private readonly sends: Set<Promise<void>> = new Set();
  private readonly sendErrors: unknown[] = [];
  private readonly helpers: Map<string, string> = new Map();

  private constructor(directory: TemporaryDataDirectory, context: DatabaseContext, log: RecordingLog, supportsFork: boolean, supportsSignIn: boolean, signInTimeout: number | undefined,
    readHopLimit: (() => number) | undefined, readCommand: (() => Promise<TeammateCommand | null>) | undefined, tools: ITurnToolSessions | null, runsCommands: boolean,
    readTitleModel: (() => string) | undefined, readIdleCompaction: (() => boolean) | undefined, readTurnLimit: (() => number) | undefined,
    readMemoryFollowsTeammate: (() => boolean) | undefined) {
    this.directory = directory;
    this.context = context;
    this.log = log;
    this.adapter = new FakeProviderAdapter("fake", supportsFork, supportsSignIn);
    const leave = this.context.projectActivity.leave.bind(this.context.projectActivity);
    this.context.projectActivity.leave = id => {
      leave(id);
      ChangeSignal.notify();
    };
    const connection = this.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = work => runInTransactionAsync(work).finally(() => ChangeSignal.notify());
    this.registry.register(this.adapter);
    this.events.subscribe(this.listener);
    this.events.subscribe({ onEvent: event => this.allowSend(event) });
    this.attachments = new AttachmentStore(this.directory.path);
    this.drafts = new DraftsService(this.context, this.attachments, this.log);
    this.chats = new ChatsService(this.context, this.drafts, this.log);
    this.projects = new ProjectsService(this.context, this.chats, this.drafts, this.events, this.folders, this.log);
    this.messages = new MessagesService(this.context);
    this.approvals = new ApprovalsService(this.context);
    this.tasks = new BackgroundTasksService(this.events, 0, 50, null, this.context);
    this.providers = new ProvidersService(this.context, this.registry, this.chats, this.events, signInTimeout, this.log);
    this.organization = new OrganizationService(this.context);
    this.teammates = new TeammatesService(this.context, this.providers, this.chats, this.organization);
    this.planUsage = new PlanUsageService(this.events, this.timer, this.log);
    this.sharedServers = new SharedMcpServersService(this.context, this.providers, this.teammates, this.registry, () => Promise.resolve(this.environment),
      this.secrets, this.signIns, this.accounts, this.events, this.log);
    this.readingPositions = new ReadingPositionsService(this.context);
    this.personFlags = new PersonFlagsService(this.context, this.events);
    this.notPutBack = new NotPutBackService(this.context, this.chats, this.projects, this.events, new FolderMarks(undefined, new ManualTimer()));
    this.windows = new WindowsService(this.events, this.chats, 50);
    this.computerUseGrants = new ComputerUseGrantsService(this.rememberedGrants, this.chats, this.teammates, this.appDescriptions,
      new ComputerUseGrantTimings(1_000, 60_000), this.timer);
    this.kinds = new ProviderKindsService(this.registry, this.providers, this.events, new FakeToolUpdateChecks(true), this.planUsage, this.teammates, this.log, null,
      new ModelListWaits(this.events, this.timer));
    this.engine = new ChatEngine(this.context, this.projects, this.chats, this.messages, this.approvals,
      this.providers, this.teammates, this.registry, this.events, this.attachments, readHopLimit, this.log, readCommand, this.tasks, this.planUsage, tools,
      this.checkpoints, this.sharedServers, null, runsCommands ? this.commands : null, readTitleModel, readIdleCompaction, this.timer, readTurnLimit,
      readMemoryFollowsTeammate, returned => {
        this.followedReturns.push(returned);
        return returned;
      }, this.kinds);
    this.trash = new FakeScratchTrash(this.directory.path);
    this.scratch = new ChatScratchService(this.context, this.chats, this.messages, this.engine, this.trash, this.log, this.timer);
    this.scratchRules = new ScratchRulesService(this.context, this.scratch, this.log, this.timer);
    this.unusedFiles = new UnusedFilesService(this.context, this.trash, this.checkpoints, Number.POSITIVE_INFINITY, this.log);
    this.automations = new AutomationsService(this.context, this.engine, this.chats, this.messages, this.projects, this.teammates, this.zone,
      this.automationWatcher, this.events, this.timer, this.log);
    this.dispatcher = new RequestDispatcher(this.kinds, this.providers, this.projects, this.chats,
      this.messages, this.approvals, this.engine, this.teammates, this.events, this.drafts, null, this.tasks, this.planUsage,
      this.readingPositions, this.windows, this.sharedServers, this.computerUseGrants, null, this.organization, null, null, null, this.personFlags,
      new BranchPushesService(this.context, this.events), this.scratch, this.scratchRules, this.unusedFiles, this.notPutBack,
      new TeammateIssuesService(this.context, this.events), this.automations);
  }

  public static async createAsync(supportsFork: boolean = false, supportsSignIn: boolean = false, signInTimeout?: number, readHopLimit?: () => number,
    readCommand?: () => Promise<TeammateCommand | null>, tools: ITurnToolSessions | null = null, runsCommands: boolean = true, readTitleModel?: () => string,
    readIdleCompaction?: () => boolean, readTurnLimit?: () => number, readMemoryFollowsTeammate?: () => boolean, location?: string,
    directory: TemporaryDataDirectory = new TemporaryDataDirectory()): Promise<CoreHost> {
    try {
      const log = new RecordingLog();
      const context = await TestDatabase.openAsync(directory.path, log, location);
      const now = new Date().toISOString();
      const mine = new Organization(Resources.defaultOrganizationId, Resources.defaultOrganizationName, null, 0, now, now, [], [], []);
      await context.database.connection.executeAsync(new SqlQuery(Resources.insertOrganization, [mine.id, JSON.stringify(mine.toJson()), now, now]));
      const host = new CoreHost(directory, context, log, supportsFork, supportsSignIn, signInTimeout, readHopLimit, readCommand, tools, runsCommands,
        readTitleModel, readIdleCompaction, readTurnLimit, readMemoryFollowsTeammate);
      await host.planUsage.restoreAsync(new AccountLimits(context), []);
      return host;
    }
    catch (error) {
      directory[Symbol.dispose]();
      throw error;
    }
  }

  public static createInDataRootAsync(runsCommands: boolean = true): Promise<CoreHost> {
    return CoreHost.createAsync(undefined, undefined, undefined, undefined, undefined, undefined, runsCommands, undefined, undefined, undefined, undefined,
      undefined, new TemporaryDataDirectory("teamrun", "modules", "teamrun"));
  }

  public static createInMemoryAsync(): Promise<CoreHost> {
    return CoreHost.createAsync(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      TestDatabase.IN_MEMORY);
  }

  public async openProjectAsync(name: string = "alpha"): Promise<Project> {
    const rootPath = join(this.directory.path, name);
    mkdirSync(rootPath, { recursive: true });
    return this.projects.openAsync(new ProjectOpenParams(rootPath));
  }

  public async createChatAsync(project?: Project, title: string | null = null): Promise<Chat> {
    const owner = project ?? await this.openProjectAsync();
    return this.chats.createAsync(new ChatCreateParams(owner.id, title));
  }

  public async createProviderAsync(kind: string = "fake", label: string = "Work"): Promise<Provider> {
    return this.providers.createAsync(new ProviderCreateParams(kind, label, join(this.directory.path, "profiles", label)));
  }

  public async askAsync(params: MessageSendParams, requested: RequestedSettings | null, providerId: string | null): Promise<MessageSendParams> {
    const names = params.mentionedTeammateIds.length > 0 || !Object.isNull(params.responderTeammateId);
    const chat = await this.chats.findAsync(params.chatId);
    if (!names && !Object.isNull(requested) && !Object.isNull(chat) && Object.isNull(chat.organizationChat))
      await this.answeredByAsync(params.chatId, requested, providerId);
    return params;
  }

  public async answeredByAsync(chatId: string, requested: RequestedSettings, providerId: string | null): Promise<Teammate> {
    const helper = await this.helperAsync(chatId, requested, providerId ?? await this.usualProviderIdAsync(requested.kind));
    const member = new ChatMemberParams(chatId, helper.id);
    if (Object.isNull(await this.chats.findMemberAsync(member)))
      await this.chats.addMemberAsync(member);
    if ((await this.chats.findAsync(chatId))?.responder?.teammateId !== helper.id)
      await this.chats.setResponderAsync(new ChatResponderParams(chatId, new ChatResponder(helper.id), true));
    return helper;
  }

  public async answererAsync(chatId: string): Promise<string> {
    const teammateId = (await this.chats.findAsync(chatId))?.responder?.teammateId ?? null;
    if (Object.isNull(teammateId))
      throw new Error("Nobody answers in the chat.");
    return teammateId;
  }

  private async usualProviderIdAsync(kind: string): Promise<string> {
    return ((await this.providers.listAsync()).find(t => t.kind === kind) ?? await this.providerOfAsync(kind)).id;
  }

  private async helperAsync(chatId: string, requested: RequestedSettings, providerId: string): Promise<Teammate> {
    const { model, effort, speed, mode, contextWindow } = requested;
    const key = `${chatId} ${providerId}`;
    const id = this.helpers.get(key);
    const known = Object.isUndefined(id) ? null : await this.teammates.findAsync(id);
    if (Object.isNull(known)) {
      const name = this.helpers.size === 0 ? "Helper" : `Helper ${this.helpers.size + 1}`;
      const helper = await this.teammates.createAsync(new TeammateCreateParams(name, null, providerId, Harness.Provider, model, effort, speed, mode, contextWindow));
      this.helpers.set(key, helper.id);
      return helper;
    }
    if ([known.model === model, known.effort === effort, known.speed === speed, known.mode === mode, known.contextWindow === contextWindow].every(t => t))
      return known;
    this.engine.modeChanged(known.id, null);
    const changed = await this.teammates.updateAsync(new TeammateUpdateParams(known.id, undefined, undefined, undefined, undefined, model, effort, speed, mode,
      providerId, contextWindow));
    this.engine.modeChanged(known.id, null);
    await this.engine.regateAsync(known.id, null);
    return changed;
  }

  public async typeAsync(organizationId: string = Resources.defaultOrganizationId): Promise<string> {
    const found = (await this.organization.findAsync(organizationId))?.nodeTypes.at(0);
    return found?.id ?? (await this.organization.createNodeTypeAsync(new NodeTypeCreateParams(organizationId, "Department"))).id;
  }

  public async providerOfAsync(kind: string = "fake"): Promise<Provider> {
    return (await this.providers.listAsync()).find(t => t.kind === kind && t.label === kind) ?? this.createProviderAsync(kind, kind);
  }

  public async until(what: string, condition: () => boolean | Promise<boolean>, work: BoundingWork | null = null): Promise<void> {
    const ended = work?.endedAsync() ?? null;
    for (;;) {
      const changed = ChangeSignal.next();
      if (await condition())
        return;
      const name = await Promise.race(Object.isNull(ended) ? [changed] : [changed, ended]);
      if (!Object.isUndefined(name) && !await condition())
        throw new Error(`${what} never happened; ${name} ended without it.`);
    }
  }

  public runs(): BoundingWork {
    return new BoundingWork("the engine's runs", this.runsEndAsync());
  }

  public async runsEndAsync(): Promise<void> {
    while (this.engine.activeRunCount > 0) {
      await this.engine.waitForIdle();
      if (this.engine.activeRunCount > 0)
        await ChangeSignal.next();
    }
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.planUsage[Symbol.dispose]();
    try {
      await Promise.all(this.sends);
      await this.context[Symbol.asyncDispose]();
    }
    finally {
      this.directory[Symbol.dispose]();
    }
    if (this.sendErrors.length > 0)
      throw this.sendErrors[0];
  }

  private allowSend(event: Event): void {
    if (event.name !== EventName.ApprovalCreated)
      return;
    const approval = Approval.fromJson(event.payload);
    if (approval.nativeKind === Resources.commandStartAction)
      this.commandCards.push(approval);
    const allows = approval.nativeKind === Resources.sendMessageAction ? this.allowsSends
      : approval.nativeKind === Resources.commandStartAction && this.allowsCommands;
    if (!allows)
      return;
    const send = this.allowSendAsync(approval.id).catch((error: unknown) => {
      this.sendErrors.push(error);
    }).finally(() => this.sends.delete(send));
    this.sends.add(send);
  }

  private async allowSendAsync(id: string): Promise<void> {
    if ((await this.approvals.findAsync(id))?.status === ApprovalStatus.Pending)
      await this.engine.decideAsync(new ApprovalDecideParams(id, Resources.allowOnceOptionId));
  }
}
