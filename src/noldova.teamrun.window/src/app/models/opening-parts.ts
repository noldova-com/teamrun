/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, type Injector, signal, type WritableSignal } from "@angular/core";
import { type MessageBlock, MessageSlot, MessageText } from "@noldova/ui.components.angular";

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { PaintPacerService } from "../services/paint-pacer.service";

export class OpeningParts {
  private readonly row: HTMLElement;
  private readonly pacer: PaintPacerService;
  private readonly injector: Injector;
  private readonly limit: WritableSignal<number> = signal(Number.POSITIVE_INFINITY);
  private shownSlots: ReadonlySet<string> = new Set();
  private stopWaiting: () => void = () => undefined;

  public constructor(row: HTMLElement, pacer: PaintPacerService, injector: Injector) {
    this.row = row;
    this.pacer = pacer;
    this.injector = injector;
  }

  public drawnOf(blocks: readonly MessageBlock[]): readonly MessageBlock[] {
    const first = this.firstOf(blocks);
    return first === blocks.length ? blocks : blocks.filter((t, index) => index < first || this.isShownClosed(t));
  }

  public begin(closed: readonly MessageBlock[], viewport: HTMLElement, blocks: () => readonly MessageBlock[], hold: (part: Element) => void): void {
    this.stopWaiting();
    this.shownSlots = new Set(closed.flatMap(t => t instanceof MessageSlot ? [t.id] : []));
    this.limit.set(Math.ceil(viewport.clientHeight / Resources.lowestPartHeight));
    this.drawMore(viewport, blocks, hold);
    afterNextRender({
      read: () => {
        if (this.leavesRoomIn(viewport, blocks()))
          this.finish();
      }
    }, { injector: this.injector });
  }

  public finish(): void {
    this.stopWaiting();
    this.limit.set(Number.POSITIVE_INFINITY);
  }

  private drawMore(viewport: HTMLElement, blocks: () => readonly MessageBlock[], hold: (part: Element) => void): void {
    this.stopWaiting = this.pacer.afterPaint(() => {
      this.partsAfter(blocks()).slice(0, 1).filter(t => t.getBoundingClientRect().top < viewport.getBoundingClientRect().bottom).forEach(hold);
      this.limit.update(t => t + Resources.partsPerFrame);
      if (this.limit() < blocks().length)
        this.drawMore(viewport, blocks, hold);
      else
        this.finish();
    });
  }

  private leavesRoomIn(viewport: HTMLElement, blocks: readonly MessageBlock[]): boolean {
    const parts = this.ownParts();
    return this.firstOf(blocks) < blocks.length && parts.slice(0, parts.length - this.partsAfter(blocks).length).slice(-1)
      .some(t => t.getBoundingClientRect().bottom < viewport.getBoundingClientRect().bottom);
  }

  private partsAfter(blocks: readonly MessageBlock[]): readonly Element[] {
    const after = this.drawnOf(blocks).slice(this.firstOf(blocks));
    const parts = this.ownParts();
    return parts.slice(parts.length - after.filter((t, index) => !OpeningParts.isText(t) || !OpeningParts.isText(after[index - 1])).length);
  }

  private ownParts(): readonly Element[] {
    return [...this.row.querySelectorAll(Resources.ownPartSelector)];
  }

  private firstOf(blocks: readonly MessageBlock[]): number {
    const limit = this.limit();
    return limit >= blocks.length ? blocks.length : blocks.slice(0, limit).findLastIndex(t => !OpeningParts.isHiddenClosed(t)) + 1;
  }

  private isShownClosed(block: MessageBlock): boolean {
    return block instanceof MessageSlot ? this.shownSlots.has(block.id) : !OpeningParts.isHiddenClosed(block);
  }

  private static isHiddenClosed(block: MessageBlock): boolean {
    return block instanceof MessageText && block.interim;
  }

  private static isText(block: MessageBlock | undefined): boolean {
    return block instanceof MessageText;
  }
}
