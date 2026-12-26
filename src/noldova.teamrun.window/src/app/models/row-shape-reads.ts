/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageShapes } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ConversationHistorySource } from "./conversation-history-source";
import { RowShapes } from "./row-shapes";

export class RowShapeReads {
  private readonly source: ConversationHistorySource;
  private readonly read: (before: number, limit: number, abort: AbortSignal) => Promise<MessageShapes>;
  private readonly left: AbortController = new AbortController();
  private wanted: number | null = null;
  private isAsking: boolean = false;
  private hasFailed: boolean = false;

  public constructor(source: ConversationHistorySource, read: (before: number, limit: number, abort: AbortSignal) => Promise<MessageShapes>) {
    this.source = source;
    this.read = read;
  }

  private get isOver(): boolean {
    return this.hasFailed || this.left.signal.aborted;
  }

  public async readAllAsync(): Promise<void> {
    await RowShapeReads.idleAsync();
    for (let block = this.newestUnread(); !Object.isNull(block); block = this.newestUnread()) {
      await this.readBlockAsync(block);
      await RowShapeReads.idleAsync();
    }
  }

  public async askAsync(sequence: number): Promise<void> {
    this.wanted = RowShapes.blockOf(sequence);
    if (this.isAsking)
      return;
    this.isAsking = true;
    for (let block = this.takeWanted(); !Object.isNull(block); block = this.takeWanted())
      await this.readBlockAsync(block);
    this.isAsking = false;
  }

  public end(): void {
    this.left.abort();
  }

  private newestUnread(): number | null {
    return this.isOver ? null : this.source.shapes.newestUnread(this.source.length());
  }

  private takeWanted(): number | null {
    const block = this.wanted;
    this.wanted = null;
    return Object.isNull(block) || this.isOver || this.source.shapes.isRead(block, this.source.length()) ? null : block;
  }

  private async readBlockAsync(block: number): Promise<void> {
    const count = this.source.length();
    try {
      const shapes = await this.read((block + 1) * Resources.shapeBlockLength, Resources.shapeBlockLength, this.left.signal);
      if (!this.left.signal.aborted)
        this.source.shapes.hold(shapes, count);
    }
    catch {
      this.hasFailed = true;
    }
  }

  private static idleAsync(): Promise<void> {
    return new Promise(resolve => void requestIdleCallback(() => resolve()));
  }
}
