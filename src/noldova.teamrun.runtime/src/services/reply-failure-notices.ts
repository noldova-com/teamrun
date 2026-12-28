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
import { FullAccounts, type IEventListener, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatIdParams, DetailKind, type Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { INotificationContext } from "../interfaces/i-notification-context.js";
import type { IShownChats } from "../interfaces/i-shown-chats.js";
import { FullNotice } from "../models/full-notice.js";
import { Resources } from "../resources.js";
import type { WrittenTimes } from "./written-times.js";

export class ReplyFailureNotices implements IEventListener, Disposable {
  private readonly context: INotificationContext;
  private readonly windows: IShownChats;
  private readonly times: WrittenTimes;
  private readonly posted: Map<string, NotificationHandle> = new Map();
  private readonly full: Map<string, FullNotice> = new Map();
  private readonly stopShown: () => void;

  public constructor(context: INotificationContext, windows: IShownChats, times: WrittenTimes) {
    this.context = context;
    this.windows = windows;
    this.times = times;
    this.stopShown = windows.onShown(t => this.dismiss(t));
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.ChatDeleted)
      this.forget(ChatIdParams.fromJson(event.payload).chatId);
    if (event.name !== EventName.MessageUpdated)
      return;
    const message = Message.fromJson(event.payload);
    if (message.author === MessageAuthor.Provider && message.status === MessageStatus.Failed && !this.windows.isShown(message.chatId))
      this.post(message);
  }

  public [Symbol.dispose](): void {
    this.stopShown();
    this.posted.forEach(t => t.dismiss());
    this.posted.clear();
  }

  private post(message: Message): void {
    const failure = message.details.findLast(t => t.kind === DetailKind.Error);
    const full = Object.isUndefined(failure) ? null : FullAccounts.ofPayload(failure.payload);
    if (Object.isUndefined(failure) || Object.isNull(full)) {
      this.show(message.chatId, message.chatId, Resources.formatReplyFailed(message.teammateName), Object.isUndefined(failure) ? null : this.times.textOf(failure));
      return;
    }
    const told = this.full.get(full.title);
    if (told?.isTold(failure.createdAt) === true) {
      told.chatIds.add(message.chatId);
      return;
    }
    this.full.set(full.title, new FullNotice(full.backAt, new Set([...told?.chatIds ?? [], message.chatId])));
    this.show(full.title, message.chatId, full.title, Object.isNull(full.back) ? null
      : this.times.textOf(new MessageDetail(failure.sequence, failure.kind, full.back.text, full.toJson(), failure.createdAt)));
  }

  private show(key: string, chatId: string, title: string, text: string | null): void {
    const kind = Resources.formatQualifiedName(this.context.moduleId, Resources.replyFailedNotice);
    const open = new CommandRun(QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, Resources.openChatCommand)),
      { [Resources.openChatIdArgument]: chatId });
    try {
      this.posted.set(key, this.context.postNotification(new NotificationPost(QualifiedName.parse(kind), key, title, String.isNullOrWhitespace(text) ? null : text,
        NotificationSeverity.Error, open, [], null)));
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(kind, CoreResources.formatFailureKind(error)));
    }
  }

  private dismiss(chatId: string): void {
    this.close(chatId);
    this.full.forEach((notice, title) => {
      if (notice.chatIds.delete(chatId))
        this.close(title);
    });
  }

  private forget(chatId: string): void {
    this.close(chatId);
    this.full.forEach((notice, title) => {
      if (notice.chatIds.delete(chatId) && notice.chatIds.size === 0)
        this.close(title);
    });
  }

  private close(key: string): void {
    this.posted.get(key)?.dismiss();
    this.posted.delete(key);
  }
}
