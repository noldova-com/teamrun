/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { BackgroundTask, Message } from "@noldova/teamrun.protocol";

import type { FormatterService } from "../services/formatter.service";
import type { ReplySection } from "./reply-section";

export class LiveReplies {
  public constructor(private readonly formatter: FormatterService, private readonly runningOf: (chatId: string) => readonly BackgroundTask[]) {
  }

  public workingIn(replies: readonly Message[], joinedStart?: ReplySection): readonly Message[] {
    const running = new Set([...new Set(replies.map(t => t.chatId))].flatMap(t => this.runningOf(t))
      .filter(t => joinedStart?.reply.id !== t.messageId || joinedStart.containsTime(Date.parse(t.startedAt))).map(t => t.messageId));
    return replies.filter(t => !this.formatter.isWaitingForTurn(t) && (this.formatter.canStop(t) || running.has(t.id)));
  }

  public startedIn(replies: readonly Message[], source: Message | null = null, joinedStart?: ReplySection): number | null {
    const starts = replies.map(t => t.startedAt).filter(t => !Object.isNull(t));
    const whole = Object.isNull(source) ? replies : replies.map(t => t.id === source.id ? source : t);
    return starts.length === 0 || this.workingIn(whole, joinedStart).length === 0 ? null : Math.min(...starts.map(t => Date.parse(t)));
  }
}
