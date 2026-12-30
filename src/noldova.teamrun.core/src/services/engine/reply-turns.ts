/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";

import type { JsonValue } from "@noldova/context.json";
import { type ChatMember, ChatMemberParams, DetailKind, Event, EventName, InstructionKey, type Message, MessageAuthor, MessageDetail, MessageStatus, PermissionDetail,
  PermissionDetailKind, PermissionPayload, PermissionRisk, type Provider, ProviderAbility, ProviderIdParams, type ProviderMode, ReplyPlan, type RequestedSettings,
  SenderEnvironment } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { FolderState } from "../../enums/folder-state.js";
import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import { SessionOpening } from "../../enums/session-opening.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { IReplyTurnsCallbacks } from "../../interfaces/i-reply-turns-callbacks.js";
import type { ITurnToolSessions } from "../../interfaces/i-turn-tool-sessions.js";
import { HandOffSender } from "../../models/hand-off-sender.js";
import type { LaunchServers } from "../../models/launch-servers.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { SessionReminder } from "../../models/session-reminder.js";
import type { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import type { TeammateCommand } from "../../models/teammate-command.js";
import type { TurnMemory } from "../../models/turn-memory.js";
import { TurnRequest } from "../../models/turn-request.js";
import type { TurnTools } from "../../models/turn-tools.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { ChildRuns } from "./child-runs.js";
import type { EngineServices } from "./engine-services.js";
import type { KeptSessions } from "./kept-sessions.js";
import type { McpToolCalls } from "./mcp-tool-calls.js";
import type { OwnCompactions } from "./own-compactions.js";
import { ParticipantContext } from "./participant-context.js";
import { PlanFirstGate } from "./plan-first-gate.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";
import type { ReplyRun } from "./reply-run.js";
import type { ReplySustain } from "./reply-sustain.js";
import type { SessionReminders } from "./session-reminders.js";
import type { StoppedCommands } from "./stopped-commands.js";
import type { TeammateHandOffs } from "./teammate-hand-offs.js";
import type { TurnMemories } from "./turn-memories.js";
import type { TurnState } from "./turn-state.js";

export class ReplyTurns {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly memories: TurnMemories;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly tools: ITurnToolSessions | null;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly replySustain: ReplySustain;
  private readonly keptSessions: KeptSessions;
  private readonly childRuns: ChildRuns;
  private readonly toolCalls: McpToolCalls;
  private readonly stoppedCommands: StoppedCommands;
  private readonly teammateHandOffs: TeammateHandOffs;
  private readonly wakes: ChatWakes;
  private readonly readCommand: () => Promise<TeammateCommand | null>;
  private readonly readIdleCompaction: () => boolean;
  private readonly ownCompactions: OwnCompactions;
  private readonly reminders: SessionReminders;
  private readonly adoptSender: IEngineCallbacks["adoptSender"];
  private readonly createRun: IEngineCallbacks["createRun"];
  private readonly extraFoldersOfAsync: IEngineCallbacks["extraFoldersOfAsync"];
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly sharedOfAsync: IEngineCallbacks["sharedOfAsync"];
  private readonly modeCeilingRefusalAsync: IEngineCallbacks["modeCeilingRefusalAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];
  private readonly track: IEngineCallbacks["track"];
  private readonly isIdleAsync: IEngineCallbacks["isIdleAsync"];
  private readonly runningTasksAsync: IEngineCallbacks["runningTasksAsync"];
  private readonly releaseAdopted: IReplyTurnsCallbacks["releaseAdopted"];
  private readonly waitAgainAsync: IReplyTurnsCallbacks["waitAgainAsync"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, turns: IReplyTurnsCallbacks, replySustain: ReplySustain,
    keptSessions: KeptSessions, childRuns: ChildRuns, toolCalls: McpToolCalls, stoppedCommands: StoppedCommands, teammateHandOffs: TeammateHandOffs,
    wakes: ChatWakes, readCommand: () => Promise<TeammateCommand | null>, readIdleCompaction: () => boolean, ownCompactions: OwnCompactions,
    reminders: SessionReminders) {
    this.context = services.context;
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.memories = services.memories;
    this.registry = services.registry;
    this.events = services.events;
    this.tools = services.tools;
    this.log = services.log;
    this.state = state;
    this.replySustain = replySustain;
    this.keptSessions = keptSessions;
    this.childRuns = childRuns;
    this.toolCalls = toolCalls;
    this.stoppedCommands = stoppedCommands;
    this.teammateHandOffs = teammateHandOffs;
    this.wakes = wakes;
    this.readCommand = readCommand;
    this.readIdleCompaction = readIdleCompaction;
    this.ownCompactions = ownCompactions;
    this.reminders = reminders;
    this.adoptSender = callbacks.adoptSender;
    this.createRun = callbacks.createRun;
    this.extraFoldersOfAsync = callbacks.extraFoldersOfAsync;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.sharedOfAsync = callbacks.sharedOfAsync;
    this.modeCeilingRefusalAsync = callbacks.modeCeilingRefusalAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.restrictionEpochOf = callbacks.restrictionEpochOf;
    this.track = callbacks.track;
    this.isIdleAsync = callbacks.isIdleAsync;
    this.runningTasksAsync = callbacks.runningTasksAsync;
    this.releaseAdopted = turns.releaseAdopted;
    this.waitAgainAsync = turns.waitAgainAsync;
  }

  public async runTurnAsync(item: ReplyWork, work: ReplyWork[], folder: WorkFolder, context: ParticipantContext): Promise<void> {
    const reply = item.message;
    let epoch = this.restrictionEpochOf(reply.chatId);
    await this.ownCompactions.settledAsync(reply.chatId, reply.teammateId, item.run.signal);
    const chat = await this.requireChatAsync(reply.chatId);
    const member = await this.chats.findMemberAsync(new ChatMemberParams(reply.chatId, String(reply.teammateId)));
    const asked = new Map<RequestedSettings, string | null>();
    const worksOn = await this.replySustain.worksOnOfAsync(item);
    const movedTo = await this.replySustain.movedOfAsync(item, member, context, async settings => {
      const refusal = await this.handOffRefusalAsync(item, this.createRun(item, folder, settings), settings);
      asked.set(settings, refusal);
      return Object.isNull(refusal);
    });
    const { sustained, handover, posted, noted, kept, keptPrompt } = movedTo;
    let requested = movedTo.requested;
    await this.replySustain.keepWorksOnAsync(item, worksOn, sustained?.entry ?? null, requested.model);
    const fork = member?.forkedSession ?? null;
    const matches = !Object.isNull(fork) && (fork.nativeSessionId === kept || fork.matches(requested.kind, String(item.provider?.id)));
    const resume = !Object.isNull(kept) ? kept : Object.isNull(item.continued) ? await this.replySustain.sessionOnAsync(member, item.provider) : null;
    const useFork = matches && resume === fork.nativeSessionId;
    const edits = await this.context.instructionEdits.readTextsAsync();
    const continued = Object.isNull(item.continued) ? null : await context.createContinuedAsync(item.continued);
    const fresh = await context.createAsync(item.continued ?? reply, item.trigger, null, null, item.handOffs);
    const freshPrompt = handover?.text ?? (Object.isNull(continued) ? fresh : fresh + Resources.transcriptSeparator + continued);
    const prompt = Object.isNull(resume) ? freshPrompt
      : keptPrompt ?? continued ?? await context.createAsync(reply, item.trigger, resume, useFork ? fork : null, item.handOffs, requested.kind);
    const command = await this.readCommand();
    const token = randomBytes(Resources.senderTokenBytes).toString("base64url");
    const environment = SenderEnvironment.of(token);
    const isWoken = ParticipantContext.isWoken(item.continued);
    const compacts = !isWoken && ParticipantContext.asksToCompact(item.trigger);
    const slashCommand = isWoken ? null : ParticipantContext.commandOf(item.trigger);
    let run = this.createRun(item, folder, requested, posted ?? item.message);
    let tools = await this.toolCalls.openToolsAsync(reply, run, token, folder, requested);
    this.state.turns.set(token, item);
    this.state.beginReply(item, run);
    try {
      const adapter = this.registry.get(requested.kind);
      let [servers, handOffRefusal] = await this.launchChecksAsync(item, folder, run, requested, asked.get(requested));
      const extras = await this.extraFoldersOfAsync(chat, folder.path);
      const awaited = !compacts && await this.isAwaitedAsync(reply);
      const memories = await this.memories.ofAsync(String(reply.teammateId), requested.kind);
      for (let seen = this.restrictionEpochOf(reply.chatId); seen !== epoch; seen = this.restrictionEpochOf(reply.chatId)) {
        epoch = seen;
        if (requested.planFirst || !await this.plansFirstAsync(reply.chatId, requested.kind, reply.teammateId))
          continue;
        this.toolCalls.closeTools(tools);
        requested = requested.withPlanFirst(true);
        run = this.createRun(item, folder, requested, posted ?? item.message);
        this.state.beginReply(item, run);
        tools = await this.toolCalls.openToolsAsync(reply, run, token, folder, requested);
        [servers, handOffRefusal] = await this.launchChecksAsync(item, folder, run, requested, undefined);
      }
      const descriptor = adapter.descriptor;
      const ownCompact = compacts && this.ownCompactions.compactsItself(requested.kind, null);
      const refusal = compacts && !ownCompact ? descriptor.reasonAgainst(ProviderAbility.Compact) : null;
      const moved = sustained?.note ?? null;
      if (!Object.isNull(handOffRefusal))
        await (item.run.isCancelled ? run.endStoppedAsync() : run.answerAsync(handOffRefusal, moved, noted));
      else if (!Object.isNull(refusal))
        await run.answerAsync(Resources.formatCompactRefused(descriptor.displayName, refusal), moved, noted);
      else if (compacts && Object.isNull(resume))
        await run.answerAsync(Resources.nothingToCompact, moved, noted);
      else if (ownCompact && !Object.isNull(item.provider) && !Object.isNull(resume)) {
        await run.takeAccountAsync();
        if (!await this.compactNowAsync(item, run, item.provider, requested, folder, resume, context,
          async (text, payload, keepAsync) => {
            await run.answerAsync(text, moved, noted, payload);
            await keepAsync();
          }))
          await run.endStoppedAsync();
      }
      else {
        const stopped = compacts || !Object.isNull(slashCommand) ? [] : this.stoppedCommands.of(reply.chatId, reply.teammateId);
        const hasLeft = !Object.isNullOrUndefined(member?.nativeSessionId) && member.nativeSessionId !== resume;
        const running = hasLeft && !compacts && Object.isNull(slashCommand) ? await this.runningCommandsAsync(reply, resume) : [];
        const told = (text: string): string => {
          const known = running.length === 0 ? text : `${Resources.formatRunningCommands(running)}${Resources.transcriptSeparator}${text}`;
          const asked = awaited ? `${known}${Resources.transcriptSeparator}${Resources.formatInstruction(InstructionKey.Awaited, edits)}` : known;
          return stopped.length === 0 ? asked : `${Resources.formatStoppedCommands(stopped, edits)}${Resources.transcriptSeparator}${asked}`;
        };
        const adopt = (sender: string): boolean => this.adoptSender(sender, token);
        run.guardLaunch(new PlanFirstGate(reply.chatId, reply.teammateId, requested, epoch, this.registry, this.restrictionEpochOf, this.plansFirstAsync,
          this.log), compacts ? null : (session, settings) => this.continuationAsync(item, folder, run, settings, session, environment, tools,
          extras, adopt));
        if (compacts)
          run.onCommandAlone();
        const request = this.requestOf(item, folder, requested, servers, command, edits, environment, tools, extras, memories, told(prompt), resume,
          adopt, signal => this.plannedServersAsync(item, folder, run, signal), told(freshPrompt), compacts,
          useFork ? fork.resumeAt : null, slashCommand);
        await run.executeAsync(adapter, request, servers.shared.notes, moved,
          this.replySustain.handoverNoteOf(told(freshPrompt), handover, item.provider), noted);
        if (run.isDispatched && (await this.messages.findAsync(reply.id))?.status === MessageStatus.Completed) {
          this.stoppedCommands.told(reply.chatId, reply.teammateId, stopped);
          await this.reminders.releaseAsync(reply.chatId, reply.teammateId);
        }
      }
    }
    finally {
      this.state.turns.delete(token);
      try {
        this.toolCalls.closeTools(tools);
      }
      finally {
        try {
          this.releaseAdopted(item);
          await this.noteRefusalAsync(item, run);
          const session = (await this.messages.findAsync(reply.id))?.provenance?.nativeSessionId;
          this.keptSessions.noteSession(reply.chatId, requested.kind, session);
          if (!Object.isNullOrUndefined(session) && (session !== resume || run.hasBegunAnew))
            this.log?.write(Resources.formatSessionBegan(reply.chatId, String(reply.teammateId), session, ReplyTurns.beganBecause(item, member, resume, useFork)));
          if (!compacts && !run.hasYielded)
            this.ownCompactions.afterTurn(reply, item.provider, requested, folder.path, context);
        }
        finally {
          await this.childRuns.forgetChildrenAsync(item);
        }
      }
    }
    if (run.hasYielded) {
      await this.waitAgainAsync(item, work);
      return;
    }
    await this.goOnAsync(item, run, work);
  }

  public async endWakeAsync(item: ReplyWork, run: ReplyRun, work: ReplyWork[]): Promise<void> {
    await this.noteRefusalAsync(item, run);
    await this.goOnAsync(item, run, work);
  }

  private async runningCommandsAsync(reply: Message, resume: string | null): Promise<readonly string[]> {
    const names: string[] = [];
    for (const task of (await this.runningTasksAsync(reply.chatId)).filter(t => Object.isNull(t.subAgentId))) {
      const owner = await this.messages.findAsync(task.messageId);
      if (owner?.teammateId === reply.teammateId && (Object.isNull(resume) || owner.provenance?.nativeSessionId !== resume))
        names.push(Resources.formatWakeName(task.description, task.command));
    }
    return names;
  }

  private async noteRefusalAsync(item: ReplyWork, run: ReplyRun): Promise<void> {
    await this.replySustain.noteLimitAsync(run);
    if (run.isSignInRefused && !Object.isNull(item.provider))
      this.track(item.message.chatId, this.noteSignInRefusedAsync(item.provider.id, run));
  }

  private async goOnAsync(item: ReplyWork, run: ReplyRun, work: ReplyWork[]): Promise<void> {
    try {
      const continuation = await this.replySustain.continueAfterLimitAsync(item, run);
      if (!Object.isNull(continuation))
        work.splice(work.indexOf(item) + 1, 0, continuation);
    }
    finally {
      await run.endHeldAsync();
    }
    await this.teammateHandOffs.handOffAsync(item, work);
    item.end();
  }

  private static beganBecause(item: ReplyWork, member: ChatMember | null, resume: string | null, isFork: boolean): string {
    if (!Object.isNull(resume))
      return isFork ? Resources.formatSessionForkBegan(resume) : Resources.formatSessionNotFound(resume);
    if (!Object.isNull(item.continued))
      return Resources.sessionUsageLimitReason;
    return Object.isNullOrUndefined(member?.nativeSessionId) ? Resources.sessionFirstReason : Resources.sessionProviderChangedReason;
  }

  private async noteSignInRefusedAsync(providerId: string, run: ReplyRun): Promise<void> {
    await this.providers.noteSignInRefusedAsync(new ProviderIdParams(providerId), () => !run.leftItsAccount);
  }

  public async openSessionAsync(item: ReplyWork, folder: WorkFolder, requested: RequestedSettings,
    reminder: SessionReminder): Promise<SessionOpening> {
    const reply = item.message;
    const adapter = this.registry.get(requested.kind);
    if (Object.isUndefined(adapter.openSessionAsync))
      return SessionOpening.Unsupported;
    const command = await this.readCommand();
    const edits = await this.context.instructionEdits.readTextsAsync();
    const token = randomBytes(Resources.senderTokenBytes).toString("base64url");
    const run = this.createRun(item, folder, requested);
    run.closeQuietly();
    const tools = await this.toolCalls.openToolsAsync(reply, run, token, folder, requested);
    const leaveScratch = await this.context.scratchActivity.enterAsync(reply.chatId, item.run.signal);
    let use: Disposable | null = null;
    try {
      const [servers, refusal] = await this.launchChecksAsync(item, folder, run, requested, null, [reminder.setByMessageId]);
      if (!Object.isNull(refusal))
        return SessionOpening.Refused;
      const extras = await this.extraFoldersOfAsync(await this.requireChatAsync(reply.chatId), folder.path);
      const memories = await this.memories.ofAsync(String(reply.teammateId), requested.kind);
      if (!await this.isIdleAsync(reply.chatId) || this.registry.uses.isHeld(requested.kind))
        return SessionOpening.Busy;
      use = this.registry.uses.use(requested.kind);
      const request = this.requestOf(item, folder, requested, servers, command, edits, SenderEnvironment.of(token), tools, extras, memories,
        Resources.reminderNote, reminder.sessionId);
      await adapter.openSessionAsync(request, reminder.reminder, run, item.run.signal);
      return SessionOpening.Opened;
    }
    finally {
      use?.[Symbol.dispose]();
      leaveScratch();
      this.toolCalls.closeTools(tools);
    }
  }

  public async continuationAsync(item: ReplyWork, folder: WorkFolder, run: ReplyRun, requested: RequestedSettings, session: string,
    environment: Readonly<Record<string, string>>, tools: TurnTools | null, extras: readonly string[], adopt: (token: string) => boolean): Promise<TurnRequest> {
    const command = await this.readCommand();
    const edits = await this.context.instructionEdits.readTextsAsync();
    const memories = await this.memories.ofAsync(String(item.message.teammateId), requested.kind);
    const servers = await this.serversAsync(item, folder, run, requested);
    await run.noteServersAsync(servers.shared.notes);
    return this.requestOf(item, folder, requested, servers, command, edits, environment, tools, extras, memories, Resources.continueAfterExit, session,
      adopt, signal => this.plannedServersAsync(item, folder, run, signal)).continueIn(session);
  }

  private requestOf(item: ReplyWork, folder: WorkFolder, requested: RequestedSettings, servers: LaunchServers, command: TeammateCommand | null,
    edits: ReadonlyMap<string, string>, environment: Readonly<Record<string, string>>, tools: TurnTools | null, extras: readonly string[],
    memories: TurnMemory | null, prompt: string, session: string | null, adopt?: (token: string) => boolean,
    select?: (signal: AbortSignal) => Promise<SharedMcpSelection>, freshPrompt: string | null = null, compacts: boolean = false,
    resumeAt: string | null = null, slashCommand: string | null = null): TurnRequest {
    const adapter = this.registry.get(requested.kind);
    const hasTools = !Object.isNull(this.tools) && adapter.takesTeamRunTools === true;
    const scratch = this.context.chatScratch.prepare(item.message.chatId);
    const instructionsOf = (withTools: boolean): string => ReplyTurns.instructionsOf(adapter, item, command, withTools, scratch, extras, edits);
    return new TurnRequest(servers.provider, folder.path, prompt, requested, session, Object.isNull(freshPrompt) ? [] : item.trigger.attachments,
      instructionsOf(hasTools), freshPrompt, { ...command?.environment, ...environment }, compacts, tools, servers.shared.servers, resumeAt,
      adopt, servers.shared.values, hasTools ? instructionsOf(false) : null, false, slashCommand, this.readIdleCompaction(), scratch, extras, memories,
      true, edits, select);
  }

  private static instructionsOf(adapter: IProviderAdapter, item: ReplyWork, command: TeammateCommand | null, withTools: boolean, scratch: string,
    extras: readonly string[], edits: ReadonlyMap<string, string>): string {
    return Resources.formatTeammateInstructions(item.instructions, command?.words ?? null, withTools,
      Object.isNullOrUndefined(adapter.backgroundSubAgentsNote) ? null : Resources.formatInstruction(adapter.backgroundSubAgentsNote, edits),
      scratch, extras, edits, adapter.descriptor.takesSteers, withTools && adapter.answersPersonByTool === true);
  }

  public async failIfUnableAsync(item: ReplyWork, folder: WorkFolder, state: FolderState, isAttached: boolean): Promise<void> {
    if (item.isEnded)
      return;
    const turnedOff = await this.replySustain.turnedOffAsync(item);
    const reason = !Object.isNull(turnedOff) ? Resources.formatProviderDisabled(turnedOff.label)
      : state === FolderState.Present ? null
        : state === FolderState.Missing
          ? isAttached ? Resources.formatAttachedFolderMissing(folder.path) : Resources.formatWorkFolderMissing(folder.path)
          : isAttached ? Resources.formatAttachedFolderUnreachable(folder.path) : Resources.formatWorkFolderUnreachable(folder.path);
    if (Object.isNull(reason) || item.isEnded || item.run.isCancelled)
      return;
    const now = new Date().toISOString();
    const note = new MessageDetail(item.message.details.length, DetailKind.Error, reason, null, now);
    const failed = item.message.withDetail(note).withStatus(MessageStatus.Failed, now);
    await this.messages.updateAsync(failed);
    this.events.publish(new Event(EventName.MessageUpdated, failed.toJson()));
    item.end();
  }

  private async compactNowAsync(item: ReplyWork, run: ReplyRun, provider: Provider, requested: RequestedSettings, folder: WorkFolder, session: string,
    context: ParticipantContext, answerAsync: (text: string, payload: JsonValue, keepAsync: () => Promise<void>) => Promise<void>): Promise<boolean> {
    const window = await this.messages.findWindowTokensAsync(provider.id, requested.model) ?? requested.contextWindow;
    return await this.ownCompactions.compactAsync(item.message, item.trigger.id, provider, requested, folder.path, session, window, context,
      item.run.signal, answerAsync, run.notice);
  }

  private async isAwaitedAsync(reply: Message): Promise<boolean> {
    try {
      return (await this.wakes.listAsync(ChatWakeState.Waiting)).some(t => t.kind === ChatWakeKind.Reply && !t.isQuiet && t.watchedIds.includes(reply.id));
    }
    catch (error) {
      this.log?.write(Resources.formatAwaitedReplyUnread(reply.id, Resources.formatFailureKind(error)));
      return false;
    }
  }

  private async launchChecksAsync(item: ReplyWork, folder: WorkFolder, run: ReplyRun, requested: RequestedSettings,
    known: string | null | undefined, ownerIds: readonly string[] = []): Promise<[LaunchServers, string | null]> {
    const reply = item.message;
    const ceilingRefusal = await this.modeCeilingRefusalAsync(reply, requested, ModeGatePath.TurnStart, ownerIds);
    const servers = await this.serversAsync(item, folder, run, requested, !Object.isNull(ceilingRefusal));
    return [servers, ceilingRefusal ?? (Object.isUndefined(known) ? await this.handOffRefusalAsync(item, run, requested) : known)];
  }

  private serversAsync(item: ReplyWork, folder: WorkFolder, run: ReplyRun, requested: RequestedSettings, refused: boolean = false): Promise<LaunchServers> {
    const readOnly = refused || ReadOnlyLaunch.isReadOnly(requested, this.registry.get(requested.kind));
    return ReadOnlyLaunch.serversAsync(readOnly, item.provider,
      provider => this.sharedOfAsync(provider, item.message.teammateId, folder.path, item.message.chatId, run, item.run.signal));
  }

  private plannedServersAsync(item: ReplyWork, folder: WorkFolder, run: ReplyRun, signal: AbortSignal): Promise<SharedMcpSelection> {
    const reply = item.message;
    return ReadOnlyLaunch.plannedServersAsync(run, null, signal, () =>
      this.sharedOfAsync(item.provider, reply.teammateId, folder.path, reply.chatId, run, AbortSignal.any([item.run.signal, signal])));
  }

  private async handOffRefusalAsync(item: ReplyWork, run: ReplyRun, requested: RequestedSettings): Promise<string | null> {
    const sender = this.raisedSenderOf(item, requested);
    if (Object.isNull(sender))
      return null;
    const commandLine = sender.commandLine;
    const name = ReplyTurns.handOffNameOf(item.message.teammateName, requested.kind);
    const to = this.modeOf(requested);
    const toName = ReplyTurns.modeNameOf(to, requested);
    const payload = new PermissionPayload(Resources.sendMessageModule, item.message.chatId, PermissionRisk.High, [
      new PermissionDetail(Resources.handOffFromLabel, PermissionDetailKind.Text,
        commandLine ? Resources.commandLineHandOffSide : Resources.formatHandOffSide(sender.name, sender.mode)),
      new PermissionDetail(Resources.handOffToLabel, PermissionDetailKind.Text, Resources.formatHandOffSide(name, toName))
    ]);
    const title = commandLine ? Resources.formatCommandLineModeRequest(name, toName) : Resources.formatHandOffModeRequest(name, toName);
    const ask = new PermissionAsk(Resources.handOffModeAction, title, payload.toJson(), false);
    if (await run.askBeforeTurnAsync(ask, item.run.signal) === PermissionAnswer.AllowedOnce)
      return null;
    return commandLine ? Resources.formatCommandLineModeNotAllowed(name, toName)
      : Resources.formatHandOffModeNotAllowed(name, toName, sender.name, sender.mode);
  }

  public raisesMode(item: ReplyWork, run: ReplyRun): boolean {
    return !Object.isNull(this.raisedSenderOf(item, run.requested, Object.isNull(this.modeOf(run.requested)) ? Resources.handOffUnrestrictedLevel : run.workLevel));
  }

  private raisedSenderOf(item: ReplyWork, requested: RequestedSettings, target: number = requested.planFirst ? Resources.handOffReadOnlyLevel
    : ModeLevels.of(this.modeOf(requested), Resources.handOffUnrestrictedLevel)): HandOffSender | null {
    const [sender] = this.sendersOf(item).toSorted((a, b) => a.level - b.level);
    return Object.isUndefined(sender) || target <= Math.max(sender.level, this.ranLevelOf(item)) ? null : sender;
  }

  private sendersOf(item: ReplyWork): HandOffSender[] {
    const senders: HandOffSender[] = [];
    for (const message of [item.trigger, ...item.handOffs, ...item.standsFor, ...item.sentBy])
      if (message.author === MessageAuthor.User && !Object.isNull(message.sender) && message.sender.commandLine)
        senders.push(new HandOffSender(message.sender.name, Resources.commandLineHandOffSide, Resources.handOffReadOnlyLevel, true));
      else if (message.author === MessageAuthor.Provider && !Object.isNull(message.provenance))
        senders.push(this.senderOf(ReplyTurns.handOffNameOf(message.teammateName, message.provenance.requested.kind), message.provenance.requested, message));
    if (item.hasUnknownSender)
      senders.push(new HandOffSender(Resources.handOffSenderUnknown, Resources.handOffSenderModeUnknown, Resources.handOffReadOnlyLevel));
    return senders;
  }

  private senderOf(name: string, requested: RequestedSettings, message: Message): HandOffSender {
    if (requested.planFirst && !ReplyTurns.approvesPlan(message))
      return new HandOffSender(name, Resources.handOffPlanningFirst, Resources.handOffReadOnlyLevel);
    const mode = this.modeOf(requested);
    return new HandOffSender(name, ReplyTurns.modeNameOf(mode, requested), ModeLevels.of(mode, Resources.handOffReadOnlyLevel));
  }

  private static handOffNameOf(name: string | null, kind: string): string {
    return Object.isNull(name) ? Resources.formatHandOffDefaultTeammate(kind) : name;
  }

  private static modeNameOf(mode: ProviderMode | null, requested: RequestedSettings): string {
    if (!Object.isNull(mode))
      return mode.name;
    return Object.isNull(requested.mode) ? Resources.handOffModeUnknown : Resources.formatHandOffModeUnlisted(requested.mode);
  }

  private static approvesPlan(message: Message): boolean {
    const plan = ReplyPlan.ofDetails(message.details);
    return !Object.isNull(plan) && plan.approved;
  }

  private ranLevelOf(item: ReplyWork): number {
    const provenance = Object.isNull(item.continued) ? null : item.continued.provenance;
    return Object.isNull(provenance) ? Resources.handOffNoLevel : ModeLevels.of(this.modeOf(provenance.requested), Resources.handOffUnrestrictedLevel);
  }

  private modeOf(requested: RequestedSettings): ProviderMode | null {
    if (!this.registry.has(requested.kind))
      return null;
    const adapter = this.registry.get(requested.kind);
    const id = requested.mode ?? adapter.defaultMode;
    return adapter.modes.find(t => t.id === id) ?? null;
  }
}
