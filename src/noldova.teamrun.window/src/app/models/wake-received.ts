/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WakeChat } from "./wake-chat";
import type { WakeReply } from "./wake-reply";
import type { WakeTask } from "./wake-task";

export class WakeReceived {
  public constructor(public readonly chatId: string | null, public readonly replies: readonly WakeReply[], public readonly end: string | null,
    public readonly task: WakeTask | null, public readonly chats: readonly WakeChat[] = [], public readonly count: number = 1,
    public readonly tasks: readonly WakeTask[] = Object.isNull(task) ? [] : [task]) {
  }

  public isChatReply(): boolean {
    return !Object.isNull(this.chatId) && this.tasks.length === 0 && Object.isNull(this.end) && this.replies.some(t => !Object.isNull(t.text));
  }

  public repliesHolding(phrase: string | null): readonly number[] {
    const wanted = phrase?.trim().toLowerCase() ?? String.empty;
    const holding = this.replies.flatMap((t, index) => wanted.length > 0 && t.text?.toLowerCase().includes(wanted) === true ? [index] : []);

    return holding.length > 0 ? holding : this.replies.map((_, index) => index);
  }
}
