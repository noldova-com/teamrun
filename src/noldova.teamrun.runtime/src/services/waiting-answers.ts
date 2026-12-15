/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, QualifiedName, WaitingItem } from "@noldova/desktop.protocol";
import type { IRuntimePartContext, WaitingHandle } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IApprovalsService, type IChatsService, type IEventListener, type IMessagesService, Resources as CoreResources } from "@noldova/teamrun.core";
import { type Event, EventName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { ReplyWork } from "./reply-work.js";

export class WaitingAnswers implements IEventListener, Disposable {
  private readonly context: IRuntimePartContext;
  private readonly approvals: IApprovalsService;
  private readonly messages: IMessagesService;
  private readonly chats: IChatsService;
  private readonly replies: ReplyWork;
  private readonly handles: Map<string, WaitingHandle> = new Map();
  private readonly titles: Map<string, string> = new Map();
  private reading: Promise<void> | null = null;
  private isStale: boolean = false;
  private isDisposed: boolean = false;

  public constructor(context: IRuntimePartContext, approvals: IApprovalsService, messages: IMessagesService, chats: IChatsService, replies: ReplyWork) {
    this.context = context;
    this.approvals = approvals;
    this.messages = messages;
    this.chats = chats;
    this.replies = replies;
  }

  public onEvent(event: Event): void {
    if (Resources.waitingAnswerEvents.has(event.name) || event.name === EventName.StateInvalidated && (this.handles.size > 0 || !Object.isNull(this.reading)))
      void this.refresh();
  }

  public refresh(): Promise<void> {
    if (this.isDisposed)
      return Promise.resolve();
    this.isStale = true;
    this.reading ??= this.readAsync();
    return this.reading;
  }

  public [Symbol.dispose](): void {
    this.isDisposed = true;
    for (const messageId of [...this.handles.keys()])
      this.end(messageId);
  }

  private async readAsync(): Promise<void> {
    while (this.isStale && !this.isDisposed) {
      this.isStale = false;
      try {
        const items: Map<string, WaitingItem> = new Map();
        for (const messageId of new Set((await this.approvals.listPendingAllAsync()).map(t => t.messageId))) {
          const item = await this.itemOfAsync(messageId);
          if (!Object.isNull(item))
            items.set(messageId, item);
        }
        if (!this.isDisposed)
          this.report(items);
      }
      catch (error) {
        this.context.log.write(Resources.formatWaitingAnswersUnread(CoreResources.formatFailureKind(error)));
      }
    }
    this.reading = null;
  }

  private report(items: ReadonlyMap<string, WaitingItem>): void {
    for (const messageId of [...this.handles.keys()].filter(t => !items.has(t)))
      this.end(messageId);
    let isInPlace = true;
    for (const [messageId, item] of items) {
      isInPlace &&= this.titles.get(messageId) === item.title;
      if (isInPlace)
        continue;
      this.end(messageId);
      this.handles.set(messageId, this.context.reportWaiting(item));
      this.titles.set(messageId, item.title);
    }
    this.replies.setWaiting(new Set(this.handles.keys()));
  }

  private end(messageId: string): void {
    this.handles.get(messageId)?.[Symbol.dispose]();
    this.handles.delete(messageId);
    this.titles.delete(messageId);
  }

  private async itemOfAsync(messageId: string): Promise<WaitingItem | null> {
    const message = await this.messages.findAsync(messageId);
    const chat = Object.isNull(message) ? null : await this.chats.findAsync(message.chatId);
    if (Object.isNull(message) || Object.isNull(chat))
      return null;
    const open = new CommandRun(QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, Resources.openChatCommand)),
      { [Resources.openChatIdArgument]: chat.id });
    return new WaitingItem(Resources.formatWaitingAnswer(message.teammateName ?? CoreResources.someTeammate, chat.title), open);
  }
}
