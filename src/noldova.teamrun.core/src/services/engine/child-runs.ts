/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpath } from "node:fs/promises";
import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { AuthStatus, type BackgroundTask, BackgroundTaskStatus, type Chat, ChatIdParams, ChatMemberParams, type CommandStartParams, ErrorCode, type Message,
  PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk, type Provider, ProviderIdParams, type ProviderMode, RequestedSettings,
  Resources as ProtocolResources, type SubAgent, type SubAgentStartParams, type SubAgentStopParams, type SubAgentWaitParams, SubAgentWaitResult,
  type Teammate } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { ICommandStarter } from "../../interfaces/i-command-starter.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { ITaskListener } from "../../interfaces/i-task-listener.js";
import { ChatWake } from "../../models/chat-wake.js";
import { CommandAsk } from "../../models/command-ask.js";
import type { CommandExit } from "../../models/command-exit.js";
import { Guid } from "../../models/guid.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import { ReplyMode } from "../../models/reply-mode.js";
import { HandedTeammate } from "../../models/handed-teammate.js";
import { ModeCeiling } from "../../models/mode-ceiling.js";
import type { LeftWork } from "../../models/left-work.js";
import { ModeLevels } from "../../models/mode-levels.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import { TaskEnd } from "../../models/task-end.js";
import { TaskStart } from "../../models/task-start.js";
import { TurnRequest } from "../../models/turn-request.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { ProjectActivity } from "../projects/project-activity.js";
import { LeftTask } from "../tasks/left-task.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { ChatWakes } from "./chat-wakes.js";
import { CommandRun } from "./command-run.js";
import type { EngineServices } from "./engine-services.js";
import type { KeptSessions } from "./kept-sessions.js";
import { PlanFirstGate } from "./plan-first-gate.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";
import type { ReplyRun } from "./reply-run.js";
import type { StoppedCommands } from "./stopped-commands.js";
import { SubAgentRun } from "./sub-agent-run.js";
import type { TurnMemories } from "./turn-memories.js";
import type { TurnState } from "./turn-state.js";

export class ChildRuns {
  private readonly context: DatabaseContext;
  private readonly services: EngineServices;
  private readonly registry: ProviderKindRegistry;
  private readonly memories: TurnMemories;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly tasks: IBackgroundTasksService | null;
  private readonly commandStarter: ICommandStarter | null;
  private readonly keptSessions: KeptSessions;
  private readonly wakes: ChatWakes;
  private readonly stoppedCommands: StoppedCommands;
  private readonly subAgents: Map<string, SubAgentRun> = new Map();
  private readonly watched: Map<SubAgentRun, ReplyWork> = new Map();
  private readonly commands: Map<string, CommandRun> = new Map();
  private readonly startingCommands: Set<CommandRun> = new Set();
  private readonly writers: Map<string, Promise<void>> = new Map();
  private readonly currentRequestedAsync: IEngineCallbacks["currentRequestedAsync"];
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly requireWorkFolderAsync: IEngineCallbacks["requireWorkFolderAsync"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];
  private readonly sharedOfAsync: IEngineCallbacks["sharedOfAsync"];
  private readonly extraFoldersOfAsync: IEngineCallbacks["extraFoldersOfAsync"];
  private readonly sendWakesAsync: IEngineCallbacks["sendWakesAsync"];
  private readonly changeWork: IEngineCallbacks["changeWork"];
  private readonly track: IEngineCallbacks["track"];
  private readonly requireTurn: IEngineCallbacks["requireTurn"];
  private readonly toolModeOfAsync: IEngineCallbacks["toolModeOfAsync"];
  private readonly modeIn: IEngineCallbacks["modeIn"];
  private readonly findProviderAsync: IEngineCallbacks["findProviderAsync"];
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly teammateSettingsOfAsync: IEngineCallbacks["teammateSettingsOfAsync"];
  private readonly answersOutsideAsync: IEngineCallbacks["answersOutsideAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, tasks: IBackgroundTasksService | null,
    commandStarter: ICommandStarter | null, keptSessions: KeptSessions, wakes: ChatWakes, stoppedCommands: StoppedCommands) {
    this.context = services.context;
    this.services = services;
    this.registry = services.registry;
    this.memories = services.memories;
    this.log = services.log;
    this.state = state;
    this.tasks = tasks;
    this.commandStarter = commandStarter;
    this.keptSessions = keptSessions;
    this.wakes = wakes;
    this.stoppedCommands = stoppedCommands;
    this.currentRequestedAsync = callbacks.currentRequestedAsync;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.requireWorkFolderAsync = callbacks.requireWorkFolderAsync;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
    this.sharedOfAsync = callbacks.sharedOfAsync;
    this.extraFoldersOfAsync = callbacks.extraFoldersOfAsync;
    this.sendWakesAsync = callbacks.sendWakesAsync;
    this.changeWork = callbacks.changeWork;
    this.track = callbacks.track;
    this.requireTurn = callbacks.requireTurn;
    this.toolModeOfAsync = callbacks.toolModeOfAsync;
    this.modeIn = callbacks.modeIn;
    this.findProviderAsync = callbacks.findProviderAsync;
    this.canReply = callbacks.canReply;
    this.teammateSettingsOfAsync = callbacks.teammateSettingsOfAsync;
    this.answersOutsideAsync = callbacks.answersOutsideAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.restrictionEpochOf = callbacks.restrictionEpochOf;
  }

  public get subAgentRuns(): readonly SubAgentRun[] {
    return [...this.subAgents.values()];
  }

  public planFirst(chat: Chat): void {
    const watched = [...this.watched].filter(t => t[1].message.chatId === chat.id);
    const again = new Set(watched.filter(t => t[0].isLowered).map(t => t[0]));
    for (const [child, turn] of watched) {
      if (chat.plansFirst(turn.message.teammateId))
        child.ceiling.planFirst();
      if (again.has(child) || (!child.isLowered && this.plansOnItsOwn(chat, child.teammate)))
        child.planFirst();
    }
  }

  public async stopAllAsync(): Promise<void> {
    await this.stopSubAgentsAsync();
    await Promise.all([...this.commands.values()].map(t => t.stopAsync()));
  }

  public stopReplies(messageIds: ReadonlySet<string>): void {
    for (const run of [...this.subAgents.values()].filter(t => messageIds.has(t.messageId)))
      void this.stopSubAgentAsync(run);
  }

  public async stopSubAgentsAsync(): Promise<void> {
    await Promise.all([...this.subAgents.values()].map(t => this.stopSubAgentAsync(t)));
  }

  public async startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent> {
    const turn = this.state.turns.get(params.senderToken);
    const parent = Object.isUndefined(turn) ? undefined : this.state.replyRuns.get(turn);
    if (Object.isUndefined(turn) || Object.isUndefined(parent) || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    const isExplorer = params.agent === Resources.explorerAgent;
    if (!isExplorer && params.agent !== Resources.helperAgent)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSubAgentUnavailable(params.agent), [params.agent]);
    if (isExplorer && !Object.isNull(params.teammate))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.subAgentTeammateExplorer, [params.teammate]);
    const epoch = this.restrictionEpochOf(turn.message.chatId);
    const started = await this.currentRequestedAsync(turn.message, parent.requested);
    const handed = Object.isNull(params.teammate) ? null
      : await this.handedAsync(turn.message, await this.teammateNamedAsync(turn.message.chatId, params.teammate), parent.ceiling.level, parent.ceiling.name);
    const adapter = this.registry.get(Object.isNull(handed) ? started.kind : handed.requested.kind);
    if (Object.isNull(handed))
      ChildRuns.requireDelegationOff(adapter);
    const requested = !Object.isNull(handed) ? handed.requested : isExplorer ? ChildRuns.explorerRequested(started, adapter)
      : ChildRuns.cappedOf(started, adapter, parent.ceiling, parent.requested);
    const readOnly = isExplorer || (Object.isNull(handed) && ReadOnlyLaunch.isReadOnly(requested, adapter));
    const chat = await this.requireChatAsync(turn.message.chatId);
    const folder = await this.requireWorkFolderAsync(chat, true);
    if (this.state.replyRuns.get(turn) !== parent || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    if (this.subAgentsOf(turn, []).filter(t => t.current.isRunning).length >= Resources.subAgentLimit)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSubAgentLimitReached(Resources.subAgentLimit), [turn.message.id]);
    const root = ProjectActivity.rootOf(folder.path);
    const type = !Object.isNull(handed) ? handed.teammate.name : isExplorer ? Resources.explorerType : Resources.helperType;
    const level = isExplorer ? Resources.handOffReadOnlyLevel : ChildRuns.levelOf(requested, adapter);
    const child = new SubAgentRun(Guid.createVersion7().toString(), type, params.description, requested.model, turn.message.id, parent, isExplorer, level,
      ChildRuns.modeNameOf(requested, adapter), requested.planFirst, handed, this.log);
    const request = async (): Promise<TurnRequest> => {
      const now = Object.isNull(handed) ? null : await this.relaunchedAsync(turn.message, handed, parent.ceiling);
      if (!Object.isNull(now))
        await child.adoptAsync(now);
      const runs = Object.isNull(now) ? requested : now.requested;
      const teammateId = Object.isNull(now) ? turn.message.teammateId : now.teammate.id;
      const reads = Object.isNull(now) ? readOnly : ReadOnlyLaunch.isReadOnly(runs, this.registry.get(runs.kind));
      const chosen = Object.isNull(now) ? turn.provider : now.provider;
      const running = AbortSignal.any([turn.run.signal, child.signal]);
      const selectAsync = (launched: Provider | null, signal: AbortSignal = running): Promise<SharedMcpSelection> =>
        this.sharedOfAsync(launched, teammateId, folder.path, turn.message.chatId, parent, signal);
      const selectPlannedAsync = (signal: AbortSignal): Promise<SharedMcpSelection> =>
        ReadOnlyLaunch.plannedServersAsync(parent, child.id, signal, () => selectAsync(chosen, AbortSignal.any([running, signal])));
      const { provider, shared } = await ReadOnlyLaunch.serversAsync(reads, chosen, selectAsync);
      const scratch = this.context.chatScratch.prepare(turn.message.chatId);
      const extras = await this.extraFoldersOfAsync(chat, folder.path);
      const instructions = Object.isNull(now) ? turn.instructions : now.teammate.role;
      const memory = await this.memories.ofAsync(String(teammateId), runs.kind);
      if (!reads)
        child.guardLaunch(new PlanFirstGate(turn.message.chatId, teammateId, runs, epoch, this.registry, this.restrictionEpochOf, this.plansFirstAsync,
          this.log));
      const restricted = await child.restrictedAsync();
      const plansFirst = restricted ? false
        : !Object.isNull(now) ? ChildRuns.requireUnchanged(now, await this.relaunchedAsync(turn.message, now, parent.ceiling))
          : !isExplorer && await this.requireHelperUnchangedAsync(turn, parent, type, requested);
      if (plansFirst)
        child.planFirst();
      const edits = await this.context.instructionEdits.readTextsAsync();
      child.useInstructionEdits(edits);
      return new TurnRequest(provider, folder.path, params.brief, runs, null, [],
        Resources.formatSubAgentInstructions(instructions, scratch, extras, edits),
        params.brief, {}, false, null, shared.servers, null, undefined, shared.values, null, false, null, false, scratch, extras, memory, false, edits,
        isExplorer ? undefined : selectPlannedAsync);
    };
    this.subAgents.set(child.id, child);
    this.watchUntilReleased(child, turn);
    turn.run.signal.addEventListener(Resources.abortEvent, () => {
      if (turn.run.isCancelled)
        void this.stopSubAgentAsync(child);
    }, { once: true });
    try {
      await child.beginAsync();
    }
    catch (error) {
      this.subAgents.delete(child.id);
      await child.abandonAsync(error);
      throw error;
    }
    const ahead = isExplorer ? Promise.resolve() : this.writers.get(root) ?? Promise.resolve();
    const run = async (): Promise<void> => {
      const leaveScratch = await this.context.scratchActivity.enterAsync(turn.message.chatId, child.signal);
      try {
        await child.executeAsync(this.registry, request);
      }
      finally {
        leaveScratch();
      }
    };
    const done = ahead.then(run, run);
    if (!isExplorer)
      this.writers.set(root, done);
    const settle = async (): Promise<void> => {
      const kind = child.kind;
      if (!Object.isNull(kind))
        this.keptSessions.noteSession(turn.message.chatId, kind, child.nativeSessionId);
      if (this.writers.get(root) === done)
        this.writers.delete(root);
      if (!this.state.replyRuns.has(turn)) {
        this.subAgents.delete(child.id);
        await this.wakeForSubAgentAsync(turn, child);
      }
    };
    const settled = done.catch((error: unknown) => this.log?.write(Resources.formatSubAgentNotSaved(child.id, Resources.formatFailureKind(error))))
      .then(settle);
    void child.finished.then(() => this.track(turn.message.chatId, settled));
    return child.current;
  }

  public async waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult> {
    const chosen = this.subAgentsOf(this.requireTurn(params.senderToken), params.subAgentIds);
    const running = chosen.filter(t => t.current.isRunning);
    if (running.length > 0) {
      const timeout = Promise.withResolvers<void>();
      const timer = setTimeout(timeout.resolve, params.seconds * Resources.millisecondsPerSecond);
      await Promise.race([timeout.promise, ...running.map(t => t.ended)]);
      clearTimeout(timer);
    }
    return new SubAgentWaitResult(chosen.filter(t => !t.current.isRunning).map(t => t.current), chosen.filter(t => t.current.isRunning).map(t => t.id));
  }

  public async stopSubAgent(params: SubAgentStopParams): Promise<SubAgent> {
    const child = this.subAgentOf(this.requireTurn(params.senderToken), params.subAgentId);
    await child.stopAsync();
    return child.current;
  }

  public async startCommandAsync(params: CommandStartParams, signal?: AbortSignal,
    askAsync: ((ask: CommandAsk) => Promise<void>) | null = null): Promise<BackgroundTask> {
    const turn = this.state.turns.get(params.senderToken);
    const reply = Object.isUndefined(turn) ? undefined : this.state.replyRuns.get(turn);
    if (Object.isUndefined(turn) || Object.isUndefined(reply) || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    const starter = this.commandStarter;
    const tasks = this.tasks;
    if (Object.isNull(starter) || Object.isNull(tasks))
      throw new ServiceException(ErrorCode.Unavailable, Resources.commandsUnavailable, []);
    const refusal = starter.refusalOf(params.command);
    if (!Object.isNull(refusal))
      throw new ServiceException(ErrorCode.InvalidParams, refusal, []);
    const chatId = turn.message.chatId;
    const ended = Object.isUndefined(signal) ? turn.run.signal : AbortSignal.any([signal, turn.run.signal]);
    const open = this.state.sessions.find(t => t.run === reply) ?? new ReplyMode(turn.message, this.modeIn(turn.provenance.requested));
    const folder = await this.requireCommandFolderAsync(turn);
    await this.requireWritableAsync(turn, open);
    this.requireCommandRoom(chatId);
    const needsAnswer = await this.needsAnswerAsync(turn, reply, open);
    const ask = new CommandAsk(chatId, params.command, folder, params.description, needsAnswer);
    await (Object.isNull(askAsync) ? this.allowCommandAsync(turn, reply, ask, ended) : askAsync(ask));
    await this.requireLaunchAsync(turn, open, folder);
    const prepared = await starter.prepareAsync(params.command).catch((error: unknown) => {
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatCommandNotPrepared(error instanceof Error ? error.message : String(error)), [chatId]);
    });
    this.requireCommandRoom(chatId);
    const run = new CommandRun(Guid.createVersion7().toString(), turn, params.description);
    this.startingCommands.add(run);
    let task: BackgroundTask;
    try {
      const saved = await tasks.startAsync(chatId, turn.message.id, turn.provenance.requested.kind,
        new TaskStart(run.key, params.command, () => this.stopCommand(run), null, true, params.description), turn.message.teammateId);
      if (Object.isNull(saved))
        throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [chatId]);
      task = saved;
      try {
        await this.requireLaunchAsync(turn, open, folder);
        if (!needsAnswer && await this.needsAnswerAsync(turn, reply, open))
          throw new ServiceException(ErrorCode.Conflict, Resources.commandModeChanged, [chatId]);
        if (ended.aborted || !this.state.replyRuns.has(turn) || turn.run.signal.aborted)
          throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
        if (run.wasStopped)
          throw new ServiceException(ErrorCode.Conflict, Resources.commandStoppedBeforeStart, [chatId]);
      }
      catch (error) {
        await tasks.endAsync(turn.message.id, new TaskEnd(run.key, BackgroundTaskStatus.Stopped, null));
        throw error;
      }
      const running = prepared.start(folder, text => {
        run.write(text);
        tasks.write(turn.message.id, run.key, text);
      }, run.launchSignal);
      run.begin(task.id, running);
      this.commands.set(run.key, run);
      this.followLeft(tasks, turn, run, task, running.left);
    }
    finally {
      this.startingCommands.delete(run);
    }
    turn.run.signal.addEventListener(Resources.abortEvent, () => {
      if (turn.run.isCancelled)
        void this.stopCommand(run);
    }, { once: true });
    void run.ended.then(exit => {
      const ended = !this.state.replyRuns.has(turn);
      if (ended)
        this.commands.delete(run.key);
      return this.endCommandAsync(tasks, run, exit, ended);
    }).catch((error: unknown) => this.log?.write(Resources.formatBackgroundTaskNotSaved(run.id, Resources.formatFailureKind(error))));
    return task;
  }

  private followLeft(tasks: IBackgroundTasksService, turn: ReplyWork, run: CommandRun, task: BackgroundTask, left: Promise<LeftWork | null>): void {
    const { chatId, id, teammateId } = turn.message;
    const listener: ITaskListener = {
      onTaskStartedAsync: async start => { await tasks.startAsync(chatId, id, task.kind, start, teammateId); },
      onTaskOutput: (taskId, text) => tasks.write(id, taskId, text),
      onTaskEndedAsync: end => tasks.endAsync(id, end)
    };
    void LeftTask.followAsync(listener, run.key, task.command, Date.parse(task.startedAt), left, run.description)
      .catch((error: unknown) => this.log?.write(Resources.formatBackgroundTaskNotSaved(run.id, Resources.formatFailureKind(error))));
  }

  private async requireCommandFolderAsync(turn: ReplyWork): Promise<string> {
    const folder = await this.requireWorkFolderAsync(await this.requireChatAsync(turn.message.chatId), true);
    const canonical = await realpath(folder.path);
    if (!this.state.replyRuns.has(turn) || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    return canonical;
  }

  private async requireWritableAsync(turn: ReplyWork, open: ReplyMode): Promise<void> {
    if ((await this.toolModeOfAsync(open))?.readOnly === true)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.commandReadOnly, [turn.message.chatId]);
  }

  private async needsAnswerAsync(turn: ReplyWork, reply: ReplyRun, open: ReplyMode): Promise<boolean> {
    for (;;) {
      const verdict = await reply.grantVerdictAsync(ModeGatePath.Grant);
      if ((await this.toolModeOfAsync(open))?.unrestricted !== true)
        return true;
      if (reply.modeGeneration !== verdict.generation)
        continue;
      if (Object.isNull(verdict.refusal))
        return false;
      if (verdict.stops)
        reply.stopRefused(verdict.refusal);
      throw new ServiceException(ErrorCode.Unauthorized, verdict.refusal, [turn.message.chatId]);
    }
  }

  private async requireLaunchAsync(turn: ReplyWork, open: ReplyMode, folder: string): Promise<void> {
    if (await this.requireCommandFolderAsync(turn) !== folder)
      throw new ServiceException(ErrorCode.Conflict, Resources.commandFolderChanged, [turn.message.chatId]);
    await this.requireWritableAsync(turn, open);
  }

  public cancelLaunches(chatId: string | null): void {
    for (const run of [...this.startingCommands, ...this.commands.values()].filter(t => Object.isNull(chatId) || t.chatId === chatId))
      run.cancelLaunch();
  }

  public cancelTeammateLaunches(teammateId: string): void {
    for (const run of [...this.startingCommands, ...this.commands.values()].filter(t => t.turn.message.teammateId === teammateId))
      run.cancelLaunch();
  }

  private requireCommandRoom(chatId: string): void {
    if ([...this.commands.values(), ...this.startingCommands].filter(t => t.chatId === chatId && t.isRunning).length >= Resources.commandLimit)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatCommandLimitReached(Resources.commandLimit), [chatId]);
  }

  private async allowCommandAsync(turn: ReplyWork, reply: ReplyRun, command: CommandAsk, signal: AbortSignal): Promise<void> {
    if (!command.needsAnswer)
      return;
    const payload = new PermissionPayload(Resources.commandStartModule, command.chatId, PermissionRisk.High, [
      new PermissionDetail(Resources.commandStartCommandLabel, PermissionDetailKind.Code, command.command),
      new PermissionDetail(Resources.sendFolderLabel, PermissionDetailKind.Code, command.folder),
      new PermissionDetail(Resources.commandStartDescriptionLabel, PermissionDetailKind.AgentText, command.description)
    ]);
    const ask = new PermissionAsk(Resources.commandStartAction, Resources.commandStartTitle, payload.toJson(), false);
    if (await reply.onPermissionRequested(ask, signal) !== PermissionAnswer.AllowedOnce)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.commandStartDenied, [turn.message.chatId]);
  }

  private async endCommandAsync(tasks: IBackgroundTasksService, run: CommandRun, exit: CommandExit, wakes: boolean): Promise<void> {
    await tasks.endAsync(run.turn.message.id, new TaskEnd(run.key, run.status, run.exitCode));
    if (wakes)
      await this.wakeForCommandAsync(run, exit);
  }

  private subAgentOf(turn: ReplyWork, id: string): SubAgentRun {
    const child = this.subAgentsOf(turn, []).find(t => t.id === id);
    if (Object.isUndefined(child))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatSubAgentNotFound(id), [id]);
    return child;
  }

  private subAgentsOf(turn: ReplyWork, ids: readonly string[]): SubAgentRun[] {
    const own = [...this.subAgents.values()].filter(t => t.messageId === turn.message.id);
    const missing = ids.find(t => !own.some(u => u.id === t));
    if (!Object.isUndefined(missing))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatSubAgentNotFound(missing), [missing]);
    return ids.length === 0 ? own : own.filter(t => ids.includes(t.id));
  }

  public async stopSubAgentAsync(run: SubAgentRun): Promise<void> {
    try {
      await run.stopAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatSubAgentNotStopped(run.id, Resources.formatFailureKind(error)));
    }
  }

  private stopCommand(run: CommandRun): Promise<void> {
    if (run.isRunning && !run.wasStopped && !String.isNullOrEmpty(run.id))
      this.noteStopped(run);
    return run.stopAsync();
  }

  private noteStopped(run: CommandRun): void {
    this.stoppedCommands.add(run.chatId, run.turn.message.teammateId, Resources.formatStoppedCommand(run.description, run.id));
  }

  public async forgetChildrenAsync(turn: ReplyWork): Promise<void> {
    this.state.endReply(turn);
    this.changeWork();
    const children = this.subAgentsOf(turn, []);
    const commands = [...this.commands.values()].filter(t => t.turn === turn);
    await this.forgetSubAgentsAsync(turn, children);
    await this.forgetCommandsAsync(turn, commands);
  }

  private async forgetCommandsAsync(turn: ReplyWork, commands: readonly CommandRun[]): Promise<void> {
    for (const run of commands) {
      if (!run.isRunning)
        this.commands.delete(run.key);
      if (turn.run.isCancelled || this.state.closing)
        continue;
      await this.wakes.addAsync(new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Command, turn.message.chatId, turn.message.id,
        turn.message.chatId, [run.id], ChatWakeState.Waiting, null, null, new Date().toISOString(),
        ChatWakes.taskViewOf(ProtocolResources.wakeCommandTask, run.description, null, null)));
      const exit = run.endedWith;
      if (!Object.isNull(exit))
        await this.wakeForCommandAsync(run, exit);
    }
  }

  private async forgetSubAgentsAsync(turn: ReplyWork, children: readonly SubAgentRun[]): Promise<void> {
    const running = children.filter(t => t.current.isRunning);
    for (const child of children.filter(t => !running.includes(t)))
      this.subAgents.delete(child.id);
    for (const child of running) {
      if (turn.run.isCancelled || this.state.closing)
        continue;
      await this.wakes.addAsync(new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.SubAgent, turn.message.chatId, turn.message.id,
        turn.message.chatId, [child.id], ChatWakeState.Waiting, null, null, new Date().toISOString(),
        ChatWakes.taskViewOf(ProtocolResources.wakeSubAgentTask, child.current.description, null, null)));
      void child.ended.then(() => this.changeWork());
      if (!child.current.isRunning)
        await this.wakeForSubAgentAsync(turn, child);
    }
  }

  private async wakeForSubAgentAsync(turn: ReplyWork, child: SubAgentRun): Promise<void> {
    await this.settleSafelyAsync(turn.message.chatId, async () => {
      const ended = child.current;
      const text = Resources.formatSubAgentWake(ended.description, child.id, ended.status, ended.summary,
        await this.context.instructionEdits.readTextsAsync());
      const view = ChatWakes.taskViewOf(ProtocolResources.wakeSubAgentTask, ended.description, Resources.formatSubAgentEnding(ended.status),
        Object.isNull(ended.summary) ? null : Resources.formatWakeQuote(ended.summary));
      const settled = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const waiting = (await this.wakes.listAsync(ChatWakeState.Waiting, transaction)).filter(t => t.kind === ChatWakeKind.SubAgent && t.watchedIds.includes(child.id));
        for (const wake of waiting)
          await this.wakes.updateAsync(wake.settled(child.wasStopped ? ChatWakeState.Undeliverable : ChatWakeState.Ready, text, turn.hop, turn.turns + 1, view),
            transaction);
        return waiting;
      });
      for (const wake of settled)
        await this.sendWakesAsync(wake.chatId);
    });
  }

  private async wakeForCommandAsync(run: CommandRun, exit: CommandExit): Promise<void> {
    await this.settleSafelyAsync(run.chatId, async () => {
      const text = run.wakeTextOf(exit, await this.context.instructionEdits.readTextsAsync());
      const settled = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const waiting = (await this.wakes.listAsync(ChatWakeState.Waiting, transaction)).filter(t => t.kind === ChatWakeKind.Command && t.watchedIds.includes(run.id));
        for (const wake of waiting)
          await this.wakes.updateAsync(wake.settled(run.wasStopped ? ChatWakeState.Undeliverable : ChatWakeState.Ready, text, run.turn.hop,
            run.turn.turns + 1,
            ChatWakes.taskViewOf(ProtocolResources.wakeCommandTask, run.description, Resources.formatCommandEnding(exit),
              Resources.formatCommandQuote(run.lastLines))), transaction);
        return waiting;
      });
      for (const wake of settled)
        await this.sendWakesAsync(wake.chatId);
    });
  }

  private async handedAsync(message: Message, teammate: Teammate, ceiling: number, ceilingName: string): Promise<HandedTeammate> {
    if (teammate.id === message.teammateId)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.subAgentTeammateIsSelf, [teammate.id]);
    const { providerId } = await this.services.chats.teammateInAsync(teammate, message.chatId);
    const provider = await this.checkedAsync(await this.findProviderAsync(providerId));
    if (Object.isNull(provider) || !this.canReply(provider) || provider.authStatus === AuthStatus.Expired || provider.authStatus === AuthStatus.Error
      || provider.authStatus === AuthStatus.Unknown)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatSubAgentTeammateUnavailable(teammate.name), [teammate.id]);
    const own = await this.teammateSettingsOfAsync(teammate, provider.kind, message.chatId, await this.answersOutsideAsync(message));
    const adapter = this.registry.get(provider.kind);
    ChildRuns.requireDelegationOff(adapter);
    const ownId = Object.isNull(own.mode) ? adapter.defaultMode : own.mode;
    const listed = adapter.modes.find(t => t.id === ownId);
    const ownMode = Object.isUndefined(listed) ? null : listed;
    const ownName = ModeCeiling.nameOf(ownMode, ownId);
    const ownLevel = ModeLevels.of(ownMode, Resources.handOffUnrestrictedLevel);
    const found = ownLevel <= ceiling ? ownMode : ModeLevels.highestUpTo(adapter.modes, ceiling);
    if (Object.isNull(found) && ownLevel > ceiling)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSubAgentModeTooHigh(teammate.name, ownName, ceilingName), [teammate.id]);
    const level = Object.isNull(found) ? ownLevel : ModeLevels.of(found, Resources.handOffUnrestrictedLevel);
    const cappedFrom = ownLevel <= ceiling ? null : ownName;
    if (level === Resources.handOffReadOnlyLevel) {
      const explorer = adapter.modes.find(t => t.id === adapter.explorerMode);
      if (Object.isUndefined(adapter.explorerMode))
        throw new ServiceException(ErrorCode.InvalidParams,
          Resources.formatSubAgentTeammateReadOnly(teammate.name, adapter.descriptor.displayName, Object.isUndefined(adapter.explorerUnavailable) ? null
            : adapter.explorerUnavailable), [teammate.id]);
      const readOnly = new RequestedSettings(own.kind, own.model, own.effort, own.speed, adapter.explorerMode, false, own.contextWindow);
      return new HandedTeammate(teammate, provider, readOnly, Object.isUndefined(explorer) ? adapter.explorerMode : explorer.name, cappedFrom, level, ceiling,
        ceilingName);
    }
    const mode = Object.isNull(found) ? ownId : found.id;
    const planFirst = await this.plansFirstAsync(message.chatId, provider.kind, teammate.id);
    return new HandedTeammate(teammate, provider, new RequestedSettings(own.kind, own.model, own.effort, own.speed, mode, planFirst, own.contextWindow),
      Object.isNull(found) ? ownName : found.name, cappedFrom, level, ceiling, ceilingName);
  }

  private watchUntilReleased(child: SubAgentRun, turn: ReplyWork): void {
    this.watched.set(child, turn);
    const rewatched = child.rewatched;
    void child.released.then(() => {
      this.watched.delete(child);
      void rewatched.then(() => this.watchAgainAsync(child, turn))
        .catch((error: unknown) => this.writeLog(Resources.formatSubAgentNotStopped(child.id, Resources.formatFailureKind(error))));
    });
  }

  private async watchAgainAsync(child: SubAgentRun, turn: ReplyWork): Promise<void> {
    this.watchUntilReleased(child, turn);
    if (await this.plansFirstAsync(turn.message.chatId, child.parentKind, turn.message.teammateId))
      child.ceiling.planFirst();
    const handed = child.teammate;
    if (!child.isLowered && !Object.isNull(handed) && await this.plansFirstAsync(turn.message.chatId, handed.requested.kind, handed.teammate.id))
      child.planFirst();
  }

  private writeLog(line: string): void {
    if (!Object.isNull(this.log))
      this.log.write(line);
  }

  private plansOnItsOwn(chat: Chat, handed: HandedTeammate | null): boolean {
    if (Object.isNull(handed) || !chat.plansFirst(handed.teammate.id))
      return false;
    const mode = this.registry.get(handed.requested.kind).planMode;
    return !Object.isNullOrUndefined(mode) && !String.isNullOrWhitespace(mode);
  }

  private async checkedAsync(provider: Provider | null): Promise<Provider | null> {
    if (Object.isNull(provider) || !this.canReply(provider) || provider.authStatus !== AuthStatus.Unknown)
      return provider;
    try {
      return await this.services.providers.checkAsync(new ProviderIdParams(provider.id));
    }
    catch {
      return null;
    }
  }

  private async relaunchedAsync(message: Message, handed: HandedTeammate, ceiling: ModeCeiling): Promise<HandedTeammate> {
    const lower = ceiling.level < handed.ceiling;
    const member = await this.services.chats.findMemberAsync(new ChatMemberParams(message.chatId, handed.teammate.id));
    const teammate = Object.isNull(member) ? null : await this.services.teammates.findAsync(handed.teammate.id);
    if (Object.isNull(teammate))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatSubAgentTeammateNotFound(handed.teammate.name), [handed.teammate.id]);
    return await this.handedAsync(message, teammate, lower ? ceiling.level : handed.ceiling, lower ? ceiling.name : handed.ceilingName);
  }

  private async requireHelperUnchangedAsync(turn: ReplyWork, parent: ReplyRun, type: string, prepared: RequestedSettings): Promise<boolean> {
    const started = await this.currentRequestedAsync(turn.message, parent.requested);
    const current = ChildRuns.cappedOf(started, this.registry.get(started.kind), parent.ceiling, parent.requested);
    if (current.kind !== prepared.kind || current.mode !== prepared.mode || (prepared.planFirst && !current.planFirst))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSubAgentTeammateChanged(type), [turn.message.id]);
    return current.planFirst && !prepared.planFirst;
  }

  private async teammateNamedAsync(chatId: string, name: string): Promise<Teammate> {
    for (const member of await this.services.chats.listMembersAsync(new ChatIdParams(chatId))) {
      const teammate = await this.services.teammates.findAsync(member.teammateId);
      if (!Object.isNull(teammate) && teammate.name.localeCompare(name.trim(), undefined, { sensitivity: "accent" }) === 0)
        return teammate;
    }
    throw new ServiceException(ErrorCode.NotFound, Resources.formatSubAgentTeammateNotFound(name), [name]);
  }

  private static requireDelegationOff(adapter: IProviderAdapter): void {
    if (!Object.isUndefined(adapter.subAgentUnavailable))
      throw new ServiceException(ErrorCode.Unavailable,
        Resources.formatSubAgentOnProviderUnavailable(adapter.descriptor.displayName, adapter.subAgentUnavailable), [adapter.descriptor.id]);
  }

  private static requireUnchanged(prepared: HandedTeammate, current: HandedTeammate): boolean {
    if (current.provider.id !== prepared.provider.id || current.requested.kind !== prepared.requested.kind || current.requested.mode !== prepared.requested.mode
      || (prepared.requested.planFirst && !current.requested.planFirst) || current.level !== prepared.level)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSubAgentTeammateChanged(prepared.teammate.name), [prepared.teammate.id]);
    return current.requested.planFirst && !prepared.requested.planFirst;
  }

  private static cappedOf(started: RequestedSettings, adapter: IProviderAdapter, ceiling: ModeCeiling, own: RequestedSettings): RequestedSettings {
    const same = started.kind === own.kind && ChildRuns.modeIdOf(started, adapter) === ChildRuns.modeIdOf(own, adapter);
    const level = ReadOnlyLaunch.isReadOnly(started, adapter) ? Resources.handOffReadOnlyLevel
      : ModeLevels.of(ChildRuns.modeOf(started, adapter), same ? Resources.handOffReadOnlyLevel : Resources.handOffUnrestrictedLevel);
    if (level <= ceiling.level)
      return started;
    const found = ModeLevels.highestUpTo(adapter.modes, ceiling.level);
    if (Object.isNull(found))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSubAgentModeTooHigh(Resources.helperType, ChildRuns.modeNameOf(started, adapter),
        ceiling.name), [started.kind]);
    return new RequestedSettings(started.kind, started.model, started.effort, started.speed, found.id, false, started.contextWindow);
  }

  private static levelOf(requested: RequestedSettings, adapter: IProviderAdapter): number {
    return ReadOnlyLaunch.isReadOnly(requested, adapter) ? Resources.handOffReadOnlyLevel
      : ModeLevels.of(ChildRuns.modeOf(requested, adapter), Resources.handOffUnrestrictedLevel);
  }

  private static modeNameOf(requested: RequestedSettings, adapter: IProviderAdapter): string {
    return ModeCeiling.nameOf(ChildRuns.modeOf(requested, adapter), ChildRuns.modeIdOf(requested, adapter));
  }

  private static modeOf(requested: RequestedSettings, adapter: IProviderAdapter): ProviderMode | null {
    const id = ChildRuns.modeIdOf(requested, adapter);
    const listed = adapter.modes.find(t => t.id === id);
    return Object.isUndefined(listed) ? null : listed;
  }

  private static modeIdOf(requested: RequestedSettings, adapter: IProviderAdapter): string | null {
    const id = requested.planFirst ? adapter.planMode : Object.isNull(requested.mode) ? adapter.defaultMode : requested.mode;
    return Object.isNullOrUndefined(id) ? null : id;
  }

  private static explorerRequested(started: RequestedSettings, adapter: IProviderAdapter): RequestedSettings {
    if (Object.isUndefined(adapter.explorerMode))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatExplorerUnavailable(adapter.descriptor.displayName, adapter.explorerUnavailable ?? null),
        [started.kind]);
    return new RequestedSettings(started.kind, started.model, started.effort, started.speed, adapter.explorerMode, false, started.contextWindow);
  }
}
