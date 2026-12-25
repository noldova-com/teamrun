/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, type Injector } from "@angular/core";

import "@noldova/context.core";

import type { IRowReveal } from "../interfaces/i-row-reveal";

export class PressedLine {
  private readonly row: HTMLElement;
  private readonly viewport: HTMLElement;
  private readonly rows: IRowReveal;
  private readonly middle: number;

  public constructor(row: HTMLElement, viewport: HTMLElement, rows: IRowReveal, line: Element) {
    this.row = row;
    this.viewport = viewport;
    this.rows = rows;
    this.middle = PressedLine.middleOf(line);
  }

  public keep(index: number, find: () => Element | null, injector: Injector): void {
    afterNextRender({
      write: () => {
        const line = find();
        if (!Object.isNull(line))
          this.place(index, PressedLine.middleOf(line) - this.middle);
      }
    }, { injector });
  }

  private place(index: number, moved: number): void {
    if (Math.abs(moved) >= 0.5)
      this.rows.placeAt(index, this.row.getBoundingClientRect().top - this.viewport.getBoundingClientRect().top - moved);
  }

  private static middleOf(line: Element): number {
    const { top, bottom } = line.getBoundingClientRect();
    return (top + bottom) / 2;
  }
}
