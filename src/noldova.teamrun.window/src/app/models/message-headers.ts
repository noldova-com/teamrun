/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalKind, DetailKind, type Message, MessageAuthor, type MessageSender, MessageStatus, PermissionPayload } from "@noldova/teamrun.protocol";
import { MessageAuthor as Author, MessageAuthorKind } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { BackgroundTaskStoreService } from "../services/background-task-store.service";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";
import { TimeFormatService } from "../services/time-format.service";
import { ApprovalPermission } from "./approval-permission";
import { NoteRows } from "./note-rows";
import type { ReplySection } from "./reply-section";
import { RunningWork } from "./running-work";

export class MessageHeaders {
  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService, private readonly tasks: BackgroundTaskStoreService) {
  }

  public askersOf(message: Message): ReadonlySet<string | null> | null {
    const pending = this.store.pendingApprovalsOf(message.id);
    return pending.length === 0 ? null : new Set(pending.map(t => ApprovalPermission.subAgentOf(t)));
  }

  public askedOf(message: Message): readonly PermissionPayload[] {
    return this.store.pendingApprovalsOf(message.id).filter(t => t.kind === ApprovalKind.Permission).map(t => PermissionPayload.fromJson(t.payload));
  }

  public isAsking(message: Message): boolean {
    return this.formatter.waitsOn(message, this.askersOf(message)) && this.store.isAsking(message.id);
  }

  public statusLabelOf(message: Message): string | null {
    const askers = this.askersOf(message);
    const showsOwnReason = !Object.isNull(askers) && this.formatter.waitsOn(message, askers)
      || message.status === MessageStatus.Failed && message.details.some(t => t.kind === DetailKind.Error);
    return showsOwnReason ? null : Resources.messageStatusLabels[message.status];
  }

  public keepsName(before: Message, message: Message, beforeSteer: boolean = false): boolean {
    return !beforeSteer && this.store.steersOf(message.id).some(MessageHeaders.isOwnWords) || this.startsName(before, message);
  }

  public startsName(before: Message, message: Message): boolean {
    return [before, message].some(t => NoteRows.marksPlace(t)) || message.status === MessageStatus.Failed || !Object.isNull(this.statusLabelOf(message))
      || message.sender?.outside === true || !this.isSameAuthor(before, message)
      || before.status !== MessageStatus.Moved && !MessageHeaders.isSameRun(before, message);
  }

  public isSameAuthor(before: Message, message: Message): boolean {
    return this.authorIdOf(before) === this.authorIdOf(message);
  }

  public runningWorkOf(members: readonly Message[], current?: ReplySection, joinedStart?: ReplySection): readonly RunningWork[] {
    const tasks = members.reduce((sum, t) => {
      const section = joinedStart?.reply === t ? joinedStart : current;
      return sum + (section?.reply.id === t.id
        ? this.tasks.runningOf(t.chatId).filter(task => task.messageId === t.id && section.containsTime(Date.parse(task.startedAt))).length
        : this.tasks.runningCountOf(t.chatId, t.id));
    }, 0);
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
          return new Author(this.authorIdOf(message), name, MessageAuthorKind.Person);
        return new Author(this.authorIdOf(message), MessageHeaders.shownNameOf(sender), MessageAuthorKind.Agent,
            Object.isNull(sender.automation) ? null : Resources.automationAvatar, this.formatter.authorInitials(sender.teammateId, name),
            this.store.teammateColor(sender.teammateId), null,
            !Object.isNull(sender.teammateId) && this.store.isTeammateUnavailable(sender.teammateId, sender.chatId));
      }
      case MessageAuthor.Provider: {
        return this.formatter.replyAuthor(message, this.store.kinds(), this.store.providers(),
          this.store.isReplyAuthorUnavailable(message.teammateId, message.chatId), this.store.teammateColor(message.teammateId));
      }
      default:
        return new Author(this.authorIdOf(message), name, MessageAuthorKind.System);
    }
  }

  public static isOwnWords(message: Message): boolean {
    const { sender } = message;
    return message.author === MessageAuthor.User && (Object.isNull(sender) || !sender.outside && sender.chatId === message.chatId && Object.isNull(sender.automation));
  }

  private authorIdOf(message: Message): string {
    switch (message.author) {
      case MessageAuthor.User:
        return Object.isNull(message.sender) ? Resources.personAuthorId : message.sender.teammateId ?? MessageHeaders.shownNameOf(message.sender);
      case MessageAuthor.Provider:
        return this.formatter.replyAuthorId(message, this.store.kinds(), this.store.providers());
      default:
        return Resources.moduleId;
    }
  }

  private static shownNameOf(sender: MessageSender): string {
    return sender.outside ? JSON.stringify(sender.name) : sender.name;
  }

  private static isSameRun(before: Message, message: Message): boolean {
    const start = new Date(TimeFormatService.messageTime(before));
    const end = new Date(TimeFormatService.messageTime(message));
    return before.sender?.chatId === message.sender?.chatId && start.toDateString() === end.toDateString()
      && end.getTime() - start.getTime() < ChatDetails.groupMinutes() * Resources.minuteLength;
  }
}
