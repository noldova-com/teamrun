/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, type Injector } from "@angular/core";
import { type MessageBlock, MessageSlot, MessageText } from "@noldova/ui.components.angular";

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { PaintPacerService } from "../services/paint-pacer.service";
import { OpeningPace } from "./opening-pace";

export class OpeningParts {
  private readonly row: HTMLElement;
  private readonly pace: OpeningPace;
  private readonly injector: Injector;
  private shownSlots: ReadonlySet<string> = new Set();

  public constructor(row: HTMLElement, pacer: PaintPacerService, injector: Injector) {
    this.row = row;
    this.pace = new OpeningPace(pacer);
    this.injector = injector;
  }

  public drawnOf(blocks: readonly MessageBlock[]): readonly MessageBlock[] {
    const first = this.firstOf(blocks);
    return first === blocks.length ? blocks : blocks.filter((t, index) => index < first || this.isShownClosed(t));
  }

  public begin(closed: readonly MessageBlock[], viewport: HTMLElement, blocks: () => readonly MessageBlock[], hold: (part: Element) => void): void {
    this.shownSlots = new Set(closed.flatMap(t => t instanceof MessageSlot ? [t.id] : []));
    this.pace.begin(viewport.clientHeight, () => blocks().length, () =>
      this.partsAfter(blocks()).slice(0, 1).filter(t => t.getBoundingClientRect().top < viewport.getBoundingClientRect().bottom).forEach(hold));
    afterNextRender({
      read: () => {
        if (this.leavesRoomIn(viewport, blocks()))
          this.finish();
      }
    }, { injector: this.injector });
  }

  public finish(): void {
    this.pace.finish();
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
    const limit = this.pace.limit();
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
