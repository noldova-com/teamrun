/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { SourceBlock } from "./source-block";
import type { SourceMember } from "./source-member";
import { SourcePlace } from "./source-place";
import type { SourceRow } from "./source-row";
import { SourceRun } from "./source-run";

export class SourceArrangement {
  private readonly runsById: Map<string, SourceRun> = new Map();
  private readonly blocksBefore: Map<string, SourceBlock | null> = new Map();
  private readonly emptyReplies: Map<string, readonly Message[]> = new Map();
  private readonly answered: Map<string, Message> = new Map();

  public readonly runs: readonly SourceRun[];
  public readonly members: readonly SourceMember[];
  public readonly shape: string;

  public constructor(rows: readonly SourceRow[]) {
    const starts: number[] = [];
    const blocks: SourceBlock[] = [];
    let next = -1;
    let last: SourceBlock | null = null;
    for (const row of rows) {
      const { message, answers } = row;
      if (message.sequence !== next) {
        starts.push(message.sequence);
        last = null;
      }
      next = message.sequence + 1;
      if (!Object.isNull(answers)) {
        this.answered.set(message.id, answers);
        this.emptyReplies.set(answers.id, [...this.emptyRepliesTo(answers.id), message]);
      }
      if (row.isPassed) {
        this.blocksBefore.set(message.id, last);
        continue;
      }
      if (!Object.isNull(last) && last.isFoldable && row.isFoldable) {
        last.add(row);
        continue;
      }
      if (!Object.isNull(last))
        last.next = message;
      this.blocksBefore.set(message.id, last);
      last = new SourceBlock(last, row);
      blocks.push(last);
    }
    this.members = blocks.flatMap(t => t.members);
    this.runs = blocks.filter(t => t.isFoldable && t.lineCount >= Resources.minimumGroupedMessages).map(t => SourceArrangement.runOf(t));
    for (const run of this.runs)
      for (const member of run.members)
        this.runsById.set(member.message.id, run);
    this.shape = [starts.join(), ...this.runs.map(t => [t.answeredId, ...t.members.map(u => u.message.id)].join()), [...this.answered.keys()].join()]
      .join(Resources.lineSeparator);
  }

  public runOf(messageId: string): SourceRun | null {
    return this.runsById.get(messageId) ?? null;
  }

  public placeOf(messageId: string): SourcePlace {
    const block = this.blocksBefore.get(messageId) ?? null;
    if (Object.isNull(block))
      return new SourcePlace(0, null);
    const { before, lineCount } = block;
    return new SourcePlace(lineCount, lineCount === 0 ? block.lastAuthored : Object.isNull(before) ? null : before.lastAuthored);
  }

  public emptyRepliesTo(messageId: string): readonly Message[] {
    return this.emptyReplies.get(messageId) ?? [];
  }

  public answeredBy(messageId: string): Message | null {
    return this.answered.get(messageId) ?? null;
  }

  private static runOf(block: SourceBlock): SourceRun {
    const { first, last, members, next } = block;
    const answered = members.find(t => t.message.id === next?.inReplyTo);
    return new SourceRun(first.message, last.message, members, Object.isUndefined(answered) ? null : answered);
  }
}
