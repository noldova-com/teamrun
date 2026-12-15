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
import type { LineClaim } from "./line-claim";
import { SourceBlock } from "./source-block";
import { SourceChain } from "./source-chain";
import type { SourceMember } from "./source-member";
import { SourcePlace } from "./source-place";
import type { SourceRow } from "./source-row";
import { SourceRun } from "./source-run";

export class SourceArrangement {
  private readonly runsByBlock: Map<SourceBlock, SourceRun> = new Map();
  private readonly groupsById: Map<string, SourceRun> = new Map();
  private readonly linesById: Map<string, SourceRun> = new Map();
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
        last?.passed.push(row);
        continue;
      }
      if (!Object.isNull(last) && last.isFoldable && row.isFoldable) {
        last.add(row);
        continue;
      }
      if (!Object.isNull(last))
        last.next = row;
      this.blocksBefore.set(message.id, last);
      last = new SourceBlock(last, row);
      blocks.push(last);
    }
    this.members = blocks.flatMap(t => t.members);
    const runs: SourceRun[] = [];
    for (const chain of SourceArrangement.chainsOf(blocks)) {
      const run = SourceArrangement.runOf(chain);
      if (!run.isGroup && run.workers.length === 0)
        continue;
      runs.push(run);
      for (const block of chain.blocks)
        this.runsByBlock.set(block, run);
      for (const { id } of [...run.rows, ...run.workers])
        this.linesById.set(id, run);
      if (run.isGroup)
        for (const { id } of run.rows)
          this.groupsById.set(id, run);
    }
    this.runs = runs.filter(t => t.isGroup);
    this.shape = [starts.join(), ...runs.map(t => [t.answeredId, ...t.rows.map(u => u.id)].join()), [...this.answered.keys()].join()]
      .join(Resources.lineSeparator);
  }

  public lineOf(messageId: string): SourceRun | null {
    return this.linesById.get(messageId) ?? null;
  }

  public runOf(messageId: string): SourceRun | null {
    return this.groupsById.get(messageId) ?? null;
  }

  public lineBefore(messageId: string): SourceRun | null {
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

  private static chainsOf(blocks: readonly SourceBlock[]): readonly SourceChain[] {
    const chains: SourceChain[] = [];
    const joined = new Set<string>();
    let chain: SourceChain | null = null;
    for (const block of blocks) {
      const { claim } = block.first;
      const isHeld = SourceArrangement.holds(claim, joined);
      const startsPage = Object.isNull(block.before);
      if (startsPage || !block.isFoldable && !isHeld)
        chain = null;
      if (Object.isNull(chain) && (block.isFoldable || startsPage && claim?.isStartHeld === false)) {
        chain = new SourceChain();
        chains.push(chain);
      }
      if (Object.isNull(chain))
        continue;
      chain.add(block);
      if (isHeld)
        joined.add(block.first.message.id);
      for (const row of block.passed)
        if (SourceArrangement.holds(row.claim, joined)) {
          chain.addPassed(row);
          joined.add(row.message.id);
        }
    }
    return chains;
  }

  private static holds(claim: LineClaim | null, joined: ReadonlySet<string>): boolean {
    return !Object.isNull(claim) && (!claim.isStartHeld || Object.isNull(claim.originId) || joined.has(claim.originId));
  }

  private static runOf(chain: SourceChain): SourceRun {
    const members = chain.blocks.flatMap(t => t.members);
    const next = chain.blocks.at(-1)?.next ?? null;
    const answered = members.find(t => t.message.id === next?.message.inReplyTo);
    return new SourceRun(members, chain.blocks.filter(t => !t.isFoldable).map(t => t.first), chain.workers, Object.isUndefined(answered) ? null : answered);
  }
}
