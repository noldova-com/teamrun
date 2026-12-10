/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { type BackgroundTask, BackgroundTaskStatus, ConversationIdParams, ErrorCode } from "@noldova/teamrun.protocol";

import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { Resources } from "../../resources.js";
import type { EngineServices } from "./engine-services.js";
import type { TurnState } from "./turn-state.js";

export class RunningWork {
  private readonly messages: IMessagesService;
  private readonly state: TurnState;
  private readonly tasks: IBackgroundTasksService | null;

  public constructor(services: EngineServices, state: TurnState, tasks: IBackgroundTasksService | null) {
    this.messages = services.messages;
    this.state = state;
    this.tasks = tasks;
  }

  public async requireNothingRunningAsync(conversationId: string, change: string): Promise<void> {
    const running = await this.runningWorkAsync(conversationId);
    if (running.length > 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatChatWorkRunning(change, running), [conversationId]);
  }

  public async runningTasksAsync(chatId: string): Promise<readonly BackgroundTask[]> {
    const listed = Object.isNull(this.tasks) ? [] : await this.tasks.listAsync(new ConversationIdParams(chatId));
    return listed.filter(t => t.status === BackgroundTaskStatus.Running);
  }

  private async runningWorkAsync(conversationId: string): Promise<readonly string[]> {
    const tasks = await this.runningTasksAsync(conversationId);
    let kept = false;
    for (const [messageId, run] of this.state.runs) {
      const message = run.isOpen && !tasks.some(t => t.messageId === messageId) ? await this.messages.findAsync(messageId) : null;
      kept ||= message?.conversationId === conversationId && !Object.isNull(message.endedAt);
    }
    return [...tasks.map(t => Object.isNull(t.subAgentId) ? Resources.formatRunningCommand(t.command) : Resources.formatRunningHelper(t.command)),
      ...(kept ? [Resources.runningReplyWork] : [])];
  }
}
