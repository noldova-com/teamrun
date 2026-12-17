/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { LineClaim } from "./line-claim";
import type { SourceBlock } from "./source-block";

export class SourceChain {
  private readonly joined: Set<string> = new Set();
  private readonly heldBlocks: SourceBlock[] = [];
  private readonly heldWorkers: Message[] = [];

  public constructor(private readonly startsPage: boolean) {
  }

  public get blocks(): readonly SourceBlock[] {
    return this.heldBlocks;
  }

  public get workers(): readonly Message[] {
    return this.heldWorkers;
  }

  public holds(claim: LineClaim | null): boolean {
    return !Object.isNull(claim) && (claim.isStartHeld ? this.joined.has(claim.startId) : this.startsPage);
  }

  public add(block: SourceBlock): void {
    this.heldBlocks.push(block);
    if (!block.isFoldable)
      this.work(block.first.message);
    for (const { message } of block.members)
      this.joined.add(message.id);
    for (const row of block.passed)
      if (this.holds(row.claim))
        this.work(row.message);
  }

  private work(reply: Message): void {
    this.heldWorkers.push(reply);
    this.joined.add(reply.id);
  }
}
