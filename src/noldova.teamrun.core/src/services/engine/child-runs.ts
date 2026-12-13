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
import { type BackgroundTask, BackgroundTaskStatus, type CommandStartParams, ErrorCode, PermissionDetail, PermissionDetailKind, PermissionPayload,
  PermissionRisk, RequestedSettings, Resources as ProtocolResources, type SubAgent, type SubAgentStartParams, type SubAgentStopParams, type SubAgentWaitParams,
  SubAgentWaitResult } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { ICommandStarter } from "../../interfaces/i-command-starter.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { ChatWake } from "../../models/chat-wake.js";
import { CommandAsk } from "../../models/command-ask.js";
import type { CommandExit } from "../../models/command-exit.js";
import { Guid } from "../../models/guid.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import { ReplyMode } from "../../models/reply-mode.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { TaskEnd } from "../../models/task-end.js";
import { TaskStart } from "../../models/task-start.js";
import { TurnRequest } from "../../models/turn-request.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { ProjectActivity } from "../projects/project-activity.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { ChatWakes } from "./chat-wakes.js";
import { CommandRun } from "./command-run.js";
import type { EngineServices } from "./engine-services.js";
import type { KeptSessions } from "./kept-sessions.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";
import type { ReplyRun } from "./reply-run.js";
import type { StoppedCommands } from "./stopped-commands.js";
import { SubAgentRun } from "./sub-agent-run.js";
import type { TurnMemories } from "./turn-memories.js";
import type { TurnState } from "./turn-state.js";

export class ChildRuns {
  private readonly context: DatabaseContext;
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
  private readonly commands: Map<string, CommandRun> = new Map();
  private readonly startingCommands: Set<CommandRun> = new Set();
  private readonly writers: Map<string, Promise<void>> = new Map();
  private readonly startedRequestedAsync: IEngineCallbacks["startedRequestedAsync"];
  private readonly requireChatAsync: IEngineCallbacks["requireChatAsync"];
  private readonly requireWorkFolderAsync: IEngineCallbacks["requireWorkFolderAsync"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];
  private readonly sharedOfAsync: IEngineCallbacks["sharedOfAsync"];
  private readonly extraFoldersOfAsync: IEngineCallbacks["extraFoldersOfAsync"];
  private readonly sendWakesAsync: IEngineCallbacks["sendWakesAsync"];
  private readonly changeWork: IEngineCallbacks["changeWork"];
  private readonly requireTurn: IEngineCallbacks["requireTurn"];
  private readonly toolModeOfAsync: IEngineCallbacks["toolModeOfAsync"];
  private readonly modeIn: IEngineCallbacks["modeIn"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, tasks: IBackgroundTasksService | null,
    commandStarter: ICommandStarter | null, keptSessions: KeptSessions, wakes: ChatWakes, stoppedCommands: StoppedCommands) {
    this.context = services.context;
    this.registry = services.registry;
    this.memories = services.memories;
    this.log = services.log;
    this.state = state;
    this.tasks = tasks;
    this.commandStarter = commandStarter;
    this.keptSessions = keptSessions;
    this.wakes = wakes;
    this.stoppedCommands = stoppedCommands;
    this.startedRequestedAsync = callbacks.startedRequestedAsync;
    this.requireChatAsync = callbacks.requireChatAsync;
    this.requireWorkFolderAsync = callbacks.requireWorkFolderAsync;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
    this.sharedOfAsync = callbacks.sharedOfAsync;
    this.extraFoldersOfAsync = callbacks.extraFoldersOfAsync;
    this.sendWakesAsync = callbacks.sendWakesAsync;
    this.changeWork = callbacks.changeWork;
    this.requireTurn = callbacks.requireTurn;
    this.toolModeOfAsync = callbacks.toolModeOfAsync;
    this.modeIn = callbacks.modeIn;
  }

  public get subAgentRuns(): readonly SubAgentRun[] {
    return [...this.subAgents.values()];
  }

  public async stopAllAsync(): Promise<void> {
    await Promise.all([...this.subAgents.values()].map(t => this.stopSubAgentAsync(t)));
    await Promise.all([...this.commands.values()].map(t => t.stopAsync()));
  }

  public async startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent> {
    const turn = this.state.turns.get(params.senderToken);
    const parent = Object.isUndefined(turn) ? undefined : this.state.replyRuns.get(turn);
    if (Object.isUndefined(turn) || Object.isUndefined(parent) || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    const isExplorer = params.agent === Resources.explorerAgent;
    if (!isExplorer && params.agent !== Resources.helperAgent)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSubAgentUnavailable(params.agent), [params.agent]);
    const started = await this.startedRequestedAsync(turn.message);
    const adapter = this.registry.get(started.kind);
    if (!Object.isUndefined(adapter.subAgentUnavailable))
      throw new ServiceException(ErrorCode.Unavailable,
        Resources.formatSubAgentOnProviderUnavailable(adapter.descriptor.displayName, adapter.subAgentUnavailable), [started.kind]);
    const requested = isExplorer ? ChildRuns.explorerRequested(started, adapter) : started;
    const readOnly = isExplorer || ReadOnlyLaunch.isReadOnly(started, adapter);
    const chat = await this.requireChatAsync(turn.message.chatId);
    const folder = await this.requireWorkFolderAsync(chat, true);
    if (this.state.replyRuns.get(turn) !== parent || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    if (this.subAgentsOf(turn, []).filter(t => t.current.isRunning).length >= Resources.subAgentLimit)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSubAgentLimitReached(Resources.subAgentLimit), [turn.message.id]);
    const root = ProjectActivity.rootOf(folder.path);
    const request = async (): Promise<TurnRequest> => {
      const { provider, shared } = await ReadOnlyLaunch.serversAsync(readOnly, turn.provider,
        launched => this.sharedOfAsync(launched, turn.message.teammateId, folder.path, turn.message.chatId, parent, turn.run.signal));
      const scratch = this.context.chatScratch.prepare(turn.message.chatId);
      const extras = await this.extraFoldersOfAsync(chat, folder.path);
      return new TurnRequest(provider, folder.path, params.brief, requested, null, [],
        Resources.formatSubAgentInstructions(turn.instructions, scratch, extras, await this.context.instructionEdits.readTextsAsync()),
        params.brief, {}, false, null, shared.servers, null, undefined, shared.values, null, false, null, false, scratch, extras,
        await this.memories.ofAsync(turn.message.teammateId, requested.kind), false);
    };
    const child = new SubAgentRun(Guid.createVersion7().toString(), isExplorer ? Resources.explorerType : Resources.helperType, params.description,
      requested.model, turn.message.id, parent, isExplorer);
    this.subAgents.set(child.id, child);
    turn.run.signal.addEventListener(Resources.abortEvent, () => {
      if (turn.run.isCancelled)
        void this.stopSubAgentAsync(child);
    }, { once: true });
    await child.beginAsync();
    const ahead = isExplorer ? Promise.resolve() : this.writers.get(root) ?? Promise.resolve();
    const run = (): Promise<void> => child.executeAsync(adapter, request);
    const done = ahead.then(run, run);
    if (!isExplorer)
      this.writers.set(root, done);
    const settle = (): void => {
      this.keptSessions.noteSession(turn.message.chatId, requested.kind, child.nativeSessionId);
      if (this.writers.get(root) === done)
        this.writers.delete(root);
      if (!this.state.replyRuns.has(turn)) {
        this.subAgents.delete(child.id);
        void this.wakeForSubAgentAsync(turn, child);
      }
    };
    void done.catch((error: unknown) => this.log?.write(Resources.formatSubAgentNotSaved(child.id, Resources.formatFailureKind(error)))).then(settle);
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
    const ask = new CommandAsk(chatId, params.command, folder, params.description);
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
        new TaskStart(run.key, params.command, () => this.stopCommand(run)), turn.message.teammateId);
      if (Object.isNull(saved))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatChatNotFound(chatId), [chatId]);
      task = saved;
      try {
        await this.requireLaunchAsync(turn, open, folder);
        if (ended.aborted || !this.state.replyRuns.has(turn) || turn.run.signal.aborted)
          throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
        if (run.wasStopped)
          throw new ServiceException(ErrorCode.Conflict, Resources.commandStoppedBeforeStart, [chatId]);
      }
      catch (error) {
        await tasks.endAsync(turn.message.id, new TaskEnd(run.key, BackgroundTaskStatus.Stopped, null));
        throw error;
      }
      run.begin(task.id, prepared.start(folder, text => {
        run.write(text);
        tasks.write(turn.message.id, run.key, text);
      }, run.launchSignal));
      this.commands.set(run.key, run);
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
    this.state.replyRuns.delete(turn);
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
      const text = Resources.formatSubAgentWake(ended.description, child.id, ended.status, ended.summary);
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
      const settled = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const waiting = (await this.wakes.listAsync(ChatWakeState.Waiting, transaction)).filter(t => t.kind === ChatWakeKind.Command && t.watchedIds.includes(run.id));
        for (const wake of waiting)
          await this.wakes.updateAsync(wake.settled(run.wasStopped ? ChatWakeState.Undeliverable : ChatWakeState.Ready, run.wakeTextOf(exit), run.turn.hop,
            run.turn.turns + 1,
            ChatWakes.taskViewOf(ProtocolResources.wakeCommandTask, run.description, Resources.formatCommandEnding(exit),
              Resources.formatCommandQuote(run.lastLines))), transaction);
        return waiting;
      });
      for (const wake of settled)
        await this.sendWakesAsync(wake.chatId);
    });
  }

  private static explorerRequested(started: RequestedSettings, adapter: IProviderAdapter): RequestedSettings {
    if (Object.isUndefined(adapter.explorerMode))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatExplorerUnavailable(adapter.descriptor.displayName, adapter.explorerUnavailable ?? null),
        [started.kind]);
    return new RequestedSettings(started.kind, started.model, started.effort, started.speed, adapter.explorerMode, false, started.contextWindow);
  }
}
