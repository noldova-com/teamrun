/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, type Message, MessageDetail, ReplyPlan } from "@noldova/teamrun.protocol";

export class PlanApproval {
  public readonly reply: Message;
  public readonly approved: Message;
  public readonly teammateId: string;

  private readonly title: string;
  private readonly text: string | null;
  private readonly createdAt: string;

  public constructor(reply: Message, title: string, text: string | null, teammateId: string) {
    this.reply = reply;
    this.title = title;
    this.text = text;
    this.createdAt = new Date().toISOString();
    this.approved = reply.withDetail(this.stepOf(true));
    this.teammateId = teammateId;
  }

  public hasLaterSteps(stored: Message): boolean {
    return stored.details.length > this.approved.details.length;
  }

  public withdrawnFrom(stored: Message): Message {
    const step = this.stepOf(false);
    return stored.withDetails(this.hasLaterSteps(stored) ? stored.details.map(t => t.sequence === step.sequence ? step : t)
      : stored.details.filter(t => t.sequence !== step.sequence));
  }

  private stepOf(isApproved: boolean): MessageDetail {
    return new MessageDetail(this.reply.details.length, DetailKind.Plan, this.title, new ReplyPlan([], null, this.text, false, isApproved).toJson(),
      this.createdAt);
  }
}
