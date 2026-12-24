/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type BackgroundTask, BackgroundTaskIdParams, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { LastingWorkKind } from "../../enums/lasting-work-kind.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ChatWake } from "../../models/chat-wake.js";
import { Guid } from "../../models/guid.js";
import { HeldWake } from "../../models/held-wake.js";
import { LastingWork } from "../../models/lasting-work.js";
import { Resources } from "../../resources.js";
import type { ChatWakes } from "./chat-wakes.js";
import type { ChildRuns } from "./child-runs.js";
import type { EngineServices } from "./engine-services.js";
import type { TurnState } from "./turn-state.js";

export class LastingWorks {
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly state: TurnState;
  private readonly tasks: IBackgroundTasksService | null;
  private readonly childRuns: ChildRuns;
  private readonly wakes: ChatWakes;
  private readonly nameOf: IEngineCallbacks["nameOf"];
  private readonly heldWakes: Map<string, HeldWake> = new Map();
  private readonly listeners: Set<() => void> = new Set();

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, tasks: IBackgroundTasksService | null, childRuns: ChildRuns,
    wakes: ChatWakes) {
    this.chats = services.chats;
    this.messages = services.messages;
    this.state = state;
    this.tasks = tasks;
    this.childRuns = childRuns;
    this.wakes = wakes;
    this.nameOf = callbacks.nameOf;
  }

  public onChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public async readAsync(): Promise<readonly LastingWork[]> {
    const tasks = this.tasks;
    const work: LastingWork[] = [];
    const replying = new Set([...this.state.replyRuns.keys()].map(t => t.message.id));
    const subAgents = this.childRuns.subAgentRuns.filter(t => t.current.isRunning && !replying.has(t.messageId));
    const listed = new Set(subAgents.map(t => t.id));
    for (const task of tasks?.listRunning() ?? [])
      if (!task.isLeft && (Object.isNull(task.subAgentId) || !listed.has(task.subAgentId)))
        work.push(await this.workOfAsync(task, async () => { await tasks?.stop(new BackgroundTaskIdParams(task.id)); }));
    for (const run of subAgents)
      work.push(new LastingWork(LastingWorkKind.SubAgent, Resources.lastingSubAgentKey + run.id, Resources.formatLastingSubAgent(await this.workerOfAsync(run.messageId), run.current.description),
        () => this.childRuns.stopSubAgentAsync(run)));
    for (const wake of (await this.wakes.listAsync(ChatWakeState.Waiting)).filter(t => !t.isQuiet))
      work.push(new LastingWork(LastingWorkKind.Wait, Resources.lastingWakeKey + wake.id, Resources.formatLastingWake(await this.workerOfAsync(wake.sourceMessageId), await this.watchedOfAsync(wake))));
    for (const [key, held] of this.heldWakes)
      if (Object.isNull(await this.chats.findAsync(held.chatId)))
        this.heldWakes.delete(key);
      else
        work.push(new LastingWork(LastingWorkKind.Wait, Resources.lastingHeldWakeKey + key, Resources.formatLastingHeldWake(await this.workerOfAsync(held.messageId), held.folderName)));
    return work;
  }

  public change(): void {
    for (const listener of [...this.listeners])
      listener();
  }

  public holdWake(messageId: string, chatId: string, folder: string): () => void {
    const key = Guid.createVersion7().toString();
    this.heldWakes.set(key, new HeldWake(messageId, chatId, folder));
    this.change();
    return () => {
      if (this.heldWakes.delete(key))
        this.change();
    };
  }

  public forget(chatIds: readonly string[]): void {
    const held = [...this.heldWakes].filter(([, t]) => chatIds.includes(t.chatId));
    for (const [key] of held)
      this.heldWakes.delete(key);
    if (held.length > 0)
      this.change();
  }

  private async workOfAsync(task: BackgroundTask, stop: () => Promise<void>): Promise<LastingWork> {
    const worker = await this.workerOfAsync(task.messageId);
    return Object.isNull(task.subAgentId)
      ? new LastingWork(LastingWorkKind.Command, Resources.lastingTaskKey + task.id, Resources.formatLastingTask(worker, task.command), stop)
      : new LastingWork(LastingWorkKind.SubAgent, Resources.lastingTaskKey + task.id, Resources.formatLastingSubAgent(worker, task.command), stop);
  }

  private async workerOfAsync(messageId: string): Promise<string> {
    const reply = await this.messages.findAsync(messageId);
    return Object.isNull(reply) ? Resources.someTeammate : this.nameOf(reply);
  }

  private async watchedOfAsync(wake: ChatWake): Promise<string> {
    const name = wake.view?.[ProtocolResources.nameField];
    const named = Object.isString(name) ? name : wake.firstWatchedId;
    if (wake.kind === ChatWakeKind.Command)
      return Resources.formatWatchedCommand(named);
    if (wake.kind === ChatWakeKind.SubAgent)
      return Resources.formatWatchedSubAgent(named);
    return Resources.formatWatchedReplies((await this.chats.findAsync(wake.watchedChatId))?.title ?? wake.watchedChatId);
  }
}
