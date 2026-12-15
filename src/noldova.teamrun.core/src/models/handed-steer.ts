/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageAttachment, WaitingMessage } from "@noldova/teamrun.protocol";

export class HandedSteer {
  public readonly waiting: WaitingMessage;
  public readonly replyId: string;
  public readonly replyTeammateId: string | null;
  public readonly attachments: readonly MessageAttachment[];
  public readonly accepted: boolean;
  public readonly answeredAt: string;

  public constructor(waiting: WaitingMessage, replyId: string, replyTeammateId: string | null, attachments: readonly MessageAttachment[], accepted: boolean,
    answeredAt: string) {
    this.waiting = waiting;
    this.replyId = replyId;
    this.replyTeammateId = replyTeammateId;
    this.attachments = attachments;
    this.accepted = accepted;
    this.answeredAt = answeredAt;
  }

  public get chatId(): string {
    return this.waiting.chatId;
  }
}
