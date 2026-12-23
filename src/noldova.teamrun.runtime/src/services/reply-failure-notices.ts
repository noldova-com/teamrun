/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { NotificationHandle } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IEventListener, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatIdParams, DetailKind, type Event, EventName, Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import type { INotificationContext } from "../interfaces/i-notification-context.js";
import type { IShownChats } from "../interfaces/i-shown-chats.js";
import { Resources } from "../resources.js";
import type { WrittenTimes } from "./written-times.js";

export class ReplyFailureNotices implements IEventListener, Disposable {
  private readonly context: INotificationContext;
  private readonly windows: IShownChats;
  private readonly times: WrittenTimes;
  private readonly posted: Map<string, NotificationHandle> = new Map();
  private readonly stopShown: () => void;

  public constructor(context: INotificationContext, windows: IShownChats, times: WrittenTimes) {
    this.context = context;
    this.windows = windows;
    this.times = times;
    this.stopShown = windows.onShown(t => this.dismiss(t));
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.ChatDeleted)
      this.dismiss(ChatIdParams.fromJson(event.payload).chatId);
    if (event.name !== EventName.MessageUpdated)
      return;
    const message = Message.fromJson(event.payload);
    if (message.author === MessageAuthor.Provider && message.status === MessageStatus.Failed && !this.windows.isShown(message.chatId))
      this.post(message);
  }

  public [Symbol.dispose](): void {
    this.stopShown();
    for (const chatId of [...this.posted.keys()])
      this.dismiss(chatId);
  }

  private post(message: Message): void {
    const kind = Resources.formatQualifiedName(this.context.moduleId, Resources.replyFailedNotice);
    const open = new CommandRun(QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, Resources.openChatCommand)),
      { [Resources.openChatIdArgument]: message.chatId });
    const failure = message.details.findLast(t => t.kind === DetailKind.Error);
    const error = Object.isUndefined(failure) ? null : this.times.textOf(failure);
    try {
      this.posted.set(message.chatId, this.context.postNotification(new NotificationPost(QualifiedName.parse(kind), message.chatId,
        Resources.formatReplyFailed(message.teammateName), String.isNullOrWhitespace(error) ? null : error, NotificationSeverity.Error, open, [], null)));
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(kind, CoreResources.formatFailureKind(error)));
    }
  }

  private dismiss(chatId: string): void {
    this.posted.get(chatId)?.dismiss();
    this.posted.delete(chatId);
  }
}
