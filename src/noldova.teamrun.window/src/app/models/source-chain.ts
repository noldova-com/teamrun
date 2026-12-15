/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { SourceBlock } from "./source-block";
import type { SourceRow } from "./source-row";

export class SourceChain {
  private readonly heldBlocks: SourceBlock[] = [];
  private readonly heldWorkers: Message[] = [];

  public get blocks(): readonly SourceBlock[] {
    return this.heldBlocks;
  }

  public get workers(): readonly Message[] {
    return this.heldWorkers;
  }

  public add(block: SourceBlock): void {
    this.heldBlocks.push(block);
    if (!block.isFoldable)
      this.heldWorkers.push(block.first.message);
  }

  public addPassed(row: SourceRow): void {
    this.heldWorkers.push(row.message);
  }
}
