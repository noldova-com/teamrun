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

export class DrawnRow {
  private readonly row: HTMLElement;
  private readonly viewport: HTMLElement;
  private readonly rows: IRowReveal;
  private readonly injector: Injector;

  public constructor(row: HTMLElement, viewport: HTMLElement, rows: IRowReveal, injector: Injector) {
    this.row = row;
    this.viewport = viewport;
    this.rows = rows;
    this.injector = injector;
  }

  public placeNext(moves: number | undefined, place: () => void): void {
    afterNextRender({
      write: () => {
        const scrolled = this.viewport.scrollTop;
        const left = new AbortController();
        const drawn = new ResizeObserver(() => {
          left.abort();
          if (this.rows.moves() === moves && !this.rows.isReaderAtEnd())
            place();
        });
        left.signal.addEventListener("abort", () => drawn.disconnect(), { once: true });
        this.viewport.addEventListener("scroll", () => {
          if (this.viewport.scrollTop !== scrolled)
            left.abort();
        }, { signal: left.signal });
        drawn.observe(this.row);
      }
    }, { injector: this.injector });
  }
}
