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
import type { Event } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { ReplyWork } from "./reply-work.js";

export class WaitingAnswers implements IEventListener, Disposable {
  private readonly context: IRuntimePartContext;
  private readonly approvals: IApprovalsService;
  private readonly messages: IMessagesService;
  private readonly chats: IChatsService;
  private readonly replies: ReplyWork;
  private readonly handles: Map<string, WaitingHandle> = new Map();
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
    if (Resources.waitingAnswerEvents.has(event.name))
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
    for (const handle of this.handles.values())
      handle[Symbol.dispose]();
    this.handles.clear();
  }

  private async readAsync(): Promise<void> {
    while (this.isStale && !this.isDisposed) {
      this.isStale = false;
      try {
        const waiting = new Set((await this.approvals.listPendingAllAsync()).map(t => t.messageId));
        for (const [messageId, handle] of [...this.handles].filter(([t]) => !waiting.has(t))) {
          this.handles.delete(messageId);
          handle[Symbol.dispose]();
        }
        for (const messageId of [...waiting].filter(t => !this.handles.has(t)))
          await this.reportAsync(messageId);
        if (!this.isDisposed)
          this.replies.setWaiting(new Set(this.handles.keys()));
      }
      catch (error) {
        this.context.log.write(Resources.formatWaitingAnswersUnread(CoreResources.formatFailureKind(error)));
      }
    }
    this.reading = null;
  }

  private async reportAsync(messageId: string): Promise<void> {
    const message = await this.messages.findAsync(messageId);
    const chat = Object.isNull(message) ? null : await this.chats.findAsync(message.chatId);
    if (Object.isNull(message) || Object.isNull(chat) || this.isDisposed)
      return;
    const open = new CommandRun(QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, Resources.openChatCommand)),
      { [Resources.openChatIdArgument]: chat.id });
    this.handles.set(messageId, this.context.reportWaiting(new WaitingItem(Resources.formatWaitingAnswer(message.teammateName ?? CoreResources.someTeammate, chat.title), open)));
  }
}
