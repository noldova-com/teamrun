/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { SourceMember } from "./source-member";

export class SourceRun {
  private readonly indexes: ReadonlyMap<string, number>;

  public readonly count: number;
  public readonly names: readonly string[];

  public constructor(public readonly first: Message, public readonly last: Message, public readonly members: readonly SourceMember[],
    private readonly answered: SourceMember | null) {
    this.indexes = new Map(members.map((t, index) => [t.message.id, index]));
    this.count = members.reduce((sum, t) => sum + t.lineCount, 0);
    this.names = [...new Set(members.flatMap(t => t.received.replies.map(u => u.name)))];
  }

  public get id(): string {
    return this.first.id;
  }

  public get answeredId(): string | null {
    return Object.isNull(this.answered) ? null : this.answered.message.id;
  }

  public isAnsweredLine(messageId: string, index: number): boolean {
    return !Object.isNull(this.answered) && this.answered.message.id === messageId && index === this.answered.lineCount - 1;
  }

  public memberBefore(messageId: string): SourceMember | undefined {
    return this.members[Number(this.indexes.get(messageId)) - 1];
  }
}
