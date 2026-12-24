/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DrawnRow } from "./drawn-row.fixture";
import { HistoryView } from "./history-view.fixture";

export class FastScroll {
  private readonly viewport: HTMLElement;

  public constructor(viewport: HTMLElement) {
    this.viewport = viewport;
  }

  public async flickAsync(steps: number, pixelsPerMillisecond: number): Promise<void> {
    let last = performance.now();
    for (let step = 0; step < steps; step++) {
      await HistoryView.renderedFrameAsync();
      const now = performance.now();
      this.viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      this.viewport.scrollTop += pixelsPerMillisecond * (now - last);
      last = now;
    }
    await HistoryView.renderedFrameAsync();
  }

  public rows(): ReadonlyMap<string, DrawnRow> {
    return new Map(this.slots().map(t => [t.dataset["nolRow"] ?? "", new DrawnRow(t)]));
  }

  public replaced(before: ReadonlyMap<string, DrawnRow>): number {
    return [...this.rows()].filter(([row, now]) => before.has(row) && before.get(row)?.element !== now.element).length;
  }

  public moved(before: ReadonlyMap<string, DrawnRow>): readonly string[] {
    return [...this.rows()].flatMap(([row, now]) => {
      const was = before.get(row);
      return was === undefined || Math.abs(was.top - now.top) < 0.5 && Math.abs(was.height - now.height) < 0.5 ? []
        : [`${row}: ${was.top} ${was.height} is ${now.top} ${now.height}`];
    });
  }

  public missing(): number {
    const view = this.viewport.getBoundingClientRect();
    return Math.round(this.slots().map(t => t.getBoundingClientRect())
      .reduce((left, t) => left - Math.max(0, Math.min(t.bottom, view.bottom) - Math.max(t.top, view.top)), view.height));
  }

  private slots(): readonly HTMLElement[] {
    return [...this.viewport.querySelectorAll<HTMLElement>("[data-nol-row]")];
  }
}
