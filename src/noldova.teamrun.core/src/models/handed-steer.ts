/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageAttachment, WaitingMessage } from "@noldova/teamrun.protocol";

import { SteerOutcome } from "../enums/steer-outcome.js";

export class HandedSteer {
  public readonly waiting: WaitingMessage;
  public readonly replyId: string;
  public readonly replyTeammateId: string | null;
  public readonly attachments: readonly MessageAttachment[];
  public readonly outcome: SteerOutcome;
  public readonly answeredAt: string;

  public constructor(waiting: WaitingMessage, replyId: string, replyTeammateId: string | null, attachments: readonly MessageAttachment[], outcome: SteerOutcome,
    answeredAt: string) {
    this.waiting = waiting;
    this.replyId = replyId;
    this.replyTeammateId = replyTeammateId;
    this.attachments = attachments;
    this.outcome = outcome;
    this.answeredAt = answeredAt;
  }

  public get chatId(): string {
    return this.waiting.chatId;
  }

  public get accepted(): boolean {
    return this.outcome === SteerOutcome.Accepted;
  }

  public get isHeld(): boolean {
    return this.outcome === SteerOutcome.Held;
  }
}
