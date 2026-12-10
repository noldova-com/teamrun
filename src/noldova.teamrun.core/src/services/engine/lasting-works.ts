/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { BackgroundTaskIdParams, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { IConversationsService } from "../../interfaces/i-conversations.service.js";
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
  private readonly conversations: IConversationsService;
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
    this.conversations = services.conversations;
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
    for (const task of tasks?.listRunning() ?? [])
      work.push(new LastingWork(Resources.lastingTaskKey + task.id, Resources.formatLastingTask(await this.workerOfAsync(task.messageId), task.command),
        async () => { await tasks?.stop(new BackgroundTaskIdParams(task.id)); }));
    const replying = new Set([...this.state.replyRuns.keys()].map(t => t.message.id));
    for (const run of this.childRuns.subAgentRuns.filter(t => t.current.isRunning && !replying.has(t.messageId)))
      work.push(new LastingWork(Resources.lastingSubAgentKey + run.id, Resources.formatLastingSubAgent(await this.workerOfAsync(run.messageId), run.current.description),
        () => this.childRuns.stopSubAgentAsync(run)));
    for (const wake of await this.wakes.listAsync(ChatWakeState.Waiting))
      work.push(new LastingWork(Resources.lastingWakeKey + wake.id, Resources.formatLastingWake(await this.workerOfAsync(wake.sourceMessageId), await this.watchedOfAsync(wake))));
    for (const [key, held] of this.heldWakes)
      if (Object.isNull(await this.conversations.findAsync(held.chatId)))
        this.heldWakes.delete(key);
      else
        work.push(new LastingWork(Resources.lastingHeldWakeKey + key, Resources.formatLastingHeldWake(await this.workerOfAsync(held.messageId), held.folderName)));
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

  public forget(conversationIds: readonly string[]): void {
    const held = [...this.heldWakes].filter(([, t]) => conversationIds.includes(t.chatId));
    for (const [key] of held)
      this.heldWakes.delete(key);
    if (held.length > 0)
      this.change();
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
    return Resources.formatWatchedReplies((await this.conversations.findAsync(wake.watchedChatId))?.title ?? wake.watchedChatId);
  }
}
