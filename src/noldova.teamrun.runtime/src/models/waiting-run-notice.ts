/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { NotificationHandle } from "@noldova/desktop.runtime";
import { type AutomationRun, AutomationRunState, type Message, MessageStatus } from "@noldova/teamrun.protocol";

export class WaitingRunNotice {
  private readonly chatId: string;
  private readonly replyId: string | null;
  private readonly post: () => NotificationHandle | null;
  private questionId: string | null = null;
  private state: AutomationRunState = AutomationRunState.Working;
  private isWaiting: boolean = false;
  private handle: NotificationHandle | null = null;

  public constructor(chatId: string, replyId: string | null, post: () => NotificationHandle | null) {
    this.chatId = chatId;
    this.replyId = replyId;
    this.post = post;
  }

  public follow({ state }: AutomationRun): void {
    if (state === this.state)
      return;
    this.state = state;
    this.change(state === AutomationRunState.WaitsForPerson);
  }

  public followReply({ id, inReplyTo, status }: Message): void {
    if (id === this.replyId)
      this.questionId = inReplyTo;
    if (id === this.replyId || !Object.isNull(inReplyTo) && inReplyTo === this.questionId)
      this.change(status === MessageStatus.AwaitingApproval);
  }

  public dismissIn(chatId: string): void {
    if (chatId === this.chatId)
      this.dismiss();
  }

  public dismiss(): void {
    this.handle?.dismiss();
    this.handle = null;
  }

  private change(isWaiting: boolean): void {
    if (isWaiting === this.isWaiting)
      return;
    this.isWaiting = isWaiting;
    this.dismiss();
    if (isWaiting)
      this.handle = this.post();
  }
}
