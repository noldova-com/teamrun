/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { MessageShape, MessageShapes } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { RowShapeBlock } from "./row-shape-block";

export class RowShapes {
  private readonly blocks: Map<number, RowShapeBlock> = new Map();
  private readonly revisionSignal: WritableSignal<number> = signal(0);

  public readonly revision: Signal<number> = this.revisionSignal.asReadonly();

  public static blockOf(sequence: number): number {
    return Math.floor(sequence / Resources.shapeBlockLength);
  }

  public at(sequence: number): MessageShape | null {
    this.revision();
    return this.blocks.get(RowShapes.blockOf(sequence))?.shapes[sequence % Resources.shapeBlockLength] ?? null;
  }

  public isRead(block: number, count: number): boolean {
    return (this.blocks.get(block)?.end ?? 0) >= Math.min(count, (block + 1) * Resources.shapeBlockLength);
  }

  public newestUnread(count: number): number | null {
    for (let block = RowShapes.blockOf(count - 1); block >= 0; block--)
      if (!this.isRead(block, count))
        return block;
    return null;
  }

  public hold(read: MessageShapes, count: number): void {
    const block = RowShapes.blockOf(read.start);
    this.blocks.set(block, new RowShapeBlock(read.messages, Math.min(count, (block + 1) * Resources.shapeBlockLength)));
    this.revisionSignal.update(t => t + 1);
  }

  public dropFrom(sequence: number): void {
    for (const block of [...this.blocks.keys()].filter(t => t >= RowShapes.blockOf(sequence)))
      this.blocks.delete(block);
    this.revisionSignal.update(t => t + 1);
  }
}
