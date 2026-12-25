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
    const limit = this.limit();
    return limit >= blocks.length ? blocks : blocks.filter((t, index) => index < limit || this.isShownClosed(t));
  }

  public begin(closed: readonly MessageBlock[], viewport: HTMLElement, blocks: () => readonly MessageBlock[]): void {
    this.stopWaiting();
    this.shownSlots = new Set(closed.flatMap(t => t instanceof MessageSlot ? [t.id] : []));
    this.limit.set(Math.ceil(viewport.clientHeight / Resources.lowestPartHeight));
    this.drawMore(blocks);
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

  private drawMore(blocks: () => readonly MessageBlock[]): void {
    this.stopWaiting = this.pacer.afterPaint(() => {
      this.limit.update(t => t + Resources.partsPerFrame);
      if (this.limit() < blocks().length)
        this.drawMore(blocks);
      else
        this.finish();
    });
  }

  private leavesRoomIn(viewport: HTMLElement, blocks: readonly MessageBlock[]): boolean {
    const limit = this.limit();
    const after = this.drawnOf(blocks).length - limit;
    const parts = [...this.row.querySelectorAll(Resources.ownPartSelector)];
    return limit < blocks.length
      && parts.slice(0, parts.length - after).slice(-1).some(t => t.getBoundingClientRect().bottom < viewport.getBoundingClientRect().bottom);
  }

  private isShownClosed(block: MessageBlock): boolean {
    return block instanceof MessageSlot ? this.shownSlots.has(block.id) : !(block instanceof MessageText && block.interim);
  }
}
