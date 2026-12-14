/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { SourceLine } from "./source-line";
import type { SourceMember } from "./source-member";
import type { SourceRow } from "./source-row";
import { SourceTally } from "./source-tally";

export class SourceRun {
  private readonly indexes: ReadonlyMap<string, number>;

  public readonly all: SourceTally;
  public readonly hidden: SourceTally;
  public readonly replies: readonly Message[];
  public readonly rows: readonly Message[];

  public constructor(public readonly members: readonly SourceMember[], replies: readonly SourceRow[], private readonly answered: SourceMember | null) {
    const lines = members.flatMap(t => t.received.replies.map(u => new SourceLine(t.message, u.name)));
    const last = lines.findLastIndex(t => t.message === answered?.message);
    this.all = new SourceTally(lines, replies);
    this.hidden = new SourceTally(lines.filter((_, index) => index !== last), replies);
    this.replies = replies.map(t => t.message);
    this.rows = [...members.map(t => t.message), ...this.replies].sort((a, b) => a.sequence - b.sequence);
    this.indexes = new Map(members.map((t, index) => [t.message.id, index]));
  }

  public get id(): string {
    return this.all.first.id;
  }

  public get answeredId(): string | null {
    return Object.isNull(this.answered) ? null : this.answered.message.id;
  }

  public isAnsweredLine(messageId: string, index: number): boolean {
    return !Object.isNull(this.answered) && this.answered.message.id === messageId && index === this.answered.lineCount - 1;
  }

  public followsReply(messageId: string): boolean {
    const before = this.rows[this.rows.findIndex(t => t.id === messageId) - 1];
    return !Object.isUndefined(before) && this.replies.includes(before);
  }

  public memberBefore(messageId: string): SourceMember | undefined {
    return this.members[Number(this.indexes.get(messageId)) - 1];
  }
}
