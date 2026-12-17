/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, type Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";
import { MessageAuthor as Author, MessageAuthorKind } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { BackgroundTaskStoreService } from "../services/background-task-store.service";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";
import { ApprovalPermission } from "./approval-permission";
import { RunningWork } from "./running-work";

export class MessageHeaders {
  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService, private readonly tasks: BackgroundTaskStoreService) {
  }

  public askersOf(message: Message): ReadonlySet<string | null> | null {
    const pending = this.store.pendingApprovalsOf(message.id);
    return pending.length === 0 ? null : new Set(pending.map(t => ApprovalPermission.subAgentOf(t)));
  }

  public isAsking(message: Message): boolean {
    return this.formatter.waitsOn(message, this.askersOf(message)) && this.store.isAsking(message.id);
  }

  public statusLabelOf(message: Message): string | null {
    return this.showsOwnReason(message) ? null : Resources.messageStatusLabels[message.status];
  }

  public hasStatus(message: Message): boolean {
    return this.showsOwnReason(message) || !Object.isNull(this.statusLabelOf(message));
  }

  private showsOwnReason(message: Message): boolean {
    const askers = this.askersOf(message);
    return !Object.isNull(askers) && this.formatter.waitsOn(message, askers)
      || message.status === MessageStatus.Failed && message.details.some(t => t.kind === DetailKind.Error);
  }

  public runningWorkOf(members: readonly Message[]): readonly RunningWork[] {
    const tasks = members.reduce((sum, t) => sum + this.tasks.runningCountOf(t.chatId, t.id), 0);
    const agents = members.reduce((sum, t) => sum + this.formatter.backgroundAgentsOf(t).filter(u => u.isRunning).length, 0);
    const running = Resources.formatRunningTasks(tasks);
    const runningAgents = Resources.formatRunningAgents(agents);
    return [
      ...tasks === 0 ? [] : [new RunningWork(agents === 0 ? running : Resources.formatTaskCount(tasks),
        Resources.formatRunningWorkName(running, Resources.backgroundTasksTitle), Resources.formatOpenPanel(Resources.backgroundTasksTitle),
        Resources.backgroundTasksViewName)],
      ...agents === 0 ? [] : [new RunningWork(runningAgents, Resources.formatRunningWorkName(runningAgents, Resources.subAgentsTitle),
        Resources.formatOpenPanel(Resources.subAgentsTitle), Resources.subAgentsViewName)]
    ];
  }

  public authorOf(message: Message): Author {
    const name = this.formatter.authorLabel(message, this.store.kinds(), this.store.providers());
    switch (message.author) {
      case MessageAuthor.User: {
        const sender = message.sender;
        if (Object.isNull(sender))
          return new Author(Resources.personAuthorId, name, MessageAuthorKind.Person);
        const shown = sender.outside ? JSON.stringify(sender.name) : name;
        return new Author(sender.teammateId ?? shown, shown, MessageAuthorKind.Agent, null, this.formatter.authorInitials(sender.teammateId, name),
            this.store.teammateColor(sender.teammateId), null, !Object.isNull(sender.teammateId) && this.store.isTeammateUnavailable(sender.teammateId));
      }
      case MessageAuthor.Provider: {
        return this.formatter.replyAuthor(message, this.store.kinds(), this.store.providers(), this.store.isReplyAuthorUnavailable(message.teammateId), this.store.teammateColor(message.teammateId));
      }
      default:
        return new Author(Resources.moduleId, name, MessageAuthorKind.System);
    }
  }

  public static isOwnWords(message: Message): boolean {
    const { sender } = message;
    return message.author === MessageAuthor.User && (Object.isNull(sender) || !sender.outside && sender.chatId === message.chatId);
  }
}
