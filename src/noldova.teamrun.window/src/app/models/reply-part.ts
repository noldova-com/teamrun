/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ReplySection } from "./reply-section";
import type { WorkRun } from "./work-run";

export class ReplyPart {
  public readonly first: Message;
  public readonly last: Message;
  public readonly groupEnd: number;

  public constructor(public readonly members: readonly Message[], public readonly workers: readonly Message[], public readonly isUnderLine: boolean = false,
    public readonly unreadBefore: number | null = null, public readonly unreadAfter: number | null = null, groupEnd: number | null = null,
    public readonly lines: readonly WorkRun[] = [], public readonly counted: readonly Message[] = members,
    public readonly joinedStart?: ReplySection) {
    this.first = members.reduce(first => first);
    this.last = members.reduce((_, member) => member);
    this.groupEnd = groupEnd ?? this.last.sequence;
  }

  public equals(other: ReplyPart): boolean {
    return this.isUnderLine === other.isUnderLine && this.unreadBefore === other.unreadBefore && this.unreadAfter === other.unreadAfter
      && ReplyPart.areSame(this.members, other.members) && ReplyPart.areSame(this.workers, other.workers) && ReplyPart.areSame(this.counted, other.counted)
      && ReplyPart.areSame(this.lines.flatMap(t => t.messages), other.lines.flatMap(t => t.messages));
  }

  public isNamedBy(message: Message): boolean {
    return !this.isUnderLine && this.first.id === message.id;
  }

  private static areSame(messages: readonly Message[], others: readonly Message[]): boolean {
    return messages.length === others.length && messages.every((t, index) => t === others[index]);
  }
}
