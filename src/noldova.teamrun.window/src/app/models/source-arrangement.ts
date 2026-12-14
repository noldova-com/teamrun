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
import { NoteRows } from "./note-rows";
import { SourceBlock } from "./source-block";
import type { SourceMember } from "./source-member";
import { SourcePlace } from "./source-place";
import type { SourceRow } from "./source-row";
import { SourceRun } from "./source-run";

export class SourceArrangement {
  private readonly runsByBlock: Map<SourceBlock, SourceRun> = new Map();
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
        last.next = row;
      if (row.isWake)
        SourceArrangement.continueReply(last);
      this.blocksBefore.set(message.id, last);
      last = new SourceBlock(last, row);
      blocks.push(last);
    }
    this.members = blocks.flatMap(t => t.members);
    const runs: SourceRun[] = [];
    for (const chain of SourceArrangement.chainsOf(blocks)) {
      if (chain.reduce((sum, t) => sum + t.lineCount, 0) < Resources.minimumGroupedMessages)
        continue;
      const run = SourceArrangement.runOf(chain);
      runs.push(run);
      for (const block of chain)
        this.runsByBlock.set(block, run);
      for (const { id } of run.rows)
        this.runsById.set(id, run);
    }
    this.runs = runs;
    this.shape = [starts.join(), ...this.runs.map(t => [t.answeredId, ...t.rows.map(u => u.id)].join()), [...this.answered.keys()].join()]
      .join(Resources.lineSeparator);
  }

  public runOf(messageId: string): SourceRun | null {
    return this.runsById.get(messageId) ?? null;
  }

  public runBefore(messageId: string): SourceRun | null {
    const block = this.blocksBefore.get(messageId) ?? null;
    return Object.isNull(block) ? null : this.runsByBlock.get(block) ?? null;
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

  private static chainsOf(blocks: readonly SourceBlock[]): readonly (readonly SourceBlock[])[] {
    const chains: SourceBlock[][] = [];
    let chain: SourceBlock[] = [];
    for (const block of blocks) {
      if (Object.isNull(block.before) || !block.isFoldable && (block.sentCount === 0 || block.isContinued))
        chain = [];
      if (chain.length === 0 && block.isFoldable)
        chains.push(chain);
      if (chain.length > 0 || block.isFoldable)
        chain.push(block);
    }
    return chains;
  }

  private static continueReply(last: SourceBlock | null): void {
    let block = last;
    while (!Object.isNull(block) && NoteRows.isLine(block.first.message))
      block = block.before;
    if (!Object.isNull(block))
      block.isContinued = true;
  }

  private static runOf(chain: readonly SourceBlock[]): SourceRun {
    const members = chain.flatMap(t => t.members);
    const next = chain.at(-1)?.next ?? null;
    const answered = members.find(t => t.message.id === next?.message.inReplyTo);
    return new SourceRun(members, chain.filter(t => !t.isFoldable).map(t => t.first), Object.isUndefined(answered) ? null : answered);
  }
}
