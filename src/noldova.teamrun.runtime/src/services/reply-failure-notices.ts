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
    this.full.forEach(t => t.handle?.dismiss());
    this.full.clear();
  }

  private post(message: Message): void {
    const failure = message.details.findLast(t => t.kind === DetailKind.Error);
    const full = Object.isUndefined(failure) ? null : FullAccounts.ofPayload(failure.payload);
    if (!Object.isUndefined(failure) && !Object.isNull(full)) {
      this.postFull(message.chatId, failure, full);
      return;
    }
    const handle = this.show(this.postOf(message.chatId, message.chatId, Resources.formatReplyFailed(message.teammateName),
      Object.isUndefined(failure) ? null : this.times.textOf(failure)));
    if (!Object.isNull(handle))
      this.posted.set(message.chatId, handle);
  }

  private postFull(chatId: string, failure: MessageDetail, full: FullAccounts): void {
    const told = this.full.get(full.key);
    if (told?.isTold(failure.createdAt) === true) {
      told.chatIds.add(chatId);
      return;
    }
    const text = Object.isNull(full.back) ? null
      : this.times.textOf(new MessageDetail(failure.sequence, failure.kind, full.back.text, full.toJson(), failure.createdAt));
    if (!Object.isUndefined(told) && Object.isNull(told.backAt)) {
      const joined = new FullNotice(full.title, text, full.backAt, [...told.chatIds, chatId], told.handle);
      if (this.refresh(full.key, joined)) {
        this.full.set(full.key, joined);
        return;
      }
    }
    const handle = this.show(this.postOf(full.key, chatId, full.title, text));
    if (!Object.isNull(handle))
      this.full.set(full.key, new FullNotice(full.title, text, full.backAt, [chatId], handle));
  }

  private refresh(key: string, notice: FullNotice): boolean {
    const [chatId] = notice.chatIds;
    return !Object.isUndefined(chatId) && notice.handle?.update(this.postOf(key, chatId, notice.title, notice.text)) === true;
  }

  private postOf(key: string, chatId: string, title: string, text: string | null): NotificationPost {
    const open = new CommandRun(QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, Resources.openChatCommand)),
      { [Resources.openChatIdArgument]: chatId });
    return new NotificationPost(QualifiedName.parse(this.kind), key, title, String.isNullOrWhitespace(text) ? null : text, NotificationSeverity.Error, open, [],
      null);
  }

  private show(post: NotificationPost): NotificationHandle | null {
    try {
      return this.context.postNotification(post);
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(this.kind, CoreResources.formatFailureKind(error)));
      return null;
    }
  }

  private get kind(): string {
    return Resources.formatQualifiedName(this.context.moduleId, Resources.replyFailedNotice);
  }

  private dismiss(chatId: string): void {
    this.close(chatId);
    for (const notice of [...this.full.values()].filter(t => t.chatIds.has(chatId))) {
      notice.handle?.dismiss();
      notice.handle = null;
    }
  }

  private forget(chatId: string): void {
    this.close(chatId);
    this.full.forEach((notice, key) => {
      const [target] = notice.chatIds;
      if (!notice.chatIds.delete(chatId) || Object.isNull(notice.handle))
        return;
      if (notice.chatIds.size === 0) {
        notice.handle.dismiss();
        this.full.delete(key);
      }
      else if (target === chatId)
        this.refresh(key, notice);
    });
  }

  private close(chatId: string): void {
    this.posted.get(chatId)?.dismiss();
    this.posted.delete(chatId);
  }
}
