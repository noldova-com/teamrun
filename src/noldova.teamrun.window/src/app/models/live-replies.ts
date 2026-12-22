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

export class LiveReplies {
  public constructor(private readonly formatter: FormatterService, private readonly runningOf: (chatId: string) => readonly BackgroundTask[]) {
  }

  public workingIn(replies: readonly Message[]): readonly Message[] {
    const running = new Set([...new Set(replies.map(t => t.chatId))].flatMap(t => this.runningOf(t)).map(t => t.messageId));
    return replies.filter(t => !this.formatter.isWaitingForTurn(t) && (this.formatter.canStop(t) || running.has(t.id)));
  }

  public startedIn(replies: readonly Message[]): number | null {
    const starts = replies.map(t => t.startedAt).filter(t => !Object.isNull(t));
    return starts.length === 0 || this.workingIn(replies).length === 0 ? null : Math.min(...starts.map(t => Date.parse(t)));
  }
}
