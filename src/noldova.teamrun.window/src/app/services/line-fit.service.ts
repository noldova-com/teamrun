/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, EnvironmentInjector, inject, Injectable } from "@angular/core";
import "@noldova/context.core";

import type { ICutLine } from "../interfaces/i-cut-line";
import { Resources } from "../../resources";

@Injectable({ providedIn: "root" })
export class LineFitService {
  private readonly injector: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly rows: Map<ICutLine, Element> = new Map();
  private readonly rowSizes: ResizeObserver = new ResizeObserver(t => this.refit(t));
  private readonly statsSizes: ResizeObserver = new ResizeObserver(t => this.reserve(t));

  public watchLine(line: ICutLine, row: Element): void {
    this.rows.set(line, row);
    this.rowSizes.observe(row);
  }

  public leaveLine(line: ICutLine, row: Element): void {
    this.rows.delete(line);
    if (this.linesIn([row]).length === 0)
      this.rowSizes.unobserve(row);
  }

  public watchStats(button: HTMLElement): void {
    this.statsSizes.observe(button);
  }

  public leaveStats(button: HTMLElement, statsRow: HTMLElement): void {
    this.statsSizes.unobserve(button);
    statsRow.style.removeProperty(Resources.statsWidthProperty);
    const lines = this.linesBeside([statsRow]);
    if (lines.length > 0)
      afterNextRender({
        write: () => this.stillShown(lines).forEach(t => t.writeWhole()),
        read: () => this.stillShown(lines).forEach(t => t.cut())
      }, { injector: this.injector });
  }

  private refit(entries: readonly ResizeObserverEntry[]): void {
    LineFitService.fit(entries.flatMap(({ target }) => this.linesIn([target]).filter(t => !t.isCutFor(target.getBoundingClientRect()))));
  }

  private reserve(entries: readonly ResizeObserverEntry[]): void {
    for (const { target, borderBoxSize } of entries)
      for (const { inlineSize } of borderBoxSize)
        target.closest<HTMLElement>(Resources.statsRowSelector)?.style.setProperty(Resources.statsWidthProperty, `${inlineSize}px`);
    LineFitService.fit(this.linesBeside(entries.map(t => t.target)));
  }

  private linesBeside(parts: readonly Element[]): readonly ICutLine[] {
    return this.linesIn(parts.map(t => t.closest(Resources.cutNamesRowSelector)));
  }

  private linesIn(rows: readonly (Element | null)[]): readonly ICutLine[] {
    return [...this.rows].filter(([, row]) => rows.includes(row)).map(([line]) => line);
  }

  private stillShown(lines: readonly ICutLine[]): readonly ICutLine[] {
    return lines.filter(t => this.rows.get(t)?.isConnected);
  }

  private static fit(lines: readonly ICutLine[]): void {
    lines.forEach(t => t.writeWhole());
    lines.forEach(t => t.cut());
  }
}
