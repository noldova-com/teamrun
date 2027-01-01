/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { type ChatMember,
  AbilityAnswer,
  ProviderAbility,
  ChatMemberParams,
  Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalRefusal,
  ApprovalScope,
  ApprovalStatus,
  CommandMoveResult,
  DetailEventPayload,
  DetailKind,
  ErrorCode,
  Event,
  EventName,
  Message,
  MessageDetail,
  MessageIdParams,
  MessageStatus,
  type ObservedSettings,
  PermissionPayload,
  type PlanUsage,
  type PlanWindow,
  type Provenance,
  type ProviderMode,
  ReplyAction,
  ReplyPlan,
  ReplyRetryingPayload,
  type SteerHold,
  RequestedSettings,
  HiddenRequest,
  type QuestionAnswer,
  type ReplyUsage,
  Resources as ProtocolResources,
  ShownSize,
  SubAgent,
  SubAgentStatus,
  WrittenImageReader
} from "@noldova/teamrun.protocol";

import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import { SteerOutcome } from "../../enums/steer-outcome.js";
import { TurnOutcome } from "../../enums/turn-outcome.js";
import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILaunchGate } from "../../interfaces/i-launch-gate.js";
import type { IRunKeeper } from "../../interfaces/i-run-keeper.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IPermissionDecider } from "../../interfaces/i-permission-decider.js";
import type { ISecretWait } from "../../interfaces/i-secret-wait.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { ITrackedSubAgent } from "../../interfaces/i-tracked-sub-agent.js";
import type { ITurnListener } from "../../interfaces/i-turn-listener.js";
import type { ActiveRun } from "../../models/active-run.js";
import type { ApprovalAsk } from "../../models/approval-ask.js";
import { Guid } from "../../models/guid.js";
import { MessageFacts } from "../../models/message-facts.js";
import { ModeCeiling } from "../../models/mode-ceiling.js";
import { ModeGateItem } from "../../models/mode-gate-item.js";
import { ModeGateVerdict } from "../../models/mode-gate-verdict.js";
import { ModeInForce } from "../../models/mode-in-force.js";
import type { MovableCommand } from "../../models/movable-command.js";
import type { MoveNote } from "../../models/move-note.js";
import type { MovedMessages } from "../../models/moved-messages.js";
import type { PermissionAsk } from "../../models/permission-ask.js";
import type { QuestionAsk } from "../../models/question-ask.js";
import type { ReminderReport } from "../../models/reminder-report.js";
import type { EvidenceDetail } from "../../models/evidence-detail.js";
import { FullAccounts } from "../../models/full-accounts.js";
import { LimitedAccount } from "../../models/limited-account.js";
import { OwedComparison } from "../../models/owed-comparison.js";
import { ReportedSharedMcpFailures } from "../../models/reported-shared-mcp-failures.js";
import type { SharedMcpFailure } from "../../models/shared-mcp-failure.js";
import type { TaskEnd } from "../../models/task-end.js";
import { TaskStart } from "../../models/task-start.js";
import type { ToolCallPermission } from "../../models/tool-call-permission.js";
import { ToolCallRecord } from "../../models/tool-call-record.js";
import { TurnDetail } from "../../models/turn-detail.js";
import type { TurnRequest } from "../../models/turn-request.js";
import { SecretMask } from "../../models/secret-mask.js";
import { TurnResult } from "../../models/turn-result.js";
import type { TurnRetry } from "../../models/turn-retry.js";
import type { UsageLimit } from "../../models/usage-limit.js";
import type { TurnStart } from "../../models/turn-start.js";
import type { TurnSteer } from "../../models/turn-steer.js";
import type { TurnWake } from "../../models/turn-wake.js";
import type { WakeTurn } from "../../models/wake-turn.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { WorkingTreeChange } from "../../models/working-tree-change.js";
import type { ReplyChange } from "../../models/reply-change.js";
import type { ReplyEvidence } from "../../models/reply-evidence.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { TimedText } from "../../models/timed-text.js";
import { Resources } from "../../resources.js";
import { DatabaseDamage } from "../messages/database-damage.js";
import { KnownDrives } from "../projects/known-drives.js";
import { ProviderUseGate } from "../provider-kinds/provider-use-gate.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IOwedComparisons } from "../../interfaces/i-owed-comparisons.js";
import type { IPreparedUpdates } from "../../interfaces/i-prepared-updates.js";
import { ChatScratchFolders } from "../chats/chat-scratch-folders.js";
import { NodeTimer } from "../node-timer.js";
import { SecretWaitNotice } from "../secret-wait-notice.js";
import { SecretWait } from "../secret-wait.js";
import { SharedSteps } from "../shared-steps.js";
import type { HandoverNote } from "../sustain/handover-note.js";
import type { ChatTitles } from "./chat-titles.js";
import { AbortableWait } from "./abortable-wait.js";
import { ImageSizeReader } from "./image-size.reader.js";
import { CommandWrites } from "./command-writes.js";
import { EvidenceDetails } from "./evidence-details.js";
import { FailedSession } from "./failed-session.js";
import { ParticipantContext } from "./participant-context.js";
import type { OwedWakes } from "./owed-wakes.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";
import type { ModeGate } from "./mode-gate.js";
import { RunningTools } from "./running-tools.js";
import { ReplyOrigins } from "./reply-origins.js";
import { ShownReply } from "./shown-reply.js";
import { ToolPaths } from "./tool-paths.js";
import { ToolWindows } from "./tool-windows.js";

export class ReplyRun implements ITurnListener, IPermissionDecider {
  private readonly detailsByItem: Map<string, MessageDetail> = new Map();
  private readonly reportedByItem: Map<string, TurnDetail> = new Map();
  private readonly recordsByItem: Map<string, ToolCallRecord> = new Map();
  private readonly unpairedRecords: ToolCallRecord[] = [];
  private readonly deniedCalls: Set<string> = new Set();
  private readonly answerCalls: Set<string> = new Set();
  private readonly secretsByItem: Map<string, SecretMask> = new Map();
  private readonly askedIds: Set<string> = new Set();
  private readonly helperReports: Map<string, TurnDetail> = new Map();
  private readonly savedHelpers: Map<string, SubAgentStatus | null> = new Map();
  private readonly queuedEnds: Set<string> = new Set();
  private readonly runningTasks: Map<string, TaskStart> = new Map();
  private readonly stoppedTasks: Set<string> = new Set();
  private readonly taskStops: WeakMap<TaskStart, Promise<void>> = new WeakMap();
  private stopsHelpers: boolean = false;
  private readonly taskStarts: Map<string, Promise<void>> = new Map();
  private readonly movableCommands: Map<string, MovableCommand> = new Map();
  private readonly movingCommands: Set<string> = new Set();
  private readonly settledCommands: Set<string> = new Set();
  private resumeIn: ((session: string, settings: RequestedSettings) => Promise<TurnRequest>) | null = null;
  private launchGate: ILaunchGate | null = null;
  private refused = false;
  private startGate: ILaunchGate | null = null;
  private readonly movedCommands: Set<string> = new Set();
  private message: Message;
  private provenance: Provenance;
  private readonly run: ActiveRun;
  private readonly messages: IMessagesService;
  private readonly shown: ShownReply;
  private readonly approvals: IApprovalsService;
  private readonly events: IEventSink;
  private readonly imagesDirectory: string;
  private readonly scratchDirectory: string;
  private finished: boolean = false;
  private beganAnew: boolean = false;
  private thinkingReported: boolean = false;
  private readonly chats: IChatsService | null;
  private readonly log: ILog | null;
  private readonly tasks: IBackgroundTasksService | null;
  private readonly planUsage: IPlanUsageService | null;
  private planAccount: number;
  private readonly wakes: ((source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>, planAccount: number) => Promise<WakeTurn | null>) | null;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly folder: WorkFolder | null;
  private readonly sharedFailures: ReportedSharedMcpFailures;
  private readonly titles: ChatTitles | null;
  private writes: CommandWrites | null = null;
  private extraFolders: readonly string[] = [];
  private turnStarted: number = 0;
  private readonly windows: ToolWindows = new ToolWindows();
  private readonly runningTools: RunningTools = new RunningTools();
  private toolStarted: (() => void) | null = null;
  private workedAt: string | null = null;
  private waits: () => boolean = () => false;
  private steerTo: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null = null;
  private heldFor: SteerHold | null = null;
  private failedTurn: TurnResult | null = null;
  private movedAt: string | null = null;
  private failedAgain: boolean = false;
  private afterTurn: AbortSignal = new AbortController().signal;
  private uncaptured: string | null = null;
  private checkpoint: string | null = null;
  private isCompared: boolean = false;
  private modeSwitch: ((mode: string) => Promise<boolean>) | null = null;
  private readonly inForce: ModeInForce = new ModeInForce();
  private readonly modeAskIds: Set<string> = new Set();
  private readonly modeApprovals: Map<string, Approval> = new Map();
  private readonly allowedByMode: Map<string, Approval> = new Map();
  private readonly steerable: ((isHoldChanged: boolean) => Promise<void>) | null;
  private readonly account: string | null;
  private readonly pool: string | null;
  private readonly keepReminders: ((source: Message, report: ReminderReport) => Promise<void>) | null;
  private readonly refuseReminder: ((source: Message, prompts: readonly string[]) => Promise<boolean>) | null;
  private readonly chain: string | null;
  private readonly owedWakes: OwedWakes | null;
  private readonly releaseSession: ((reply: Message, session: string) => Promise<void>) | null;
  private unconfirmedNote: string = String.empty;
  private workingMode: string | null = null;
  private programClosure: string | null = null;
  private unconfirmed: string | null = null;
  private allOut: TimedText | null = null;
  private fullAccounts: FullAccounts | null = null;
  private moved: MoveNote | null = null;
  private movedAtSequence: number | null = null;
  private movedHandover: HandoverNote | null = null;
  private toolCalls: Promise<void> = Promise.resolve();
  private memberBefore: ChatMember | null | undefined = undefined;
  private followed: Promise<void> = Promise.resolve();
  private following: number = 0;
  private keeper: IRunKeeper | null = null;
  private gate: ModeGate | null = null;
  private uses: ProviderUseGate = new ProviderUseGate();
  private updates: IPreparedUpdates | null = null;
  private owed: IOwedComparisons | null = null;
  private lastUpdate: number = 0;
  private work: ReplyWork | null = null;
  private followsWake: boolean = false;
  private yielded: boolean = false;
  private gated: ModeGateItem | null = null;
  private leftPlan: boolean = false;
  private levelChanged: (() => void) | null = null;
  private leaveGrant: number;
  private returnedToPlan: boolean = false;
  private readonly helpersLeftPlan: Set<string> = new Set();
  private readonly planDecisions: Map<string | null, number> = new Map();
  private readonly notedServers: Set<string> = new Set();
  private readonly helperApprovals: Map<string, string> = new Map();
  private readonly askedOutsidePlan: Set<string> = new Set();
  private readonly readOnlyAsks: Set<string> = new Set();
  private readonly helpers: Map<string, ITrackedSubAgent> = new Map();
  private readsAsync: () => Promise<readonly string[] | null> = () => Promise.resolve(null);
  private dispatched: boolean = false;
  private provenanceStored: boolean;
  private noting: Promise<unknown> = Promise.resolve();
  private notes: number = 0;
  private hasUnansweredMessage: boolean = false;
  private readonly queuedSteers: Map<TurnSteer, Promise<void>> = new Map();
  private secretNotice: SecretWaitNotice;

  public readonly ceiling: ModeCeiling;

  public constructor(
    message: Message,
    provenance: Provenance,
    run: ActiveRun,
    messages: IMessagesService,
    approvals: IApprovalsService,
    events: IEventSink,
    dataDirectory: string,
    chats: IChatsService | null = null,
    log: ILog | null = null,
    tasks: IBackgroundTasksService | null = null,
    planUsage: IPlanUsageService | null = null,
    wakes: ((source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>, planAccount: number) => Promise<WakeTurn | null>) | null = null,
    checkpoints: ReplyCheckpoints | null = null,
    folder: WorkFolder | null = null,
    sharedFailures: ReportedSharedMcpFailures = new ReportedSharedMcpFailures(),
    titles: ChatTitles | null = null,
    steerable: ((isHoldChanged: boolean) => Promise<void>) | null = null,
    account: string | null = null,
    chain: string | null = null,
    owedWakes: OwedWakes | null = null,
    ceiling: ModeCeiling = ModeCeiling.readOnly(),
    releaseSession: ((reply: Message, session: string) => Promise<void>) | null = null,
    pool: string | null = null,
    keepReminders: ((source: Message, report: ReminderReport) => Promise<void>) | null = null,
    refuseReminder: ((source: Message, prompts: readonly string[]) => Promise<boolean>) | null = null) {
    this.pool = pool;
    this.keepReminders = keepReminders;
    this.refuseReminder = refuseReminder;
    this.message = message.withProvenance(provenance);
    this.shown = new ShownReply(this.message);
    this.provenanceStored = message.provenance === provenance;
    this.ceiling = ceiling;
    this.leaveGrant = ceiling.grantLeave();
    this.releaseSession = releaseSession;
    this.chain = chain;
    this.owedWakes = owedWakes;
    this.provenance = provenance;
    this.run = run;
    this.messages = messages;
    this.approvals = approvals;
    this.events = events;
    this.imagesDirectory = join(dataDirectory, Resources.imagesDirectoryName);
    this.scratchDirectory = new ChatScratchFolders(dataDirectory).pathOf(message.chatId);
    this.chats = chats;
    this.log = log;
    this.tasks = tasks;
    this.planUsage = planUsage;
    this.planAccount = this.planAccountOf(provenance.providerId);
    this.wakes = wakes;
    this.checkpoints = checkpoints;
    this.folder = folder;
    this.sharedFailures = sharedFailures;
    this.titles = titles;
    this.steerable = steerable;
    this.account = account;
    this.secretNotice = this.createSecretNotice(new NodeTimer());
  }

  public get notice(): SecretWaitNotice {
    return this.secretNotice;
  }

  public get secretWait(): ISecretWait {
    return this.secretWaitOn(this.run.signal);
  }

  public secretWaitOn(signal: AbortSignal): ISecretWait {
    return new SecretWait(signal, this.secretNotice);
  }

  public timeWith(timer: ITimer): void {
    this.secretNotice = this.createSecretNotice(timer);
  }

  private createSecretNotice(timer: ITimer): SecretWaitNotice {
    return new SecretWaitNotice(t => this.recordDetailAsync(new TurnDetail(DetailKind.Note, t, null, null)), this.log, timer);
  }

  public beginOn(planAccount: number): void {
    this.planAccount = planAccount;
  }

  public get leftItsAccount(): boolean {
    return this.planAccountOf(this.provenance.providerId) !== this.planAccount;
  }

  public get limit(): UsageLimit | null {
    return this.failedTurn?.limit ?? null;
  }

  public get isSignInRefused(): boolean {
    return this.failedTurn?.action === ReplyAction.SignIn;
  }

  public noteAllOut(entries: TimedText, full: FullAccounts | null): void {
    this.allOut = entries;
    this.fullAccounts = full;
  }

  public get requested(): RequestedSettings {
    return this.provenance.requested;
  }

  public get running(): Provenance {
    return this.provenance;
  }

  public get isRefused(): boolean {
    return this.refused;
  }

  public get workLevel(): number {
    const gated = this.gated;
    if (!Object.isNull(gated) && this.itemOf(gated.path, gated).planning)
      return Resources.handOffReadOnlyLevel;
    return this.ceiling.isPlanning ? Resources.handOffUnrestrictedLevel : this.ceiling.level;
  }

  public get steerHold(): SteerHold | null {
    return this.waits() ? null : this.heldFor;
  }

  public get isSteerable(): boolean {
    return !Object.isNull(this.steerTo) && !this.waits();
  }

  public get usesTool(): boolean {
    return this.isTurnOpen && this.runningTools.isAny;
  }

  public get hasWorked(): boolean {
    return !Object.isNull(this.workedAt);
  }

  public followWait(waits: () => boolean): void {
    this.waits = waits;
  }

  public async waitTurnAsync(): Promise<void> {
    if (this.isTurnOpen)
      await this.updateAsync(t => this.waits() ? t.withoutStart() : t);
  }

  public renumber(moved: MovedMessages): void {
    this.message = moved.placed(this.message);
    this.shown.renumber(moved);
  }

  public async startAgainAsync(now: string): Promise<string> {
    const startedAt = this.run.startAgain(this.message.startedAt ?? this.workedAt ?? now);
    if (this.isTurnOpen)
      await this.updateAsync(t => t.status === MessageStatus.Pending ? t.withStart(startedAt) : t);
    if (this.isSteerable || !Object.isNull(this.steerHold))
      this.tellSteering(!Object.isNull(this.steerHold));
    return startedAt;
  }

  public watchTools(started: () => void): void {
    this.toolStarted = started;
  }

  public async executeAsync(adapter: IProviderAdapter, request: TurnRequest, notes: readonly string[] = [], moved: MoveNote | null = null,
    handover: HandoverNote | null = null, early: number | null = null): Promise<void> {
    this.extraFolders = request.extraDirectories;
    this.takeAccount();
    try {
      await SharedSteps.startAsync(this.messages);
      await this.startAsync();
      this.writes = this.startWrites();
      await this.noteMovedAsync(moved, early);
      this.movedHandover = handover;
      await this.noteServersAsync(notes);
      await this.enterUseAsync(adapter);
      const checkpoint = await this.captureAsync();
      await this.noteUncapturedAsync();
      const gate = this.launchGate;
      let restricted = false;
      while (!restricted && !Object.isNull(gate) && !gate.isCurrent())
        restricted = await gate.restrictsAsync();
      if (restricted) {
        this.refused = true;
        await this.appendDetailAsync(DetailKind.Note, Resources.planFirstBeforeLaunch, null);
        await this.updateStatusAsync(MessageStatus.Completed, ReplyRun.now());
        return;
      }
      const requested = request.requested;
      const path = Object.isNull(moved) ? ModeGatePath.TurnStart : ModeGatePath.MovedTurn;
      const initial = new ModeGateItem(path, this.message, requested.kind, requested.mode, requested.planFirst);
      const refusal = await this.passAsync(initial);
      if (!Object.isNull(refusal)) {
        await this.refuseAsync(refusal);
        return;
      }
      this.run.signal.throwIfAborted();
      this.dispatched = true;
      this.unconfirmedNote = Resources.formatPlanFirstNotConfirmed(adapter.descriptor.displayName);
      const result = await this.runProviderAsync(adapter, initial, () => adapter.runTurn(request, this, this.run.signal));
      this.afterTurn = this.run.afterTurn();
      await this.toolCalls;
      const compared = await this.reportChangesAsync(checkpoint, this.afterTurn);
      await this.reportCommandWritesAsync();
      await this.reportDatedImagesAsync(compared);
      await this.reportCommandNotesAsync(compared);
      await this.completeAsync(result);
    }
    catch (error) {
      await this.toolCalls;
      try {
        const compared = await this.compareCutAsync();
        await this.reportCommandWritesAsync();
        await this.reportCommandNotesAsync(compared);
      }
      finally {
        if (this.run.isCancelled)
          await this.completeAsync(new TurnResult(TurnOutcome.Interrupted, null, this.provenance.observed, null));
        else if (!await this.yieldToUpdateAsync(Resources.formatFailureKind(error)))
          await this.failOnErrorAsync(error);
      }
    }
    finally {
      try {
        await this.closeUnconfirmedAsync(adapter);
      }
      finally {
        await this.endAsync();
      }
    }
  }

  private async runProviderAsync(adapter: IProviderAdapter, initial: ModeGateItem, first: () => Promise<TurnResult>): Promise<TurnResult> {
    const resume = this.resumeIn;
    this.programClosure = null;
    const result = await first();
    if (result.outcome !== TurnOutcome.Failed || Object.isNull(this.programClosure) || this.run.isCancelled || this.hasRefusedProgram()
      || !Object.isNull(result.action) || !Object.isNull(result.limit))
      return result;
    const session = result.nativeSessionId ?? this.provenance.nativeSessionId;
    if (Object.isNull(resume) || Object.isNull(session) || !result.isSent
      || adapter.descriptor.abilities?.cellOf(ProviderAbility.Resume).answer !== AbilityAnswer.Works)
      return new TurnResult(TurnOutcome.Failed, session, result.observed, this.programClosure, result.nativeTurnId, null, null, null, result.isSent);

    await this.toolCalls;
    for (const approval of await this.approvals.listPendingAsync(this.message.id)) {
      if (!this.helperApprovals.has(approval.id) && Object.isNull(ReplyRun.replyToOf(approval)))
        await this.withdrawAsync(approval, undefined);
    }
    await this.appendDetailAsync(DetailKind.Note, `${this.programClosure} ${Resources.resumingProgram}`, null);
    const helpers = [...this.helpers.keys()].map(t => t + Resources.subAgentItemSeparator);
    for (const items of [this.detailsByItem, this.reportedByItem, this.recordsByItem, this.secretsByItem, this.deniedCalls, this.answerCalls, this.askedIds]) {
      for (const id of items.keys()) {
        if (!this.helpers.has(id) && !helpers.some(t => id.startsWith(t)))
          items.delete(id);
      }
    }

    const requested = this.requested;
    const mode = this.workingMode ?? initial.mode;
    let next: TurnRequest;
    const gate = this.launchGate;
    let planning = this.itemOf(ModeGatePath.TurnStart, initial).planning;
    let refresh = !this.leftPlan;
    for (;;) {
      while (!Object.isNull(gate) && (refresh || !gate.isCurrent())) {
        refresh = false;
        if (await gate.restrictsAsync()) {
          this.onPlanReturned();
          planning = true;
        }
      }
      if (this.leftPlan && this.plansAgain(null)) {
        this.onPlanReturned();
        planning = true;
      }
      const settings = new RequestedSettings(requested.kind, requested.model, requested.effort, requested.speed, mode, planning, requested.contextWindow);
      next = await resume(session, settings);
      if (this.leftPlan && this.plansAgain(null))
        continue;
      const refusal = await this.passAsync(new ModeGateItem(ModeGatePath.TurnStart, this.message, requested.kind, mode, planning, this.leftPlan));
      if (!Object.isNull(refusal))
        return new TurnResult(TurnOutcome.Failed, session, result.observed, refusal);
      if ((Object.isNull(gate) || gate.isCurrent()) && !(this.leftPlan && this.plansAgain(null)))
        break;
    }
    this.run.signal.throwIfAborted();
    this.startGate = gate;
    this.programClosure = null;
    const continued = await adapter.runTurn(next, this, this.run.signal);
    const closed = continued.outcome === TurnOutcome.Failed && !this.run.isCancelled && !this.hasRefusedProgram()
      && Object.isNull(continued.action) && Object.isNull(continued.limit);
    return new TurnResult(continued.outcome, session, continued.observed, closed ? this.programClosure ?? continued.error : continued.error,
      continued.nativeTurnId, continued.action, continued.limit, continued.code, true, continued.isSessionUnopened);
  }

  public async followAsync(wake: WakeTurn, adapter: IProviderAdapter, extraFolders: readonly string[] = []): Promise<void> {
    this.extraFolders = extraFolders;
    this.keepUse(this.uses.use(adapter.descriptor.id));
    this.followsWake = true;
    try {
      await this.startAsync();
      this.writes = this.startWrites();
      const checkpoint = await this.captureAsync();
      await this.noteUncapturedAsync();
      const initial = new ModeGateItem(ModeGatePath.WakeFollow, this.message, this.provenance.requested.kind, wake.mode, wake.planFirst);
      const refusal = await this.passAsync(initial);
      if (!Object.isNull(refusal)) {
        wake.cancel();
        await this.refuseAsync(refusal);
        return;
      }
      this.dispatched = true;
      this.unconfirmedNote = Resources.formatPlanFirstNotConfirmed(adapter.descriptor.displayName);
      const result = await this.runProviderAsync(adapter, initial, () => wake.follow(this, this.run.signal));
      this.afterTurn = this.run.afterTurn();
      await this.toolCalls;
      const compared = await this.reportChangesAsync(checkpoint, this.afterTurn);
      if (!Object.isNull(checkpoint) && this.message.details.some(t => t.kind === DetailKind.Command || t.kind === DetailKind.FileChange))
        await this.appendDetailAsync(DetailKind.Note, Resources.wakeCheckpointNote, EvidenceDetails.partialNote());
      await this.reportCommandWritesAsync();
      await this.reportDatedImagesAsync(compared);
      await this.reportCommandNotesAsync(compared);
      await this.completeAsync(result);
    }
    catch (error) {
      await this.toolCalls;
      try {
        const compared = await this.compareCutAsync();
        await this.reportCommandWritesAsync();
        await this.reportCommandNotesAsync(compared);
      }
      finally {
        if (this.run.isCancelled)
          await this.completeAsync(new TurnResult(TurnOutcome.Interrupted, null, this.provenance.observed, null));
        else if (!await this.yieldToUpdateAsync(Resources.formatFailureKind(error)))
          await this.failOnErrorAsync(error);
      }
    }
    finally {
      try {
        await this.closeUnconfirmedAsync(adapter);
      }
      finally {
        await this.endAsync();
      }
    }
  }

  public get messageId(): string {
    return this.message.id;
  }

  public get latest(): Message {
    return this.message;
  }

  public get isDispatched(): boolean {
    return this.dispatched;
  }

  public get hasYielded(): boolean {
    return this.yielded;
  }

  public guardMode(gate: ModeGate): void {
    this.gate = gate;
  }

  public countUses(uses: ProviderUseGate): void {
    this.uses = uses;
  }

  private async enterUseAsync(adapter: IProviderAdapter): Promise<void> {
    const kind = adapter.descriptor.id;
    if (this.uses.isHeld(kind))
      await this.appendDetailAsync(DetailKind.Note, Resources.formatWaitsForUpdate(adapter.descriptor.displayName), null);
    this.keepUse(await this.uses.enterAsync(kind, this.run.signal));
  }

  private keepUse(use: Disposable): void {
    void this.run.released.then(() => use[Symbol.dispose]());
  }

  public followUpdates(updates: IPreparedUpdates, work: ReplyWork, owed: IOwedComparisons | null = null): void {
    this.updates = updates;
    this.owed = owed;
    this.work = work;
    this.lastUpdate = updates.lastUpdate;
  }

  public beginModeChoice(): () => void {
    return this.inForce.beginChoice();
  }

  public takeModeInTurnAsync(takeAsync: () => Promise<void>): Promise<void> {
    return this.inForce.takeInTurnAsync(takeAsync);
  }

  public modeSettledAsync(): Promise<void> {
    return this.inForce.settledAsync();
  }

  public get modeVersion(): number {
    return this.inForce.version;
  }

  public get isModeSettled(): boolean {
    return this.inForce.isSettled;
  }

  public get workMode(): ProviderMode | null {
    return this.ceiling.mode;
  }

  public restrictMode(mode: ProviderMode): void {
    if (this.ceiling.restrict(mode))
      this.levelChanged?.();
  }

  public lowerMode(): void {
    this.inForce.lower();
  }

  public onModeSwitchable(switchTo: ((mode: string) => Promise<boolean>) | null): void {
    this.modeSwitch = switchTo;
  }

  public async switchModeAsync(mode: ProviderMode): Promise<boolean> {
    this.inForce.lower();
    const switchTo = this.modeSwitch;
    const gated = this.gated;
    if (Object.isNull(switchTo) || Object.isNull(gated) || !this.isModeOpen || this.itemOf(gated.path, gated).planning)
      return false;
    try {
      if (!await switchTo(mode.id))
        return false;
    }
    catch (error) {
      this.log?.write(Resources.formatModeUnconfirmed(this.message.id, Resources.formatFailureKind(error)));
      if (this.isModeOpen)
        this.stopRefused(Resources.modeUnconfirmed);
      return false;
    }
    if (!this.isModeOpen)
      return false;
    this.gated = new ModeGateItem(gated.path, gated.reply, gated.kind, mode.id, gated.planning, gated.leftPlan, gated.planner, gated.ownerIds);
    this.workingMode = mode.id;
    this.ceiling.takeMode(mode.id);
    this.levelChanged?.();
    this.provenance = this.provenance.withMode(mode.id);
    this.inForce.raise(mode.unrestricted);
    await this.updateProvenanceAsync(false);
    return true;
  }

  private get isModeOpen(): boolean {
    return !this.finished && !this.run.isCancelled;
  }

  public noteModeAsk(ask: PermissionAsk): void {
    this.modeAskIds.add(ask.id);
  }

  public async allowModeAsksAsync(): Promise<void> {
    for (const id of [...this.modeApprovals.keys()])
      await this.allowByModeAsync(id);
  }

  private async allowByModeAsync(id: string): Promise<void> {
    const asked = this.modeApprovals.get(id);
    const option = asked?.options.find(ReplyRun.isAllowedOnce);
    if (Object.isUndefined(asked) || Object.isUndefined(option) || !await this.isAllowedByModeAsync() || !this.run.hasDecision(id))
      return;
    const allowed = asked.withDecision(option.id, ReplyRun.now());
    if (!await this.approvals.updatePendingAsync(allowed))
      return;
    if (this.run.hasDecision(id)) {
      this.allowedByMode.set(id, allowed);
      this.run.decide(new ApprovalDecideParams(id, option.id));
    }
    else {
      const cancelled = this.cancelledApproval(asked, ReplyRun.now());
      await this.approvals.updateAsync(cancelled);
      this.events.publish(new Event(EventName.ApprovalUpdated, cancelled.toJson()));
    }
  }

  private async isAllowedByModeAsync(): Promise<boolean> {
    for (;;) {
      await this.inForce.settledAsync();
      if (!this.inForce.allowsAsks || !this.isModeOpen || this.isPlanning)
        return false;
      const verdict = await this.grantVerdictAsync(ModeGatePath.Grant);
      if (!Object.isNull(verdict.refusal))
        return false;
      if (this.inForce.allowsAsks && this.isModeOpen && !this.isPlanning && this.modeGeneration === verdict.generation)
        return true;
    }
  }

  private get isPlanning(): boolean {
    return !Object.isNull(this.gated) && this.itemOf(this.gated.path, this.gated).planning;
  }

  private static isAllowedOnce(option: ApprovalOption): boolean {
    return option.outcome === ApprovalOutcome.Approved && option.scope === ApprovalScope.Once;
  }

  public async modeRefusalAsync(path: ModeGatePath): Promise<string | null> {
    await this.inForce.settledAsync();
    const gated = this.gated;
    if (Object.isNull(this.gate) || Object.isNull(gated))
      return null;
    return await this.gate.passAsync(this.itemOf(path, gated));
  }

  public async grantVerdictAsync(path: ModeGatePath, helper: string | null = null): Promise<ModeGateVerdict> {
    await this.inForce.settledAsync();
    const gated = this.gated;
    if (Object.isNull(this.gate) || Object.isNull(gated))
      return new ModeGateVerdict(null, false);
    return await ReplyRun.settledAsync(this.gate, this.itemOf(path, gated, helper));
  }

  public async decisionVerdictAsync(approval: Approval): Promise<ModeGateVerdict> {
    const gated = this.gated;
    const path = Object.isNull(this.gate) || Object.isNull(gated) ? ModeGatePath.ApprovalDecision : this.decisionPathOf(this.gate, gated, approval);
    for (;;) {
      const helper = this.helperApprovals.get(approval.id) ?? null;
      const verdict = await this.grantVerdictAsync(path, helper);
      if (!Object.isNull(verdict.refusal) && verdict.refusalReason === ApprovalRefusal.Restricted && this.askedOutsidePlan.has(approval.id)
        && !Object.isNull(gated) && this.itemOf(path, gated, helper).planning)
        return new ModeGateVerdict(verdict.refusal, verdict.stops, verdict.generation, ApprovalRefusal.ModeChanged);
      if (!Object.isNull(verdict.refusal) || this.readOnlyAsks.has(approval.id))
        return verdict;
      const reads = await this.readsAsync();
      if (this.modeGeneration === verdict.generation)
        return Object.isNull(reads) || !ReplyRun.isRefusedReading(approval, reads) ? verdict
          : new ModeGateVerdict(Resources.formatApprovalWithdrawn(approval.id), false, verdict.generation, ApprovalRefusal.ModeChanged);
    }
  }

  public followReads(readsAsync: () => Promise<readonly string[] | null>): void {
    this.readsAsync = readsAsync;
  }

  public async withdrawRefusedAsync(): Promise<void> {
    for (const approval of await this.approvals.listPendingAsync(this.message.id)) {
      if (!Object.isNull(ReplyRun.replyToOf(approval)) || !ReplyRun.offersGrant(approval) || !this.run.hasDecision(approval.id))
        continue;
      const verdict = await this.decisionVerdictAsync(approval);
      if (Object.isNull(verdict.refusal) || !this.run.hasDecision(approval.id))
        continue;
      const denial = approval.options.find(t => t.outcome === ApprovalOutcome.Denied);
      if (Object.isUndefined(denial))
        this.run.withdraw(approval.id);
      else
        this.run.decide(new ApprovalDecideParams(approval.id, denial.id));
      const effective = approval.withRefusal(denial?.id ?? null, ReplyRun.now(), verdict.refusalReason);
      await this.approvals.updateAsync(effective);
      this.events.publish(new Event(EventName.ApprovalUpdated, effective.toJson()));
      if (verdict.stops)
        this.stopRefused(verdict.refusal);
    }
  }

  public notePlanDecision(approval: Approval, planVersion: number): void {
    const gated = this.gated;
    if (!Object.isNull(this.gate) && !Object.isNull(gated) && this.decisionPathOf(this.gate, gated, approval) === ModeGatePath.PlanExit)
      this.planDecisions.set(this.helperApprovals.get(approval.id) ?? null, planVersion);
  }

  public async onPlanLeavingAsync(helper: string | null = null): Promise<boolean> {
    const grant = this.ceiling.grantLeave();
    const verdict = await this.grantVerdictAsync(ModeGatePath.PlanExit, helper);
    if (Object.isNull(verdict.refusal)) {
      if (this.plansAgain(helper)) {
        await this.recordDetailAsync(new TurnDetail(DetailKind.Note, Resources.planApprovalWithdrawn, null, null, helper));
        return false;
      }
      if (Object.isNull(helper))
        this.leaveGrant = grant;
      return true;
    }
    this.stopRefused(verdict.refusal);
    return false;
  }

  public async hasLeftPlanAsync(helper: string | null = null): Promise<boolean> {
    if (Object.isNull(helper) ? !this.leftPlan || !Object.isNull(await this.readsAsync()) : !this.helpersLeftPlan.has(helper))
      return false;
    return Object.isNull((await this.grantVerdictAsync(ModeGatePath.Grant, helper)).refusal) && !this.plansAgain(helper);
  }

  public async noteServersAsync(notes: readonly string[]): Promise<void> {
    for (const note of notes.filter(t => !this.notedServers.has(t))) {
      this.notedServers.add(note);
      await this.appendDetailAsync(DetailKind.Note, note, { source: Resources.sharedMcpServersSource });
    }
  }

  public get hasBegunAnew(): boolean {
    return this.beganAnew;
  }

  public onCommandAlone(): void {
    this.provenance = this.provenance.withCommandAlone();
  }

  public onPlanReturned(): void {
    this.returnedToPlan = true;
    this.leftPlan = false;
    this.levelChanged?.();
  }

  public onWorkingMode(mode: string): void {
    this.workingMode = mode;
    this.ceiling.noteMode(mode, this.leaveGrant);
    this.levelChanged?.();
  }

  public onPlanLeft(helper: string | null = null): void {
    if (Object.isNull(helper))
      this.leftPlan = true;
    else
      this.helpersLeftPlan.add(helper);
    this.levelChanged?.();
  }

  public watchLevel(changed: () => void): void {
    this.levelChanged = changed;
  }

  public trackHelper(helper: ITrackedSubAgent): void {
    this.helpers.set(helper.id, helper);
  }

  private decisionPathOf(gate: ModeGate, gated: ModeGateItem, approval: Approval): ModeGatePath {
    const item = this.itemOf(ModeGatePath.ApprovalDecision, gated, this.helperApprovals.get(approval.id) ?? null);
    return gate.decisionPathOf(Object.isNull(item.planner) ? item.kind : item.planner.kind, approval.nativeKind);
  }

  private plansAgain(helper: string | null): boolean {
    const decided = this.planDecisions.get(helper);
    return !Object.isNull(this.gate) && !Object.isUndefined(decided) && this.gate.plansAgainSince(this.message.chatId, decided);
  }

  private itemOf(path: ModeGatePath, gated: ModeGateItem, helper: string | null = null): ModeGateItem {
    const left = Object.isNull(helper) ? this.leftPlan : this.helpersLeftPlan.has(helper);
    const tracked = Object.isNull(helper) ? undefined : this.helpers.get(helper);
    const planner = Object.isUndefined(tracked) ? null : tracked.planner;
    const planning = Object.isNull(planner) ? gated.planning || (Object.isNull(helper) && this.returnedToPlan) : planner.planning;
    return new ModeGateItem(path, gated.reply, gated.kind, gated.mode, planning && !left, left, planner);
  }

  public get modeGeneration(): string {
    return Object.isNull(this.gate) || Object.isNull(this.gated) ? "" : this.gate.generationOf(this.gated);
  }

  public async requireSendAsync(chatId: string): Promise<string> {
    const verdict = await this.grantVerdictAsync(ModeGatePath.Send);
    if (Object.isNull(verdict.refusal))
      return verdict.generation;
    if (verdict.stops)
      this.stopRefused(verdict.refusal);
    throw new ServiceException(ErrorCode.Unauthorized, verdict.refusal, [chatId]);
  }

  public stopRefused(refusal: string): void {
    this.noteStop(refusal);
    this.run.cancel();
  }

  public noteStop(reason: string): void {
    this.run.noteStop(Resources.formatTurnStopped(reason));
  }

  public async endStoppedAsync(): Promise<void> {
    await this.toolCalls;
    if (!this.run.isStoppedByUpdate || !await this.yieldToUpdateAsync(Resources.stoppedTurnKind))
      await this.updateStatusAsync(MessageStatus.Cancelled, ReplyRun.now());
    this.finished = true;
  }

  public async answerAsync(note: string, moved: MoveNote | null = null, early: number | null = null, payload: JsonValue = null): Promise<void> {
    await this.toolCalls;
    await this.startAsync();
    await this.noteMovedAsync(moved, early);
    await this.appendDetailAsync(DetailKind.Note, note, payload);
    await this.updateStatusAsync(MessageStatus.Completed, ReplyRun.now());
    this.finished = true;
    this.run.close();
  }

  public async onStartedAsync(start: TurnStart): Promise<void> {
    if (this.finished)
      return;
    this.beganAnew = !start.resumedNativeSession;
    this.provenance = this.provenance.withNativeSession(start.nativeSessionId, start.resumedNativeSession).withRoleApplied(start.roleApplied);
    await this.saveMemberSessionAsync();
    await this.updateProvenanceAsync(false);
    await this.noteMovedSessionAsync(start.resumedNativeSession);
    const gate = this.startGate;
    if (Object.isNull(gate) || Object.isNull(start.nativeSessionId))
      return;
    this.startGate = null;
    const renewed = this.leftPlan && this.plansAgain(null);
    if (renewed)
      this.onPlanReturned();
    if (!await gate.startedAsync(start.nativeSessionId, renewed) && this.run.isOpen)
      await this.stopUnconfirmedAsync(start.nativeSessionId);
  }

  private async stopUnconfirmedAsync(session: string): Promise<void> {
    this.unconfirmed = session;
    try {
      await this.releaseSession?.(this.message, session);
    }
    catch (error) {
      this.logStopFailure(error);
    }
    this.run.noteStop(this.unconfirmedNote);
    this.run.cancel();
  }

  private async closeUnconfirmedAsync(adapter: IProviderAdapter): Promise<void> {
    if (Object.isNull(this.unconfirmed))
      return;
    try {
      await adapter.closeSessions?.([this.unconfirmed]);
    }
    catch (error) {
      this.logStopFailure(error);
    }
  }

  private logStopFailure(error: unknown): void {
    this.log?.write(Resources.formatPlanFirstStartStopFailed(this.message.id, Resources.formatFailureKind(error)));
  }

  public keepWith(keeper: IRunKeeper): void {
    this.keeper = keeper;
  }

  public guardLaunch(gate: ILaunchGate, resume: ((session: string, settings: RequestedSettings) => Promise<TurnRequest>) | null = null): void {
    this.resumeIn = resume;
    this.launchGate = gate;
    this.startGate = gate;
  }

  public onDetailAsync(reported: TurnDetail): Promise<void> {
    return this.takeDetailAsync(reported, true);
  }

  public recordDetailAsync(detail: TurnDetail): Promise<void> {
    return this.takeDetailAsync(detail, false);
  }

  private async takeDetailAsync(reported: TurnDetail, isStreamed: boolean): Promise<void> {
    if (!this.finished) {
      if (reported.kind !== DetailKind.Note)
        this.noteWork();
      this.noteReport(reported);
      await this.noteDetailAsync(reported, isStreamed);
      return;
    }
    if (!this.follows(reported))
      return;
    const detail = this.noteReport(reported);
    const ended = detail.kind === DetailKind.SubAgent && !ReplyRun.isRunning(detail.payload) ? detail.providerItemId : null;
    if (!Object.isNull(ended))
      this.queuedEnds.add(ended);
    await this.followAfterTurnAsync(async () => {
      if (!Object.isNull(ended))
        this.queuedEnds.delete(ended);
      if (await this.isStoredAsync())
        await this.noteDetailAsync(this.rowOf(detail), isStreamed);
    });
  }

  private noteWork(): void {
    this.workedAt ??= ReplyRun.now();
  }

  private async followAfterTurnAsync(follow: () => Promise<void>): Promise<void> {
    this.following++;
    const step = (): Promise<void> => this.followStepAsync(follow);
    const followed = this.followed.then(step, step);
    this.followed = followed;
    await followed;
  }

  private async followStepAsync(follow: () => Promise<void>): Promise<void> {
    try {
      await follow();
      await this.settleHelpersAsync();
    }
    finally {
      this.following--;
      this.keeper?.noteUnsaved(Object.isUndefined(this.unsettledHelper()) ? null : () => this.stopSubAgentsAsync());
      await this.releaseIfDoneAsync();
    }
  }

  public noteToolCall(record: ToolCallRecord): void {
    if (this.finished)
      return;
    this.toolCalls = this.toolCalls.then(() => this.onToolCalledAsync(record)).catch((error: unknown) =>
      this.log?.write(Resources.formatToolCallNotKept(this.message.chatId, Resources.formatFailureKind(error))));
  }

  public async onTitleAsync(title: string): Promise<void> {
    if (!Object.isNull(this.titles))
      await this.titles.offerAsync(this.message.chatId, title);
  }

  public onThinking(): void {
    if (this.finished || this.thinkingReported)
      return;
    this.noteWork();
    this.thinkingReported = true;
    this.events.publish(new Event(EventName.ReplyThinking, new MessageIdParams(this.message.id).toJson()));
  }

  public onCompacting(compacting: boolean): void {
    if (!this.finished)
      this.events.publish(new Event(compacting ? EventName.ReplyCompactionStarted : EventName.ReplyCompactionEnded, new MessageIdParams(this.message.id).toJson()));
  }

  public onProgramExit(code: number | null, signal: string | null): void {
    this.programClosure = null;
    this.log?.write(Resources.formatProgramExit(this.provenance.requested.kind, code, signal));
    if (!Object.isNull(signal) ? Resources.terminationSignals.includes(signal) : !Object.isNull(code) && Resources.terminationCodes.includes(code))
      this.programClosure = Resources.programEndedOutside;
    else if (code === 0 && Object.isNull(signal))
      this.programClosure = Resources.programClosed;
  }

  public onRetrying(retry: TurnRetry | null): void {
    if (this.finished)
      return;
    this.events.publish(Object.isNull(retry) ? new Event(EventName.ReplyRetryEnded, new MessageIdParams(this.message.id).toJson())
      : new Event(EventName.ReplyRetrying, new ReplyRetryingPayload(this.message.id, retry.attempt, retry.maximum, retry.reason).toJson()));
  }

  public async onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal, helper: string | null = null): Promise<string> {
    signal?.throwIfAborted();
    const followsMode = Object.isNull(helper) && ask.followsMode;
    const unasked = followsMode ? ask.options.find(ReplyRun.isAllowedOnce) : undefined;
    if (!Object.isUndefined(unasked) && await this.isAllowedByModeAsync() && signal?.aborted !== true)
      return unasked.id;
    const approval = new Approval(Guid.createVersion7().toString(), this.message.id, ask.kind, ask.nativeKind, ask.summary, ask.payload, ask.options,
      ApprovalStatus.Pending, null, ReplyRun.now(), null, [], null, ask.isSummaryWhole, [], [], ask.hidden);
    if (!Object.isNull(helper))
      this.helperApprovals.set(approval.id, helper);
    else if (followsMode)
      this.modeApprovals.set(approval.id, approval);
    try {
      return (await this.awaitDecisionAsync(approval, signal)).optionId;
    }
    finally {
      this.modeApprovals.delete(approval.id);
    }
  }

  public async onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal, helper: string | null = null): Promise<readonly QuestionAnswer[] | null> {
    signal?.throwIfAborted();
    const approval = new Approval(Guid.createVersion7().toString(), this.message.id, ApprovalKind.Question, ask.nativeKind, ask.summary,
      Object.isNull(ask.subAgent) ? null : { [Resources.subAgentField]: ask.subAgent }, Resources.questionOptions, ApprovalStatus.Pending, null, ReplyRun.now(), null,
      ask.questions);
    if (!Object.isNull(helper))
      this.helperApprovals.set(approval.id, helper);
    const decision = await this.awaitDecisionAsync(approval, signal);
    return decision.optionId === Resources.answerOptionId ? decision.answers : null;
  }

  public async onQuestionsPostedAsync(ask: QuestionAsk): Promise<void> {
    const [first] = ask.questions;
    if (this.finished || !this.run.isOpen || this.run.isCancelled || Object.isUndefined(first))
      return;
    const approval = new Approval(Guid.createVersion7().toString(), this.message.id, ApprovalKind.Question, ask.nativeKind, first.text,
      { [Resources.replyToField]: ask.providerRequestId }, Resources.questionOptions, ApprovalStatus.Pending, null, ReplyRun.now(), null, ask.questions);
    await this.approvals.insertAsync(approval);
    this.events.publish(new Event(EventName.ApprovalCreated, approval.toJson()));
  }

  public static replyToOf(approval: Approval): string | null {
    const replyTo = ReplyRun.isJsonObject(approval.payload) ? approval.payload[Resources.replyToField] : null;
    return approval.kind === ApprovalKind.Question && Object.isString(replyTo) ? replyTo : null;
  }

  public async onPermissionRequested(ask: PermissionAsk, signal: AbortSignal, readsOnly: boolean = false): Promise<PermissionAnswer> {
    const answer = await this.decideAsync(ask, signal, readsOnly);
    return Object.isNull(answer) ? PermissionAnswer.Denied : answer;
  }

  public async decideAsync(ask: PermissionAsk, signal: AbortSignal, readsOnly: boolean = false): Promise<PermissionAnswer | null> {
    if (signal.aborted)
      return null;
    this.askedIds.add(ask.id);
    const approval = new Approval(Guid.createVersion7().toString(), this.message.id, ApprovalKind.Permission, ask.action, ask.title, ask.payload,
      ReplyRun.permissionOptionsOf(ask), ApprovalStatus.Pending, null, ReplyRun.now(), null, [], null, false, [], [], ReplyRun.hiddenOf(ask));
    if (readsOnly)
      this.readOnlyAsks.add(approval.id);
    if (this.modeAskIds.delete(ask.id))
      this.modeApprovals.set(approval.id, approval);
    try {
      return Resources.permissionAnswers.get((await this.awaitDecisionAsync(approval, signal)).optionId) ?? null;
    }
    catch {
      return null;
    }
    finally {
      this.readOnlyAsks.delete(approval.id);
      this.modeApprovals.delete(approval.id);
    }
  }

  private static hiddenOf(ask: PermissionAsk): HiddenRequest | null {
    const payload = PermissionPayload.fromJson(ask.payload);
    const hidden = payload.withoutTypedText();
    return hidden === payload ? null : new HiddenRequest(ask.title, hidden.toJson());
  }

  public async askBeforeTurnAsync(ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer> {
    await this.startAsync();
    return await this.onPermissionRequested(ask, signal, !Object.isNull(await this.readsAsync()));
  }

  public async onObservedAsync(observed: ObservedSettings): Promise<void> {
    if (this.finished)
      return;
    this.provenance = this.provenance.withObserved(observed);
    await this.updateProvenanceAsync(true);
  }

  public async onUsageAsync(usage: ReplyUsage): Promise<void> {
    if (this.finished)
      return;
    this.provenance = this.provenance.withUsage(usage);
    await this.updateProvenanceAsync(true);
  }

  public planAccountOf(providerId: string | null): number {
    return Object.isNull(this.planUsage) ? 0 : this.planUsage.accountOf(providerId);
  }

  public notePlanUsage(kind: string, providerId: string, account: number, windows: readonly PlanWindow[], readAt: string): void {
    if (this.planAccountOf(providerId) === account)
      this.planUsage?.record(kind, providerId, windows, readAt);
  }

  public async onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void> {
    if (!this.leftItsAccount)
      this.planUsage?.record(this.provenance.requested.kind, this.provenance.providerId, windows, readAt);
    await this.notePlanAfterFailureAsync();
  }

  public onPlanLeftAsync(mode: string): Promise<void> {
    this.workingMode = mode;
    this.ceiling.leavePlan(mode, this.leaveGrant);
    this.levelChanged?.();
    return Promise.resolve();
  }

  public async onTaskStartedAsync(start: TaskStart): Promise<void> {
    if (start.isLeft)
      return this.listLeftAsync(start);
    this.runningTasks.set(start.taskId, start);
    if (this.finished && !this.followLateTask(start))
      return;
    const starting = this.startTaskAsync(start, Date.now());
    this.taskStarts.set(start.taskId, starting);
    try {
      await starting;
    }
    finally {
      if (this.taskStarts.get(start.taskId) === starting)
        this.taskStarts.delete(start.taskId);
    }
  }

  private async listLeftAsync(start: TaskStart): Promise<void> {
    if (await this.hasLeftAsync() || !await this.isStoredAsync())
      await start.stop();
    else
      await this.tasks?.startAsync(this.message.chatId, this.message.id, this.provenance.requested.kind, this.describedStartOf(start), this.message.teammateId);
  }

  private followLateTask(start: TaskStart): boolean {
    if (!this.reopen()) {
      this.runningTasks.delete(start.taskId);
      void this.stopTaskAsync(start).catch((error: unknown) => this.logNotStopped(error));
      return false;
    }
    const helper = start.subAgentId;
    if (Object.isNull(helper))
      return true;
    const report = this.helperReports.get(helper);
    if (!Object.isUndefined(report) && !ReplyRun.isRunning(report.payload))
      this.helperReports.set(helper, ReplyRun.withStatus(report, SubAgentStatus.Running));
    if (this.stopsHelpers)
      void this.stopTaskAsync(start).catch((error: unknown) => this.logNotStopped(error));
    void this.settleAsync();
    return true;
  }

  private reopen(): boolean {
    if (this.run.isOpen)
      return true;
    this.stopsHelpers ||= this.run.isCancelled;
    this.run.reopen(() => this.stopSubAgentsAsync(), () => this.hasHelpers());
    if (this.keeper?.keep() === false) {
      this.run.release();
      return false;
    }
    this.keepUse(this.uses.use(this.provenance.requested.kind));
    return true;
  }

  public onTaskOutput(taskId: string, text: string): void {
    this.tasks?.write(this.message.id, taskId, text);
  }

  public async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    const starting = this.taskStarts.get(end.taskId);
    if (!Object.isUndefined(starting))
      await Promise.allSettled([starting]);
    const start = this.runningTasks.get(end.taskId);
    if (start?.hasOwnStop !== false && !Object.isNull(this.tasks))
      await this.tasks.endAsync(this.message.id, end);
    this.runningTasks.delete(end.taskId);
    this.windows.end(`${Resources.taskWindowPrefix}${end.taskId}`, Date.now());
    if (!Object.isUndefined(start) && !Object.isNull(end.reason))
      await this.recordTaskEndAsync(start, end.reason);
    if (this.finished)
      await this.settleAsync();
  }

  public onCommandMovable(command: MovableCommand): void {
    if (this.isClosedToMoves)
      return;
    this.movableCommands.set(command.toolUseId, command);
    this.markMovable(command.toolUseId);
  }

  public onCommandSettled(toolUseId: string): void {
    if (this.movingCommands.has(toolUseId))
      this.settledCommands.add(toolUseId);
    if (this.movableCommands.delete(toolUseId))
      this.markMovable(toolUseId);
  }

  public async moveCommandAsync(sequence: number, by: string | null): Promise<Message> {
    const detail = this.message.details.find(t => t.sequence === sequence && t.kind === DetailKind.Command);
    const callId = Object.isUndefined(detail) ? undefined : [...this.movableCommands.keys()].find(t => this.isStepOf(detail, t));
    const command = Object.isUndefined(callId) ? undefined : this.claim(callId);
    if (Object.isUndefined(command))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatCommandNotMovable(this.message.id, sequence), [this.message.id]);
    let isMoved: boolean;
    try {
      isMoved = await this.moveAsync(command);
    }
    catch (error) {
      throw new ServiceException(ErrorCode.ProviderError, Resources.formatCommandMoveFailed(ReplyRun.describe(error)), [this.message.id]);
    }
    if (!isMoved)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatCommandEnded(this.message.id, sequence), [this.message.id]);
    await this.recordMoveAsync(command, by);
    return this.message;
  }

  public async moveCommandsAsync(by: string | null, allowAsync: () => Promise<void>): Promise<CommandMoveResult> {
    const offered = [...this.movableCommands.keys()];
    if (this.isClosedToMoves || offered.length === 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatNoMovableCommand(this.message.id), [this.message.id]);
    const moved: string[] = [];
    const ended: string[] = [];
    const failed: string[] = [];
    const skipped: string[] = [];
    const unrecorded: string[] = [];
    for (const toolUseId of offered) {
      const name = this.commandNameOf(toolUseId);
      let refusal: unknown = null;
      try {
        await allowAsync();
      }
      catch (error) {
        refusal = error;
      }
      if (!Object.isNull(refusal) || this.isClosedToMoves) {
        if (moved.length + ended.length + failed.length + skipped.length > 0)
          return new CommandMoveResult(moved, ended, failed, skipped, unrecorded, true);
        throw Object.isNull(refusal) ? new ServiceException(ErrorCode.Conflict, Resources.formatNoMovableCommand(this.message.id), [this.message.id]) : refusal;
      }
      const command = this.claim(toolUseId);
      if (Object.isUndefined(command)) {
        (this.movingCommands.has(toolUseId) || this.movedCommands.has(toolUseId) || this.runningTasks.has(toolUseId) ? skipped : ended).push(name);
        continue;
      }
      let isMoved: boolean;
      try {
        isMoved = await this.moveAsync(command);
      }
      catch (error) {
        failed.push(Resources.formatCommandMoveFailure(name, ReplyRun.describe(error)));
        continue;
      }
      (isMoved ? moved : ended).push(name);
      if (isMoved && !await this.recordMoveAsync(command, by))
        unrecorded.push(name);
    }
    return new CommandMoveResult(moved, ended, failed, skipped, unrecorded, false);
  }

  public async onRemindersAsync(report: ReminderReport): Promise<void> {
    await this.keepReminders?.(this.message, report);
  }

  public async refusesReminderAsync(prompts: readonly string[]): Promise<boolean> {
    return await this.refuseReminder?.(this.message, prompts) ?? false;
  }

  public closeQuietly(): void {
    this.finished = true;
  }

  public onWakeOwed(taskId: string | null): void {
    if (this.finished)
      this.owedWakes?.owe(this.message, taskId);
  }

  public onWakeDropped(taskId: string | null): void {
    this.owedWakes?.drop(this.message.chatId, taskId);
  }

  public async onWakeAsync(wake: TurnWake): Promise<WakeTurn | null> {
    try {
      return Object.isNull(this.wakes) ? null : await this.wakes(this.message, wake, this.stoppedTasks, this.planAccount);
    }
    finally {
      this.owedWakes?.take(this.message.chatId, wake.taskId);
    }
  }

  public async onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void> {
    if (!this.finished && this.sharedFailures.add(this.message.chatId, failure))
      await this.appendDetailAsync(DetailKind.Note, Resources.formatSharedMcpServerFailed(failure), { source: Resources.sharedMcpServersSource });
  }

  public onSteerable(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold: SteerHold | null = null): void {
    if (this.finished)
      return;
    const isHoldChanged = this.heldFor !== hold;
    this.steerTo = steer;
    this.heldFor = hold;
    if (!Object.isNull(steer) || isHoldChanged)
      this.tellSteering(isHoldChanged);
  }

  private tellSteering(isHoldChanged: boolean): void {
    void this.steerable?.(isHoldChanged).catch((error: unknown) =>
      this.log?.write(Resources.formatWaitingMessageNotSent(this.message.chatId, Resources.formatFailureKind(error))));
  }

  public async steer(steer: TurnSteer, isAllowed: () => boolean = () => true): Promise<SteerOutcome> {
    const to = this.steerTo;
    if (Object.isNull(to))
      return Object.isNull(this.heldFor) ? SteerOutcome.Refused : SteerOutcome.Held;
    const verdict = await this.grantVerdictAsync(ModeGatePath.Steer);
    if (!Object.isNull(verdict.refusal)) {
      this.stopRefused(verdict.refusal);
      return SteerOutcome.Refused;
    }
    if (this.run.signal.aborted || this.steerTo !== to)
      return this.run.signal.aborted || (Object.isNull(this.steerTo) && Object.isNull(this.heldFor)) ? SteerOutcome.Refused : SteerOutcome.Held;
    if (this.modeGeneration !== verdict.generation)
      return await this.steer(steer, isAllowed);
    if (this.waits())
      return SteerOutcome.Held;
    if (!isAllowed())
      return SteerOutcome.Refused;
    try {
      const answer = await to(steer);
      return answer === SteerOutcome.Held ? answer : answer ? SteerOutcome.Accepted : SteerOutcome.Refused;
    }
    catch (error) {
      this.log?.write(Resources.formatSteerUnknown(this.message.id, Resources.formatFailureKind(error)));
      return SteerOutcome.Unknown;
    }
  }

  public onSteerQueued(steer: TurnSteer, read: Promise<void>): void {
    this.queuedSteers.set(steer, read);
  }

  public async notePersonsMessageAsync(steer: TurnSteer): Promise<void> {
    await this.queuedSteers.get(steer);
    this.hasUnansweredMessage = true;
  }

  public async answerPersonAsync(text: string): Promise<boolean> {
    if (this.finished || !this.hasUnansweredMessage)
      return false;
    this.hasUnansweredMessage = false;
    this.thinkingReported = false;
    await this.appendDetailAsync(DetailKind.Text, text, { [ProtocolResources.answersPersonField]: true });
    return true;
  }

  private stampScratch(detail: TurnDetail): TurnDetail {
    if (detail.kind !== DetailKind.FileChange || !ReplyRun.isJsonObject(detail.payload))
      return detail;

    return new TurnDetail(detail.kind, detail.text, { ...detail.payload, [ProtocolResources.scratchRootField]: this.scratchDirectory }, detail.providerItemId,
      detail.parentItemId, detail.typed);
  }

  private storeImage(detail: TurnDetail, sequence: number): TurnDetail {
    const payload = detail.payload;
    if (!ReplyRun.isJsonObject(payload))
      return detail;
    const data = payload[Resources.imageDataField];
    const mediaType = payload[Resources.mediaTypeField];
    if (!Object.isString(data) || !Object.isString(mediaType))
      return detail;
    const image = this.writeImage(data, mediaType, sequence);
    if (Object.isNull(image))
      return detail;

    return new TurnDetail(detail.kind, detail.text, { ...payload, [Resources.imageDataField]: null, ...image },
      detail.providerItemId, detail.parentItemId, detail.typed);
  }

  private writeImage(data: string, mediaType: string, sequence: number): JsonObject | null {
    const extension = Resources.imageExtensions[mediaType];
    if (Object.isUndefined(extension))
      return null;
    mkdirSync(this.imagesDirectory, { recursive: true });
    const path = join(this.imagesDirectory, Resources.formatImageFileName(this.message.id, sequence, extension));
    const bytes = Buffer.from(data, Resources.base64Encoding);
    writeFileSync(path, bytes);
    return { [Resources.storedPathField]: path, ...ShownSize.ofHeader(ImageSizeReader.readBuffer(bytes))?.toJson() };
  }

  private withRecordOf(detail: TurnDetail, sequence: number): TurnDetail {
    const id = detail.providerItemId;
    if (!ReplyRun.isJsonObject(detail.payload))
      return detail;
    const reported = detail.payload;
    const waiting = Object.isNull(id) || this.recordsByItem.has(id) || this.isDenied(id, reported) ? undefined
      : this.unpairedRecords.find(t => ReplyRun.isCallOf(t, detail));
    if (!Object.isNull(id) && !Object.isUndefined(waiting)) {
      this.unpairedRecords.splice(this.unpairedRecords.indexOf(waiting), 1);
      this.pair(id, waiting, sequence);
    }
    const fields = Object.isNull(id) ? undefined : this.recordsByItem.get(id)?.fields;
    const secret = Object.isNull(id) ? undefined : this.secretsByItem.get(id);
    const mask = Object.isUndefined(fields) ? ReplyRun.typedTextOf(detail, reported) : secret;
    const payload = Object.isUndefined(fields) ? reported : { ...Object.isUndefined(secret) ? ReplyRun.restoredOf(detail, reported) : reported, ...fields };
    if (Object.isUndefined(mask))
      return Object.isUndefined(fields) ? detail : new TurnDetail(detail.kind, detail.text, payload, id, detail.parentItemId);
    return new TurnDetail(detail.kind, mask.text(detail.text), { ...mask.object(payload), ...ReplyRun.toolNamesOf(payload) }, id, detail.parentItemId);
  }

  private static toolNamesOf(payload: JsonObject): JsonObject {
    const names: Record<string, JsonValue> = {};
    for (const field of [ProtocolResources.toolField, ProtocolResources.servedToolField]) {
      const name = payload[field];
      if (!Object.isUndefined(name))
        names[field] = name;
    }
    return names;
  }

  private static typedTextOf(detail: TurnDetail, payload: JsonObject): SecretMask | undefined {
    if (!Object.isNull(detail.typed))
      return new SecretMask([detail.typed]);
    const input = payload[ProtocolResources.servedInputField];
    const text = ReplyRun.isJsonObject(input) ? input[Resources.browserTextField] : undefined;
    return payload[ProtocolResources.servedToolField] === Resources.browserTypeTool && Object.isString(text) ? new SecretMask([text]) : undefined;
  }

  private static restoredOf(detail: TurnDetail, payload: JsonObject): JsonObject {
    const typed = detail.typed;
    return Object.isNull(typed) ? payload : ReplyRun.withTyped(payload, typed);
  }

  private static withTyped(value: JsonObject, typed: string): JsonObject {
    return value[Resources.browserTextField] === Resources.maskedSecret && Object.hasOwn(value, Resources.browserReferenceField)
      ? { ...value, [Resources.browserTextField]: typed }
      : Object.fromEntries(Object.entries(value).map(([field, entry]) => [field, ReplyRun.isJsonObject(entry) ? ReplyRun.withTyped(entry, typed) : entry]));
  }

  private pair(id: string, record: ToolCallRecord, sequence: number): void {
    const image = Object.isNull(record.image) ? {} : this.writeImage(record.image.data, record.image.mediaType, sequence);
    this.hold(id, new ToolCallRecord(record.tool, record.input, {
      ...record.fields,
      ...image,
      ...Object.isNull(record.permission) ? {} : { [ProtocolResources.permissionField]: this.permissionOf(record.permission) }
    }));
  }

  private hold(id: string, record: ToolCallRecord): void {
    this.recordsByItem.set(id, record);
    const secret = ReplyRun.secretOf(record);
    if (Object.isNull(secret))
      this.secretsByItem.delete(id);
    else
      this.secretsByItem.set(id, new SecretMask([secret]));
  }

  private permissionOf(permission: ToolCallPermission): JsonObject {
    return {
      [ProtocolResources.riskField]: permission.risk,
      [ProtocolResources.decisionField]: permission.decision,
      [ProtocolResources.isRememberedField]: permission.isRemembered,
      [ProtocolResources.isAskedField]: this.askedIds.has(permission.id)
    };
  }

  private static secretOf(record: ToolCallRecord): string | null {
    const element = record.fields[Resources.browserElementField];
    const text = record.input[Resources.browserTextField];
    return record.tool === Resources.browserTypeTool && ReplyRun.isJsonObject(element) && element[Resources.browserIsSecretField] === true
      && Object.isString(text) ? text : null;
  }

  private static isCallOf(record: ToolCallRecord, detail: TurnDetail): boolean {
    if (!ReplyRun.isJsonObject(detail.payload))
      return false;
    const payload = ReplyRun.restoredOf(detail, detail.payload);
    return record.isCallOf(payload[ProtocolResources.servedToolField], payload[ProtocolResources.servedInputField]);
  }

  public async takeAccountAsync(): Promise<void> {
    this.takeAccount();
    await this.updateProvenanceAsync(false);
  }

  private takeAccount(): void {
    if (!this.provenance.awaitsAccount)
      return;
    const provenance = this.provenance.withAccountAwaited(false);
    this.provenance = provenance;
    this.shown.note(t => t.withProvenance(provenance));
    this.message = this.message.withProvenance(provenance);
    this.provenanceStored = false;
  }

  private async startAsync(): Promise<void> {
    if (!Object.isNull(this.folder))
      await this.messages.setCheckpointFolderAsync(this.message.id, this.folder.id);
    const startedAt = this.run.startOnce(ReplyRun.now());
    if (!this.provenanceStored || this.message.status !== MessageStatus.Running || this.message.startedAt !== startedAt)
      await this.updateAsync(t => this.waits() ? t.withoutStart() : t.withStart(startedAt));
    this.provenanceStored = true;
  }

  private async captureAsync(): Promise<string | null> {
    if (Object.isNull(this.checkpoints) || Object.isNull(this.folder))
      return null;
    this.events.publish(new Event(EventName.ReplyCheckpointStarted, new MessageIdParams(this.message.id).toJson()));
    try {
      await this.owed?.untilComparedAsync([this.folder.path, ...this.extraFolders], this.run.signal);
      const captured = await this.checkpoints.captureAsync(this.folder, this.message.id, this.run.signal);
      if (Object.isNull(captured.checkpoint)) {
        this.log?.write(Resources.formatCheckpointNotTaken(this.message.id, captured.outcome.value));
        this.uncaptured = captured.outcome.value;
        return null;
      }
      await this.messages.setCheckpointAsync(this.message.id, captured.checkpoint.id);
      this.checkpoint = captured.checkpoint.id;
      return this.checkpoint;
    }
    catch (error) {
      if (this.run.signal.aborted)
        throw error;
      this.log?.write(Resources.formatCheckpointNotTaken(this.message.id, Resources.formatFailureKind(error)));
      this.uncaptured = Resources.checkpointFailedReason;
      return null;
    }
    finally {
      this.events.publish(new Event(EventName.ReplyCheckpointEnded, new MessageIdParams(this.message.id).toJson()));
    }
  }

  private async noteUncapturedAsync(): Promise<void> {
    if (Object.isNull(this.uncaptured))
      return;
    const earlier = await this.messages.findEarlierCheckpointRefusalAsync(this.message.chatId, this.message.sequence).catch((error: unknown) => {
      this.log?.write(Resources.formatEarlierCheckpointNotRead(this.message.id, Resources.formatFailureKind(error)));
      return null;
    });
    await this.appendDetailAsync(DetailKind.Note, Resources.formatCheckpointNotTakenNote(this.uncaptured), {
      ...EvidenceDetails.partialNote(), [ProtocolResources.checkpointReasonField]: this.uncaptured,
      ...earlier === this.uncaptured ? { [ProtocolResources.repeatedNoteField]: true } : {}
    });
  }

  private async reportChangesAsync(checkpoint: string | null, signal: AbortSignal): Promise<boolean> {
    if (Object.isNull(checkpoint) || Object.isNull(this.checkpoints) || Object.isNull(this.folder))
      return false;
    const paths = this.toolPathsOf(this.folder.path);
    const reported = new Set(ReplyRun.reportedFiles(this.message.details).map(t => CommandWrites.pathKey(t, paths)));
    const update = this.updates?.lastUpdate;
    let evidence: ReplyEvidence;
    try {
      evidence = await this.checkpoints.changesSinceAsync(this.folder, checkpoint, t => reported.has(CommandWrites.pathKey(t, paths)), signal, this.turnStarted);
    }
    catch (error) {
      if (await this.outlastsUpdateAsync(update, signal))
        return await this.reportChangesAsync(checkpoint, signal);
      if (await this.oweComparisonAsync(checkpoint, this.folder))
        return await this.noteNotComparedAsync();
      if (signal.aborted) {
        await this.appendDetailAsync(DetailKind.Note, Resources.incompleteWorkingTreeEvidence, EvidenceDetails.partialNote());
        return true;
      }
      return await this.notComparedAsync(Resources.formatFailureKind(error));
    }
    if (!Object.isNull(evidence.refusal))
      return await this.notComparedAsync(evidence.refusal);
    this.isCompared = true;
    if (evidence.foundFiles > 0)
      this.log?.write(Resources.formatChangesFound(this.message.id, evidence.foundFiles, evidence.isWatched));
    this.windows.close(Date.now());
    await this.appendEvidenceAsync(new EvidenceDetails(this.message.details, this.folder.path, paths).ofChanges(evidence, this.windows));
    return true;
  }

  private async appendEvidenceAsync(details: readonly EvidenceDetail[]): Promise<void> {
    for (const detail of details)
      await this.appendDetailAsync(detail.kind, detail.text, detail.payload);
  }

  private async outlastsUpdateAsync(update: number | undefined, signal: AbortSignal): Promise<boolean> {
    if (Object.isNull(this.updates) || !this.updates.isUpdating && this.updates.lastUpdate === update || this.run.isCancelled || signal.aborted)
      return false;
    this.windows.close(Date.now());
    await AbortableWait.untilAsync(this.updates.untilUpdateEndsAsync(), signal);
    return !this.run.isCancelled && !signal.aborted;
  }

  private async oweComparisonAsync(checkpoint: string, folder: WorkFolder): Promise<boolean> {
    if (Object.isNull(this.owed) || !this.run.isStoppedByUpdate)
      return false;
    const stopped = Date.now();
    this.windows.close(stopped);
    const isOwed = await this.owed.oweAsync(new OwedComparison(this.message.id, checkpoint, folder, this.extraFolders, this.turnStarted, stopped,
      this.windows.closed, this.windows.keysIn(folder.path, this.toolPathsOf(folder.path))));
    if (isOwed)
      this.log?.write(Resources.formatChangesComparedLater(this.message.id));
    return isOwed;
  }

  private async compareCutAsync(): Promise<boolean> {
    if (Object.isNull(this.checkpoint) || Object.isNull(this.folder) || this.isCompared || this.message.details.every(t => t.kind === DetailKind.Note))
      return false;
    if (!this.run.isCancelled && this.hasRefusedProgram())
      return await this.reportChangesAsync(this.checkpoint, this.run.signal);
    await this.oweComparisonAsync(this.checkpoint, this.folder);
    return false;
  }

  private hasRefusedProgram(): boolean {
    return this.updates?.hasRefusedSince(this.lastUpdate, this.provenance.requested.kind, this.provenance.providerId) === true;
  }

  private async notComparedAsync(reason: string): Promise<false> {
    this.log?.write(Resources.formatChangesNotCompared(this.message.id, reason));
    return await this.noteNotComparedAsync();
  }

  private async noteNotComparedAsync(): Promise<false> {
    if (!this.message.details.some(t => t.kind === DetailKind.Command))
      await this.appendEvidenceAsync([EvidenceDetails.incomplete()]);
    return false;
  }

  private async reportCommandNotesAsync(compared: boolean): Promise<void> {
    const commands = this.message.details.filter(t => t.kind === DetailKind.Command);
    if (commands.length === 0)
      return;
    if (!compared || Object.isNull(this.folder)) {
      if (Object.isNull(this.uncaptured))
        await this.appendDetailAsync(DetailKind.Note, Resources.uncomparedWorkingTree, EvidenceDetails.partialNote());
      return;
    }
    const root = this.folder.path;
    await this.appendEvidenceAsync(new EvidenceDetails(this.message.details, root, this.toolPathsOf(root)).ofCommandFolders(this.scratchDirectory));
  }

  private startWrites(): CommandWrites | null {
    void KnownDrives.shared.refreshAsync();
    this.turnStarted = Date.now();
    return Object.isNull(this.folder) ? null : new CommandWrites(this.folder.path, this.turnStarted, process.platform, this.extraFolders);
  }

  private toolPathsOf(root: string): ToolPaths {
    return new ToolPaths([root, ...this.extraFolders]);
  }

  private async reportDatedImagesAsync(compared: boolean): Promise<void> {
    if (compared || Object.isNull(this.folder))
      return;
    const root = this.folder.path;
    const paths = this.toolPathsOf(root);
    const reader = new WrittenImageReader();
    const written = new Set(reader.pathsOf(this.message, root).map(t => CommandWrites.pathKey(t, paths)));
    const since = this.turnStarted - Resources.toolWindowSlackMilliseconds;
    const changes = reader.namedPathsOf(this.message, root).filter(t => !written.has(CommandWrites.pathKey(t, paths)) && ReplyRun.isChangedSince(t, since, paths))
      .map(t => new WorkingTreeChange(t, Resources.updateKind, null));
    if (changes.length === 0)
      return;
    const payload = {
      [Resources.filesField]: changes.map(t => t.path),
      status: Resources.completedStatus,
      changes: changes.map(t => EvidenceDetails.changeJson(t, new Set(), paths)),
      source: Resources.workingTreeSource
    };
    await this.appendDetailAsync(DetailKind.FileChange, Resources.formatDatedImages(EvidenceDetails.namesOf(root, changes)), payload);
  }

  private static isChangedSince(path: string, since: number, paths: ToolPaths): boolean {
    const target = paths.reach(path);
    if (Object.isNull(target))
      return false;
    try {
      const stats = statSync(target);
      return stats.isFile() && stats.mtimeMs >= since;
    }
    catch {
      return false;
    }
  }

  private async reportCommandWritesAsync(): Promise<void> {
    const writes = this.writes;
    this.writes = null;
    if (Object.isNull(writes))
      return;
    const paths = this.toolPathsOf(writes.root);
    const reported = new Set(ReplyRun.reportedFiles(this.message.details).map(t => CommandWrites.pathKey(t, paths)));
    const evidence = writes.changesSince(t => reported.has(CommandWrites.pathKey(t, paths)));
    if (!evidence.isComplete)
      await this.appendDetailAsync(DetailKind.Note, Resources.incompleteWorkingTreeEvidence, EvidenceDetails.partialNote());
    const changes = evidence.changes;
    if (changes.length === 0)
      return;
    const outputs = new EvidenceDetails(this.message.details, writes.root, paths).outputKeys();
    const payload = {
      [Resources.filesField]: changes.map(t => t.path),
      status: Resources.completedStatus,
      changes: changes.map(t => EvidenceDetails.changeJson(t, outputs, paths)),
      source: Resources.workingTreeSource,
      [ProtocolResources.scratchRootField]: this.scratchDirectory
    };
    await this.appendDetailAsync(DetailKind.FileChange, Resources.formatCommandWrites(changes.map(t => t.path).join(Resources.listSeparator)), payload);
  }

  public static hasPartialEvidence(details: readonly MessageDetail[]): boolean {
    return details.some(t => t.kind === DetailKind.Note && ReplyRun.isJsonObject(t.payload) && t.payload[Resources.partialEvidenceField] === true);
  }

  public static reportedFiles(details: readonly MessageDetail[]): readonly string[] {
    const files: string[] = [];
    for (const detail of details) {
      if (detail.kind !== DetailKind.FileChange || !ReplyRun.isJsonObject(detail.payload))
        continue;
      const listed = detail.payload[Resources.filesField];
      if (Array.isArray(listed))
        for (const file of listed)
          if (Object.isString(file))
            files.push(file);
    }

    return files;
  }

  private static permissionOptionsOf(ask: PermissionAsk): readonly ApprovalOption[] {
    if (ask.remembersInChat)
      return Resources.chatPermissionOptions;
    return [
      ...ask.offersAllowOnce ? [Resources.allowOnceOption] : [],
      ...Object.isNull(ask.allowAlwaysLabel) ? [] : [new ApprovalOption(Resources.allowAlwaysOptionId, ask.allowAlwaysLabel, ApprovalOutcome.Approved, ApprovalScope.Session)],
      Resources.denyOption,
      ...Object.isNull(ask.takeOverLabel) ? [] : [new ApprovalOption(Resources.takeOverOptionId, ask.takeOverLabel, ApprovalOutcome.Denied, ApprovalScope.Session)]
    ];
  }

  private isStepOf(step: MessageDetail, callId: string): boolean {
    const named = ReplyRun.namedCallOf(step.payload);
    return Object.isUndefined(named) ? this.detailsByItem.get(callId)?.sequence === step.sequence : named === callId;
  }

  private static namedCallOf(payload: JsonValue): string | undefined {
    if (!ReplyRun.isJsonObject(payload))
      return undefined;
    const callId = payload[ProtocolResources.toolUseIdField] ?? payload[ProtocolResources.acpToolCallIdField];
    return Object.isString(callId) ? callId : undefined;
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private async completeAsync(result: TurnResult): Promise<void> {
    const nativeSessionId = Object.isNull(result.nativeSessionId) ? this.provenance.nativeSessionId : result.nativeSessionId;
    const nativeTurnId = Object.isNull(result.nativeTurnId) ? this.provenance.nativeTurnId : result.nativeTurnId;
    const observed = this.provenance.withObserved(result.observed);
    const started = this.provenance.nativeSessionId;
    this.provenance = result.isSent ? observed.withNativeSession(nativeSessionId, this.provenance.resumedNativeSession, nativeTurnId)
      : observed.withNativeSession(null, false, null);
    const provenance = this.provenance;
    this.shown.note(t => t.withProvenance(provenance));
    this.message = this.message.withProvenance(provenance);
    if (result.isSent)
      await this.saveMemberSessionAsync();
    else
      await this.restoreMemberSessionAsync(started);
    const outcome = Object.isNull(this.unconfirmed) ? result.outcome : TurnOutcome.Interrupted;
    if (outcome === TurnOutcome.Failed && Object.isNull(result.limit) && Object.isNull(result.action)
      && await this.yieldToUpdateAsync(Resources.formatTurnKindCoded(Resources.failedTurnKind, result.code)))
      return;
    if (outcome === TurnOutcome.Failed) {
      this.failedTurn = result;
      this.failedAgain = await this.isFailedAgainAsync(result);
      if (!Object.isNull(result.limit) && !this.leftItsAccount)
        this.planUsage?.stop(this.provenance.requested.kind, this.provenance.providerId, this.pool, result.limit.resetsAt);
      if (Object.isNull(result.limit)) {
        await this.failTurnAsync(result);
        return;
      }
      this.run.hold();
      await this.updateProvenanceAsync(false);
      return;
    }
    const interrupted = this.run.isCancelled ? MessageStatus.Cancelled : MessageStatus.Interrupted;
    const status = outcome === TurnOutcome.Completed && (!this.afterTurn.aborted || !this.run.isStoppedByPerson) ? MessageStatus.Completed : interrupted;
    if (status === MessageStatus.Completed)
      await this.notePlanFromAnswerAsync();
    if (status === MessageStatus.Cancelled && this.run.isStoppedByUpdate && await this.yieldToUpdateAsync(Resources.stoppedTurnKind))
      return;
    if (status === MessageStatus.Cancelled)
      await this.endCancelledAsync();
    else
      await this.updateStatusAsync(status, ReplyRun.now());
  }

  private async endCancelledAsync(): Promise<void> {
    const stopNote = this.run.stopNote;
    if (!Object.isNull(stopNote))
      await this.appendDetailAsync(DetailKind.Note, stopNote, null);
    await this.updateStatusAsync(MessageStatus.Cancelled, ReplyRun.now());
  }

  private async failTurnAsync(result: TurnResult): Promise<void> {
    const kind = Resources.formatTurnKindCoded(Object.isNull(result.limit) ? Resources.failedTurnKind : Resources.usageLimitTurnKind, result.code);
    const failure = this.failureText(result);
    await this.failAsync(failure.text, kind, this.failurePayload(result, failure));
  }

  public async endHeldAsync(): Promise<void> {
    if (!this.run.isHeld || Object.isNull(this.failedTurn))
      return;
    this.run.letGo();
    if (this.run.isStoppedByUpdate)
      await this.interruptForUpdateAsync();
    else if (this.run.isCancelled)
      await this.endCancelledAsync();
    else if (ReplyOrigins.isCompaction(this.message))
      await this.endUncompactedAsync();
    else
      await this.failTurnAsync(this.failedTurn);
  }

  private async endUncompactedAsync(): Promise<void> {
    for (const note of this.message.details.filter(t => t.text === Resources.idleCompactionNote))
      await this.replaceDetailAsync(note, new TurnDetail(note.kind, Resources.idleCompactionLimitNote, note.payload, null));
    await this.updateStatusAsync(MessageStatus.Completed, ReplyRun.now());
  }

  public async endMovedAsync(stored: Message, transaction: SqlTransaction): Promise<void> {
    this.movedAt = ReplyRun.now();
    await this.messages.updateAsync(stored.withStatus(MessageStatus.Moved, this.movedAt), transaction);
  }

  public tellMoved(): void {
    this.run.letGo();
    const endedAt = this.movedAt;
    this.message = this.message.withStatus(MessageStatus.Moved, endedAt);
    this.events.publish(new Event(EventName.MessageUpdated, this.shown.show(this.shown.note(t => t.withStatus(MessageStatus.Moved, endedAt)), true).toJson()));
  }

  private async yieldToUpdateAsync(kind: string): Promise<boolean> {
    const updates = this.updates;
    const isStopped = this.run.isStoppedByUpdate;
    if (Object.isNull(updates) || this.run.isCancelled && !isStopped
      || !isStopped && !this.hasRefusedProgram())
      return false;
    if (!this.followsWake && this.work?.continuesWork !== true && this.message.details.every(t => t.kind === DetailKind.Note)) {
      this.log?.write(Resources.formatReplyEndedByUpdate(this.provenance.requested.kind, kind));
      this.yielded = true;
      return true;
    }
    this.log?.write(Resources.formatReplyEndedByUpdate(this.provenance.requested.kind, kind));
    await this.interruptForUpdateAsync();
    return true;
  }

  private async interruptForUpdateAsync(): Promise<void> {
    await this.appendDetailAsync(DetailKind.Note, Resources.replyInterruptedByUpdate, null);
    await this.updateStatusAsync(MessageStatus.Interrupted, ReplyRun.now());
  }

  private usedUp(): PlanUsage | undefined {
    return this.planUsage?.list().find(t => t.kind === this.provenance.requested.kind && t.providerId === this.provenance.providerId && t.pool === this.pool
      && t.usedUp);
  }

  private async isFailedAgainAsync(result: TurnResult): Promise<boolean> {
    const session = this.failedSessionOf(result);
    if (!Object.isNull(result.limit) || !Object.isNull(result.action) || Object.isNull(session))
      return false;
    const earlier = await this.messages.findLastReplyAsync(this.message.chatId, this.message.teammateId, this.message.sequence);
    return !Object.isNull(earlier) && earlier.status === MessageStatus.Failed && FailedSession.of(earlier) === session;
  }

  private failedSessionOf(result: TurnResult): string | null {
    return result.isSessionUnopened ? result.nativeSessionId : this.provenance.resumedNativeSession ? this.provenance.nativeSessionId : null;
  }

  private offersNewSession(): boolean {
    return this.failedAgain && Object.isUndefined(this.usedUp());
  }

  private failureText(result: TurnResult): TimedText {
    const account = this.account;
    if (this.offersNewSession())
      return new TimedText(Resources.formatTurnFailedAgain(String(result.error)));
    if (result.action === ReplyAction.RaiseStepLimit || result.action === ReplyAction.SignIn)
      return new TimedText(String(result.error));
    if (Object.isNull(result.limit) || Object.isNull(account))
      return new TimedText(Resources.formatTurnFailed(String(result.error)));
    const resetsAt = this.resetsAtOf(result.limit);
    const after = this.allOut ?? (Object.isNull(resetsAt) ? null : ReplyRun.resetOf(resetsAt));
    const line = Resources.formatUsageLimitStopped(account, after?.text ?? null);
    const stopped = Object.isNull(after) ? new TimedText(line) : after.within(line);
    return stopped.followedBy(Resources.formatUsageLimitStoppedSaying(line, String(result.error)));
  }

  private resetsAtOf(limit: UsageLimit): string | null {
    const held = this.usedUp()?.usedUpUntil ?? null;
    return Object.isNull(this.pool) ? limit.resetsAt ?? held : held;
  }

  private fullOf(limit: UsageLimit | null): FullAccounts | null {
    const providerId = this.provenance.providerId;
    return !Object.isNull(this.allOut) || Object.isNull(limit) || Object.isNull(this.account) || Object.isNull(providerId) ? this.fullAccounts
      : FullAccounts.of(new Map([[new LimitedAccount(providerId, this.pool).key, this.account]]), null, this.resetsAtOf(limit), new Date());
  }

  private static resetOf(resetsAt: string): TimedText {
    const time = Resources.formatSustainResetTime(resetsAt, new Date());
    return TimedText.endingWith(Resources.formatUsageLimitResets(time), time, resetsAt);
  }

  private failurePayload(result: TurnResult, failure: TimedText): JsonObject | null {
    const usage = this.usedUp();
    const stopped = !Object.isNull(result.limit) && !Object.isNull(this.account);
    const full = this.fullOf(result.limit);
    const fresh = this.offersNewSession();
    const action = fresh ? ReplyAction.NewSession : result.action;
    const payload: JsonObject = {
      ...(Object.isNull(action) ? {} : { [ProtocolResources.actionField]: action }),
      ...(fresh || result.isSessionUnopened ? { [ProtocolResources.nativeSessionIdField]: this.failedSessionOf(result) } : {}),
      ...(Object.isUndefined(usage) ? {} : { [ProtocolResources.usedUpField]: true, [ProtocolResources.usedUpUntilField]: usage.usedUpUntil }),
      ...(stopped ? { [Resources.sustainStoppedField]: true } : {}),
      ...(Object.isNull(full) ? {} : { [Resources.accountsFullField]: full.toJson() }),
      ...(failure.times.length === 0 ? {} : { [ProtocolResources.timesField]: failure.times.map(t => t.toJson()) })
    };
    return Object.keys(payload).length === 0 ? null : payload;
  }

  private async notePlanAfterFailureAsync(): Promise<void> {
    if (!Object.isUndefined(this.usedUp()))
      await this.restateFailureAsync();
  }

  private async restateFailureAsync(): Promise<void> {
    const error = this.message.details.findLast(t => t.kind === DetailKind.Error);
    if (Object.isNull(this.failedTurn) || Object.isUndefined(error))
      return;
    const failure = this.failureText(this.failedTurn);
    const payload = this.failurePayload(this.failedTurn, failure);
    if (failure.text === error.text && JSON.stringify(payload) === JSON.stringify(error.payload))
      return;
    await this.replaceDetailAsync(error, new TurnDetail(error.kind, failure.text, payload, null));
  }

  private async notePlanFromAnswerAsync(): Promise<void> {
    if (!this.provenance.requested.planFirst || !Object.isNullOrUndefined(ReplyPlan.ofDetails(this.message.details)?.text))
      return;
    const answer = this.message.details.findLast(t => t.kind === DetailKind.Text && Object.isNull(t.parentSequence));
    const plan = new ReplyPlan([], null, answer?.text ?? null);
    if (!Object.isNull(plan.title))
      await this.appendDetailAsync(DetailKind.Plan, plan.title, plan.toJson());
  }

  private failOnErrorAsync(error: unknown): Promise<void> {
    const text = ReplyRun.describe(error);
    return this.failAsync(DatabaseDamage.isDamage(error) ? text : Resources.formatTurnFailed(text), Resources.formatFailureKind(error), DatabaseDamage.payloadOf(error));
  }

  private async failAsync(text: string, kind: string, payload: JsonValue = null): Promise<void> {
    this.log?.write(Resources.formatReplyFailed(this.provenance.requested.kind, this.provenance.providerId, kind));
    await this.untilNotedAsync();
    const now = ReplyRun.now();
    const error = new MessageDetail(this.message.details.length, DetailKind.Error, text, payload, now, null, [], [], ReplyRun.endOf(DetailKind.Error, payload));
    const change = this.shown.note(t => t.withDetail(error).withStatus(MessageStatus.Failed, now));
    this.message = change.apply(this.message);
    await this.saveAsync(this.message, false);
    this.publishStep(EventName.DetailAppended, error, change, false);
    this.events.publish(new Event(EventName.MessageUpdated, this.shown.show(change, true).toJson()));
  }

  private async hasLeftAsync(): Promise<boolean> {
    if (Object.isNull(this.chats) || Object.isNull(this.message.teammateId))
      return false;
    return Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(this.message.chatId, this.message.teammateId)));
  }

  private async startTaskAsync(start: TaskStart, at: number): Promise<void> {
    if (await this.hasLeftAsync() || this.finished && !await this.isStoredAsync()) {
      if (this.runningTasks.get(start.taskId) === start)
        this.runningTasks.delete(start.taskId);
      void this.stopTaskAsync(start).catch(() => undefined);
      if (this.finished) {
        this.stopsHelpers = true;
        await this.settleAsync();
      }
      return;
    }
    this.windows.start(`${Resources.taskWindowPrefix}${start.taskId}`, at);
    if (start.hasOwnStop && !Object.isNull(this.tasks))
      await this.tasks.startAsync(this.message.chatId, this.message.id, this.provenance.requested.kind, this.describedStartOf(start), this.message.teammateId);
  }

  private async saveMemberSessionAsync(): Promise<void> {
    if (Object.isNull(this.chats) || Object.isNull(this.message.teammateId) || Object.isNull(this.provenance.nativeSessionId))
      return;
    const first = Object.isNull(this.chain) || this.chain === this.message.id ? null : await this.messages.findAsync(this.chain);
    const opened = Object.isNull(first) ? this.message : first;
    if (await ParticipantContext.isLeftByResetAsync(this.messages, opened))
      return;
    const params = new ChatMemberParams(this.message.chatId, this.message.teammateId);
    const current = await this.chats.findMemberAsync(params);
    if (Object.isUndefined(this.memberBefore))
      this.memberBefore = current;
    if (current?.nativeSessionId !== this.provenance.nativeSessionId || current.resumedNativeSession !== this.provenance.resumedNativeSession
      || current.sessionProviderId !== this.provenance.providerId || !Object.isNull(current.forkedSession) && Object.isNull(current.forkedSession.resumeAt))
      await this.chats.setMemberSessionAsync(params, this.provenance.nativeSessionId, this.provenance.resumedNativeSession, this.provenance.providerId);
    if (await ParticipantContext.isResetSinceAsync(this.messages, opened))
      await this.chats.forgetMemberSessionsAsync(params);
  }

  private async restoreMemberSessionAsync(started: string | null): Promise<void> {
    const before = this.memberBefore;
    if (Object.isNull(this.chats) || Object.isNullOrUndefined(before))
      return;
    await this.chats.restoreMemberSessionAsync(started, before);
  }

  private async awaitDecisionAsync(approval: Approval, signal: AbortSignal | undefined): Promise<ApprovalDecideParams> {
    if (!Object.isNull(this.gated) && !this.itemOf(ModeGatePath.ApprovalDecision, this.gated, this.helperApprovals.get(approval.id) ?? null).planning)
      this.askedOutsidePlan.add(approval.id);
    try {
      return await this.waitForAnswerAsync(approval, signal);
    }
    finally {
      this.askedOutsidePlan.delete(approval.id);
    }
  }

  private async waitForAnswerAsync(approval: Approval, signal: AbortSignal | undefined): Promise<ApprovalDecideParams> {
    if (!this.run.isOpen || this.run.isCancelled)
      return this.run.awaitDecision(approval.id);
    const decision = this.run.awaitDecision(approval.id);
    void decision.catch(ReplyRun.ignore);
    try {
      await this.approvals.insertAsync(approval);
    }
    catch (error) {
      this.run.withdraw(approval.id);
      throw error;
    }
    if (!this.run.hasDecision(approval.id) || signal?.aborted === true) {
      this.run.withdraw(approval.id);
      await this.approvals.updateAsync(this.cancelledApproval(approval, ReplyRun.now(), signal));
      return await decision;
    }
    if (this.isTurnOpen) {
      this.noteWork();
      await this.updateStatusAsync(MessageStatus.AwaitingApproval, null);
    }
    this.events.publish(new Event(EventName.ApprovalCreated, approval.toJson()));
    await this.allowByModeAsync(approval.id);
    let waiting = decision;
    for (;;) {
      const decided = await this.takeDecisionAsync(approval, waiting, signal);
      const allowed = this.allowedByMode.get(approval.id);
      this.allowedByMode.delete(approval.id);
      if (Object.isUndefined(allowed))
        return await this.checkDecisionAsync(approval, decided);
      const isAllowed = await this.isAllowedByModeAsync();
      if (!this.run.isOpen || this.run.isCancelled)
        return await this.refuseDecisionAsync(approval, Resources.formatApprovalWithdrawn(approval.id), false, ApprovalRefusal.Stopped);
      if (isAllowed) {
        await this.requireWantedAsync(approval, signal);
        this.events.publish(new Event(EventName.ApprovalUpdated, allowed.toJson()));
        return decided;
      }
      waiting = this.run.awaitDecision(approval.id);
      void waiting.catch(ReplyRun.ignore);
      await this.approvals.updateAsync(approval);
      if (this.isTurnOpen && this.run.isAwaitingDecision)
        await this.updateStatusAsync(MessageStatus.AwaitingApproval, null);
      await this.allowByModeAsync(approval.id);
    }
  }

  private static ignore(): void {
  }

  private async requireWantedAsync(approval: Approval, signal: AbortSignal | undefined): Promise<void> {
    if (signal?.aborted !== true)
      return;
    const cancelled = this.cancelledApproval(approval, ReplyRun.now(), signal);
    await this.approvals.updateAsync(cancelled);
    this.events.publish(new Event(EventName.ApprovalUpdated, cancelled.toJson()));
    throw new ServiceException(ErrorCode.Conflict, Resources.formatApprovalWithdrawn(approval.id), [approval.id]);
  }

  private async takeDecisionAsync(approval: Approval, decision: Promise<ApprovalDecideParams>, signal: AbortSignal | undefined): Promise<ApprovalDecideParams> {
    const withdrawals: Promise<void>[] = [];
    const withdraw = (): void => {
      withdrawals.push(this.withdrawAsync(approval, signal));
    };
    if (signal?.aborted ?? false)
      withdraw();
    else
      signal?.addEventListener(Resources.abortEvent, withdraw, { once: true });
    let decided: ApprovalDecideParams;
    try {
      decided = await decision;
    }
    catch (error) {
      if (this.isTurnOpen && !this.run.isAwaitingDecision && this.message.status === MessageStatus.AwaitingApproval)
        await this.updateStatusAsync(MessageStatus.Running, null);
      throw error;
    }
    finally {
      signal?.removeEventListener(Resources.abortEvent, withdraw);
      await Promise.all(withdrawals);
    }
    if (this.isTurnOpen && !this.run.isAwaitingDecision)
      await this.updateStatusAsync(MessageStatus.Running, null);
    return decided;
  }

  private async checkDecisionAsync(approval: Approval, decided: ApprovalDecideParams): Promise<ApprovalDecideParams> {
    if (!ReplyRun.grants(approval, decided))
      return decided;
    const verdict = await this.decisionVerdictAsync(approval);
    if (!Object.isNull(verdict.refusal))
      return await this.refuseDecisionAsync(approval, verdict.refusal, verdict.stops, verdict.refusalReason);
    if (this.run.isCancelled)
      return await this.refuseDecisionAsync(approval, Resources.formatApprovalWithdrawn(approval.id), false, ApprovalRefusal.Stopped);
    return decided;
  }

  public static readsWith(payload: JsonValue, reads: readonly string[]): boolean {
    const { served } = PermissionPayload.fromJson(payload);
    return !Object.isNull(served) && reads.includes(served.tool);
  }

  private static isRefusedReading(approval: Approval, reads: readonly string[]): boolean {
    return approval.kind === ApprovalKind.Permission && approval.nativeKind !== Resources.gitHubAccountAction && !ReplyRun.readsWith(approval.payload, reads);
  }

  private static offersGrant(approval: Approval): boolean {
    return approval.kind !== ApprovalKind.Question && approval.options.some(t => t.outcome === ApprovalOutcome.Approved);
  }

  private static grants(approval: Approval, decided: ApprovalDecideParams): boolean {
    return approval.kind !== ApprovalKind.Question && approval.options.some(t => t.id === decided.optionId && t.outcome === ApprovalOutcome.Approved);
  }

  private async refuseDecisionAsync(approval: Approval, refusal: string, stops: boolean, reason: ApprovalRefusal): Promise<ApprovalDecideParams> {
    const denial = approval.options.find(t => t.outcome === ApprovalOutcome.Denied);
    const effective = approval.withRefusal(denial?.id ?? null, ReplyRun.now(), reason);
    await this.approvals.updateAsync(effective);
    this.events.publish(new Event(EventName.ApprovalUpdated, effective.toJson()));
    if (stops)
      this.stopRefused(refusal);
    if (Object.isUndefined(denial))
      throw new ServiceException(ErrorCode.Conflict, refusal, [approval.id]);
    return new ApprovalDecideParams(approval.id, denial.id);
  }

  private async passAsync(item: ModeGateItem): Promise<string | null> {
    this.gated = item;
    return Object.isNull(this.gate) ? null : (await ReplyRun.settledAsync(this.gate, item)).refusal;
  }

  private static async settledAsync(gate: ModeGate, item: ModeGateItem): Promise<ModeGateVerdict> {
    for (;;) {
      const verdict = await gate.verdictAsync(item);
      if (gate.generationOf(item) === verdict.generation)
        return verdict;
    }
  }

  private async refuseAsync(refusal: string): Promise<void> {
    await this.appendDetailAsync(DetailKind.Note, refusal, null);
    await this.updateStatusAsync(MessageStatus.Cancelled, ReplyRun.now());
    this.finished = true;
    this.run.close();
  }

  private cancelledApproval(approval: Approval, now: string, signal?: AbortSignal): Approval {
    if (this.run.isCancelled)
      return approval.withRefusal(null, now, ApprovalRefusal.Stopped);
    if (signal?.aborted && !this.run.signal.aborted) {
      if (approval.kind !== ApprovalKind.Permission || approval.nativeKind === Resources.sendMessageAction || signal.reason === ApprovalRefusal.Withdrawn)
        return approval.withRefusal(null, now, ApprovalRefusal.Withdrawn);
      if (signal.reason === ApprovalRefusal.Expired)
        return approval.withRefusal(null, now, ApprovalRefusal.Expired);
    }
    return approval.withCancellation(now);
  }

  private async withdrawAsync(approval: Approval, signal: AbortSignal | undefined): Promise<void> {
    if (!this.run.withdraw(approval.id))
      return;
    const cancelled = this.cancelledApproval(approval, ReplyRun.now(), signal);
    await this.approvals.updateAsync(cancelled);
    this.events.publish(new Event(EventName.ApprovalUpdated, cancelled.toJson()));
    if (this.isTurnOpen && !this.run.isAwaitingDecision)
      await this.updateStatusAsync(MessageStatus.Running, null);
  }

  public get isTurnOpen(): boolean {
    return !this.finished && Object.isNull(this.message.endedAt);
  }

  private async endAsync(): Promise<void> {
    await this.toolCalls;
    this.finished = true;
    this.steerTo = null;
    this.heldFor = null;
    if (this.hasWork())
      this.run.keepOpen(() => this.stopSubAgentsAsync(), () => this.hasHelpers());
    this.run.close();
    if (this.run.isStoppedAfterTurn)
      await this.stopSubAgentsAsync().catch((error: unknown) => this.logNotStopped(error));
    if (!this.run.isOpen)
      await this.cancelPendingApprovalsAsync();
  }

  private logNotStopped(error: unknown): void {
    this.log?.write(Resources.formatAgentNotStopped(Resources.formatFailureKind(error)));
  }

  private stopTaskAsync(task: TaskStart): Promise<void> {
    const asked = this.taskStops.get(task);
    if (!Object.isUndefined(asked))
      return asked;
    const stop = this.askToStopAsync(task);
    this.taskStops.set(task, stop);
    void stop.catch(() => this.taskStops.delete(task));
    return stop;
  }

  private async askToStopAsync(task: TaskStart): Promise<void> {
    this.stoppedTasks.add(task.taskId);
    try {
      await task.stop();
    }
    catch (error) {
      this.stoppedTasks.delete(task.taskId);
      throw error;
    }
  }

  private async stopSubAgentsAsync(): Promise<void> {
    this.stopsHelpers = true;
    const refusals: unknown[] = [];
    const stops = Promise.all([...this.runningTasks.values()].filter(t => !Object.isNull(t.subAgentId) && !this.taskStops.has(t))
      .map(t => this.stopTaskAsync(t).catch((error: unknown) => refusals.push(error))));
    try {
      await this.cancelPendingApprovalsAsync();
    }
    finally {
      await this.followAfterTurnAsync(() => Promise.resolve()).finally(() => stops);
    }
    if (refusals.length > 0)
      throw new ServiceException(ErrorCode.ProviderError, Resources.formatBackgroundTaskStopFailed(ReplyRun.describe(refusals[0])), [this.message.id]);
  }

  private hasWork(): boolean {
    return this.runningTasks.size > 0 || this.hasHelpers();
  }

  private hasHelpers(): boolean {
    return [...this.runningTasks.values()].some(t => !Object.isNull(t.subAgentId))
      || [...this.helperReports].some(([id, report]) => ReplyRun.isRunning(report.payload) && this.statusOfRunning(id) === SubAgentStatus.Running);
  }

  private statusOfRunning(id: string): SubAgentStatus {
    return this.stopsHelpers && !this.isOwned(id) ? SubAgentStatus.Stopped : SubAgentStatus.Running;
  }

  private isOwned(id: string): boolean {
    const owners = new Set<string>();
    for (let owner: string | null = id; !Object.isNull(owner) && !owners.has(owner); owner = this.helperReports.get(owner)?.parentItemId ?? null)
      owners.add(owner);
    return [...this.runningTasks.values()].some(t => !Object.isNull(t.subAgentId) && owners.has(t.subAgentId));
  }

  private rowOf(report: TurnDetail): TurnDetail {
    return report.kind === DetailKind.SubAgent && !Object.isNull(report.providerItemId) && ReplyRun.isRunning(report.payload)
      ? ReplyRun.withStatus(report, this.statusOfRunning(report.providerItemId)) : report;
  }

  private noteReport(reported: TurnDetail): TurnDetail {
    const id = reported.providerItemId;
    if (reported.kind !== DetailKind.SubAgent || Object.isNull(id))
      return reported;
    const last = this.helperReports.get(id);
    const ended = Object.isUndefined(last) ? null : ReplyRun.statusOf(last.payload);
    const report = this.finished && ReplyRun.isRunning(reported.payload) && !Object.isNull(ended) && ended !== SubAgentStatus.Running
      ? ReplyRun.withStatus(reported, ended) : reported;
    this.helperReports.set(id, report);
    return report;
  }

  private unsettledHelper(): TurnDetail | undefined {
    return [...this.helperReports].find(([id, report]) => !this.queuedEnds.has(id)
      && this.savedHelpers.get(id) !== ReplyRun.statusOf(this.rowOf(report).payload))?.[1];
  }

  private settleAsync(): Promise<void> {
    return this.followAfterTurnAsync(() => Promise.resolve()).catch((error: unknown) => this.logNotStopped(error));
  }

  private async settleHelpersAsync(): Promise<void> {
    for (let report = this.unsettledHelper(); !Object.isUndefined(report) && await this.isStoredAsync(); report = this.unsettledHelper())
      await this.noteDetailAsync(this.rowOf(report), false);
  }

  private async releaseIfDoneAsync(): Promise<void> {
    if (!this.finished || !this.run.isOpen || this.following > 0 || this.hasWork())
      return;
    this.run.release();
    await this.cancelPendingApprovalsAsync();
  }

  private async cancelPendingApprovalsAsync(): Promise<void> {
    const now = ReplyRun.now();
    for (const approval of (await this.approvals.listPendingAsync(this.message.id)).filter(t => this.run.isCancelled || Object.isNull(ReplyRun.replyToOf(t)))) {
      const cancelled = this.cancelledApproval(approval, now);
      if (await this.approvals.updatePendingAsync(cancelled))
        this.events.publish(new Event(EventName.ApprovalUpdated, cancelled.toJson()));
    }
  }

  private ownsRunningTask(subAgentId: string): boolean {
    const prefix = `${subAgentId}${Resources.subAgentItemSeparator}`;
    return [...this.runningTasks.values()].some(t => t.subAgentId === subAgentId || t.taskId.startsWith(prefix));
  }

  private follows(detail: TurnDetail): boolean {
    const parent = detail.parentItemId;
    if (detail.kind === DetailKind.SubAgent)
      return [detail.providerItemId, parent].some(t => !Object.isNull(t) && (this.helperReports.has(t) || this.ownsRunningTask(t)));
    const report = Object.isNull(parent) ? undefined : this.helperReports.get(parent);
    return !Object.isNull(parent) && (this.ownsRunningTask(parent) || !Object.isUndefined(report) && ReplyRun.isRunning(this.rowOf(report).payload));
  }

  private async isStoredAsync(): Promise<boolean> {
    if (await this.messages.isSavedAsync(this.message))
      return true;
    let read: Message;
    let stored: Message | null;
    do {
      read = this.message;
      stored = await this.messages.findAsync(read.id);
    } while (!Object.isNull(stored) && this.message !== read);
    if (Object.isNull(stored)) {
      this.helperReports.clear();
      return false;
    }
    this.message = stored;
    this.shown.renew(stored);
    const sequences = new Set(stored.details.map(t => t.sequence));
    for (const [id, row] of this.detailsByItem)
      if (!sequences.has(row.sequence))
        this.detailsByItem.delete(id);
    return true;
  }

  private async noteDetailAsync(reported: TurnDetail, isStreamed: boolean): Promise<void> {
    if (this.isAnswerCall(reported))
      return;
    await this.untilNotedAsync();
    if (reported.kind === DetailKind.SubAgent && !Object.isNull(reported.providerItemId))
      this.savedHelpers.delete(reported.providerItemId);
    this.windows.note(reported, Date.now());
    if (this.runningTools.note(reported))
      this.toolStarted?.();
    const id = reported.providerItemId;
    const known = Object.isNull(id) ? undefined : this.detailsByItem.get(id);
    const prepared = this.stampScratch(this.storeImage(reported, known?.sequence ?? this.message.details.length));
    if (!Object.isNull(id))
      this.reportedByItem.set(id, prepared);
    const moved = this.noteDenial(prepared) ? this.passOnDeniedRecords() : [];
    if (moved.length > 0)
      await this.storeMovedAsync(moved);
    const detail = this.withMarkOf(this.withRecordOf(prepared, known?.sequence ?? this.message.details.length));
    if (detail.kind !== DetailKind.Reasoning)
      this.thinkingReported = false;
    if (!Object.isUndefined(known)) {
      if (!moved.includes(prepared))
        await this.replaceDetailAsync(known, detail, isStreamed);
    }
    else {
      const parent = Object.isNull(detail.parentItemId) ? undefined : this.detailsByItem.get(detail.parentItemId);
      await this.appendDetailAsync(detail.kind, detail.text, detail.payload, parent?.sequence ?? null, id, isStreamed);
    }
    if (detail.kind === DetailKind.Command)
      this.writes?.note(detail.payload);
    if (detail.kind === DetailKind.SubAgent && !Object.isNull(id))
      this.savedHelpers.set(id, ReplyRun.statusOf(detail.payload));
    await this.notePlanApprovedAsync(detail);
  }

  private isAnswerCall(detail: TurnDetail): boolean {
    const payload = ReplyRun.isJsonObject(detail.payload) ? detail.payload : {};
    const ids = [detail.providerItemId, payload[ProtocolResources.toolUseIdField]].filter(t => Object.isString(t));
    if (payload[ProtocolResources.servedToolField] === Resources.answerPersonTool)
      for (const id of ids)
        this.answerCalls.add(id);
    else if (!ids.some(t => this.answerCalls.has(t)))
      return false;
    return true;
  }

  private async onToolCalledAsync(record: ToolCallRecord): Promise<void> {
    const step = [...this.reportedByItem].find(([id, t]) => !this.recordsByItem.has(id) && !this.isDenied(id, t.payload)
      && ReplyRun.isCallOf(record, t));
    const stored = Object.isUndefined(step) ? undefined : this.detailsByItem.get(step[0]);
    if (Object.isUndefined(step) || Object.isUndefined(stored)) {
      this.unpairedRecords.push(record);
      return;
    }
    const [id, reported] = step;
    this.pair(id, record, stored.sequence);
    const detail = this.withRecordOf(new TurnDetail(reported.kind, reported.text, reported.payload, id, null, reported.typed), stored.sequence);
    await this.replaceDetailAsync(stored, this.withMarkOf(detail));
  }

  private noteDenial(detail: TurnDetail): boolean {
    const payload = detail.payload;
    if (!ReplyRun.isJsonObject(payload) || payload[ProtocolResources.deniedField] !== true)
      return false;
    for (const call of [detail.providerItemId, payload[ProtocolResources.toolUseIdField]])
      if (Object.isString(call))
        this.deniedCalls.add(call);
    return true;
  }

  private isDenied(id: string, payload: JsonValue): boolean {
    const toolUseId = ReplyRun.isJsonObject(payload) ? payload[ProtocolResources.toolUseIdField] : undefined;
    return this.deniedCalls.has(id) || Object.isString(toolUseId) && this.deniedCalls.has(toolUseId);
  }

  private passOnDeniedRecords(): readonly TurnDetail[] {
    const moved: TurnDetail[] = [];
    const steps = [...this.reportedByItem];
    for (const [index, [id, reported]] of steps.entries()) {
      let carried = this.recordsByItem.get(id);
      if (Object.isUndefined(carried) || !this.isDenied(id, reported.payload))
        continue;
      this.recordsByItem.delete(id);
      this.secretsByItem.delete(id);
      moved.push(reported);
      for (const [next, step] of steps.slice(index + 1)) {
        if (Object.isUndefined(carried) || this.isDenied(next, step.payload) || !ReplyRun.isCallOf(carried, step))
          continue;
        const held = this.recordsByItem.get(next);
        this.hold(next, carried);
        moved.push(step);
        carried = held;
      }
      if (!Object.isUndefined(carried))
        this.unpairedRecords.unshift(carried);
    }
    return moved;
  }

  private async storeMovedAsync(moved: readonly TurnDetail[]): Promise<void> {
    for (const [id, stored] of [...this.detailsByItem]) {
      const reported = this.reportedByItem.get(id);
      if (!Object.isUndefined(reported) && moved.includes(reported))
        await this.replaceDetailAsync(stored, this.withMarkOf(this.withRecordOf(reported, stored.sequence)));
    }
  }

  private async notePlanApprovedAsync(detail: TurnDetail): Promise<void> {
    const chats = this.chats;
    if (detail.kind !== DetailKind.Plan || !Object.isNull(detail.parentItemId) || Object.isNull(chats)
      || !this.provenance.requested.planFirst && !this.returnedToPlan
      || (await chats.findAsync(this.message.chatId))?.plansFirst(this.message.teammateId) !== true)
      return;
    let approved: boolean;
    try {
      approved = ReplyPlan.fromJson(detail.payload).approved;
    }
    catch {
      return;
    }
    if (!approved)
      return;
    await chats.approvePlanAsync(this.message.chatId, this.message.teammateId, undefined, () => !this.plansAgain(null));
    this.events.publish(new Event(EventName.StateInvalidated, null));
  }

  private get isClosedToMoves(): boolean {
    return this.finished || this.run.isCancelled;
  }

  private claim(toolUseId: string): MovableCommand | undefined {
    const command = this.isClosedToMoves ? undefined : this.movableCommands.get(toolUseId);
    if (!Object.isUndefined(command)) {
      this.movableCommands.delete(toolUseId);
      this.movingCommands.add(toolUseId);
      this.markMovable(toolUseId);
    }
    return command;
  }

  private async moveAsync(command: MovableCommand): Promise<boolean> {
    let isMoved: boolean;
    try {
      isMoved = await command.move();
    }
    catch (error) {
      this.movingCommands.delete(command.toolUseId);
      if (!this.settledCommands.delete(command.toolUseId))
        this.onCommandMovable(command);
      throw error;
    }
    this.movingCommands.delete(command.toolUseId);
    this.settledCommands.delete(command.toolUseId);
    if (isMoved)
      this.movedCommands.add(command.toolUseId);
    return isMoved;
  }

  private async recordMoveAsync(command: MovableCommand, by: string | null): Promise<boolean> {
    const text = Resources.formatCommandMoved(by);
    const payload = { source: Resources.commandMovedSource, [ProtocolResources.movedToolUseIdField]: command.toolUseId, [ProtocolResources.byNameField]: by };
    try {
      await this.appendAnyTimeAsync(text, payload);
      return true;
    }
    catch (error) {
      this.log?.write(Resources.formatCommandMoveNotRecorded(this.message.chatId, Resources.formatFailureKind(error)));
      return false;
    }
  }

  private async recordTaskEndAsync(start: TaskStart, reason: string): Promise<void> {
    try {
      await this.appendAnyTimeAsync(Resources.formatTaskEndedNote(start.description, start.command, reason), { source: Resources.taskEndedSource });
    }
    catch (error) {
      this.log?.write(Resources.formatTaskEndNotRecorded(this.message.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async appendAnyTimeAsync(text: string, payload: JsonObject): Promise<void> {
    if (!this.finished) {
      await this.appendNoteAsync(text, payload);
      return;
    }
    const appended = Promise.allSettled([this.followed]).then(() => this.appendLateAsync(text, payload));
    this.followed = appended;
    await appended;
  }

  private async appendLateAsync(text: string, payload: JsonObject): Promise<void> {
    const message = await this.messages.appendEndedAsync(this.message,
      new MessageDetail(this.message.details.length, DetailKind.Note, text, payload, ReplyRun.now(), null));
    if (Object.isNull(message))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(this.message.id), [this.message.chatId]);
    this.message = message;
    this.shown.renew(message);
    for (const detail of message.details.slice(-1))
      this.events.publish(new Event(EventName.DetailAppended, new DetailEventPayload(message.id, detail).toJson()));
  }

  private async appendNoteAsync(text: string, payload: JsonObject): Promise<void> {
    const before = this.noting;
    this.notes++;
    const noted = this.saveNoteAsync(before, text, payload);
    this.noting = Promise.allSettled([noted]);
    try {
      await noted;
    }
    finally {
      this.notes--;
    }
  }

  private async saveNoteAsync(before: Promise<unknown>, text: string, payload: JsonObject): Promise<void> {
    await before;
    const detail = new MessageDetail(this.message.details.length, DetailKind.Note, text, payload, ReplyRun.now(), null);
    if (!await this.messages.updateFoundAsync(this.message.withDetail(detail)))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(this.message.id), [this.message.chatId]);
    this.message = this.message.withDetail(detail);
    this.shown.show(this.shown.note(t => t.withDetail(detail)), true);
    this.events.publish(new Event(EventName.DetailAppended, new DetailEventPayload(this.message.id, detail).toJson()));
  }

  private async untilNotedAsync(): Promise<void> {
    while (this.notes > 0)
      await this.noting;
  }

  private commandStepOf(toolUseId: string): MessageDetail | undefined {
    return this.message.details.find(t => t.kind === DetailKind.Command && this.isStepOf(t, toolUseId));
  }

  private describedStartOf(start: TaskStart): TaskStart {
    if (!Object.isNull(start.description))
      return start;
    const payload = this.commandStepOf(start.commandId)?.payload;
    const title = ReplyRun.isJsonObject(payload) ? payload[ProtocolResources.titleField] : undefined;
    return !Object.isString(title) || String.isNullOrWhitespace(title) || MessageDetail.repeatsCommand(title, start.command) ? start
      : new TaskStart(start.taskId, start.command, start.stop, start.subAgentId, start.hasOwnStop, title.trim(), start.leftSince);
  }

  private commandNameOf(toolUseId: string): string {
    const step = this.commandStepOf(toolUseId);
    const line = Object.isUndefined(step) ? String.empty : step.text.split(Resources.lineSeparator, 1).join(String.empty).trim();
    return line.length > 0 ? line : toolUseId;
  }

  private markMovable(toolUseId: string): void {
    this.toolCalls = this.toolCalls.then(() => this.markMovableAsync(toolUseId)).catch((error: unknown) =>
      this.log?.write(Resources.formatMovableMarkNotKept(this.message.chatId, Resources.formatFailureKind(error))));
  }

  private async markMovableAsync(toolUseId: string): Promise<void> {
    if (this.finished)
      return;
    for (const step of this.message.details) {
      const payload = step.payload;
      if (step.kind !== DetailKind.Command || !ReplyRun.isJsonObject(payload) || !this.isStepOf(step, toolUseId))
        continue;
      const unmarked = Object.fromEntries(Object.entries(payload).filter(t => t[0] !== ProtocolResources.movableField));
      const itemId = this.detailsByItem.get(toolUseId)?.sequence === step.sequence ? toolUseId : null;
      const marked = this.withMarkOf(new TurnDetail(step.kind, step.text, unmarked, itemId));
      if (ReplyRun.isMarked(marked.payload) !== ReplyRun.isMarked(payload))
        await this.replaceDetailAsync(step, marked);
    }
  }

  private withMarkOf(detail: TurnDetail): TurnDetail {
    const payload = detail.payload;
    if (detail.kind !== DetailKind.Command || !ReplyRun.isJsonObject(payload) || !Object.isNull(ReplyRun.endOf(detail.kind, payload)))
      return detail;
    const callId = ReplyRun.namedCallOf(payload) ?? detail.providerItemId;
    if (Object.isNull(callId) || !this.movableCommands.has(callId))
      return detail;
    return new TurnDetail(detail.kind, detail.text, { ...payload, [ProtocolResources.movableField]: true }, detail.providerItemId, detail.parentItemId);
  }

  private static isMarked(payload: JsonValue): boolean {
    return ReplyRun.isJsonObject(payload) && payload[ProtocolResources.movableField] === true;
  }

  private async appendDetailAsync(kind: DetailKind, text: string, payload: JsonValue, parentSequence: number | null = null,
    itemId: string | null = null, isStreamed: boolean = false): Promise<MessageDetail> {
    await this.untilNotedAsync();
    const held = this.message;
    const detail = new MessageDetail(held.details.length, kind, text, payload, ReplyRun.now(), parentSequence, [], [], ReplyRun.endOf(kind, payload));
    this.message = held.withDetail(detail);
    if (!Object.isNull(itemId))
      this.detailsByItem.set(itemId, detail);
    const change = this.shown.note(t => t.withDetail(detail));
    if (!await this.saveStepAsync(held, isStreamed))
      return this.appendDetailAsync(kind, text, payload, parentSequence, itemId, isStreamed);
    this.publishStep(EventName.DetailAppended, detail, change, isStreamed);

    return detail;
  }

  private async noteMovedAsync(moved: MoveNote | null, sequence: number | null): Promise<void> {
    await this.untilNotedAsync();
    const early = Object.isNull(sequence) ? undefined : this.message.details.find(t => t.sequence === sequence);
    if (Object.isNull(moved)) {
      if (!Object.isUndefined(early))
        await this.updateAsync(message => message.withDetails(message.details.filter(t => t !== early)));
      return;
    }
    this.moved = moved;
    if (Object.isUndefined(early))
      this.movedAtSequence = (await this.appendDetailAsync(DetailKind.Note, moved.text, moved.toJson())).sequence;
    else {
      this.movedAtSequence = early.sequence;
      await this.replaceDetailAsync(early, new TurnDetail(DetailKind.Note, moved.text, moved.toJson(), null));
    }
  }

  private async noteMovedSessionAsync(isResumed: boolean): Promise<void> {
    const note = this.message.details.find(t => t.sequence === this.movedAtSequence);
    if (!Object.isNull(this.moved) && !Object.isUndefined(note))
      await this.replaceDetailAsync(note, new TurnDetail(DetailKind.Note, this.moved.text, this.moved.startedJson(isResumed, this.movedHandover), null));
  }

  private async replaceDetailAsync(previous: MessageDetail, detail: TurnDetail, isStreamed: boolean = false): Promise<void> {
    if (this.notes > 0)
      await this.untilNotedAsync();
    const replaced = new MessageDetail(previous.sequence, detail.kind, detail.text, detail.payload, previous.createdAt, previous.parentSequence, [], [],
      previous.endedAt ?? ReplyRun.endOf(detail.kind, detail.payload));
    const held = this.message;
    this.message = ShownReply.withReplaced(held, replaced);
    const change = this.shown.note(t => ShownReply.withReplaced(t, replaced));
    if (!Object.isNull(detail.providerItemId))
      this.detailsByItem.set(detail.providerItemId, replaced);
    if (!await this.saveStepAsync(held, isStreamed))
      return this.replaceDetailAsync(previous, detail, isStreamed);
    this.publishStep(EventName.DetailUpdated, replaced, change, isStreamed);
  }

  private publishStep(name: EventName, step: MessageDetail, change: ReplyChange, isStreamed: boolean): void {
    const shown = this.shown.show(change, !isStreamed).details.find(t => t.sequence === step.sequence);
    if (!Object.isUndefined(shown))
      this.events.publish(new Event(name, new DetailEventPayload(this.message.id, shown).toJson()));
  }

  private updateStatusAsync(status: MessageStatus, endedAt: string | null): Promise<void> {
    return this.updateAsync(t => this.begun(t).withStatus(status, endedAt));
  }

  private async updateProvenanceAsync(isStreamed: boolean): Promise<void> {
    if (this.notes > 0)
      await this.untilNotedAsync();
    const provenance = this.provenance;
    await this.updateAsync(t => t.withProvenance(provenance), isStreamed);
  }

  private begun(message: Message): Message {
    return Object.isNull(message.startedAt) && !Object.isNull(this.workedAt) ? message.withStart(this.workedAt) : message;
  }

  private async updateAsync(apply: (message: Message) => Message, isStreamed: boolean = false): Promise<void> {
    if (this.notes > 0)
      await this.untilNotedAsync();
    const change = this.shown.note(apply);
    this.message = apply(this.message);
    await this.saveAsync(this.message, isStreamed);
    this.events.publish(new Event(EventName.MessageUpdated, this.shown.show(change, !isStreamed).toJson()));
  }

  private async saveStepAsync(held: Message, isStreamed: boolean): Promise<boolean> {
    if (this.run.isHeld || !MessageFacts.isOpenStatus(held.status))
      return await this.messages.updateHeldAsync(this.message, held, isStreamed) || !await this.isStoredAsync();
    await this.saveAsync(this.message, isStreamed);
    return true;
  }

  private async saveAsync(message: Message, isStreamed: boolean): Promise<void> {
    if (isStreamed)
      await this.messages.updateStreamedAsync(message);
    else
      await this.messages.updateAsync(message);
  }

  private static withStatus(report: TurnDetail, status: SubAgentStatus): TurnDetail {
    return new TurnDetail(report.kind, report.text, SubAgent.fromJson(report.payload).with({ status }).toJson(), report.providerItemId, report.parentItemId,
      report.typed);
  }

  private static statusOf(payload: JsonValue): SubAgentStatus | null {
    try {
      return SubAgent.fromJson(payload).status;
    }
    catch {
      return null;
    }
  }

  private static isRunning(payload: JsonValue): boolean {
    return ReplyRun.statusOf(payload) === SubAgentStatus.Running;
  }

  private static describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private static endOf(kind: DetailKind, payload: JsonValue): string | null {
    if (!ReplyRun.isJsonObject(payload) || kind !== DetailKind.Command && !Object.isString(payload[ProtocolResources.servedToolField]))
      return null;
    const status = payload[ProtocolResources.statusField];
    const hasEnded = Object.isString(status) && !Resources.runningStepStatuses.includes(status) || Object.isBoolean(payload[ProtocolResources.isErrorField]);
    return hasEnded ? ReplyRun.now() : null;
  }

  private static now(): string {
    return new Date().toISOString();
  }
}
