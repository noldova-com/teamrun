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
  private readonly stats: Set<Element> = new Set();
  private readonly sizes: ResizeObserver = new ResizeObserver(t => this.refit(t));

  public watchLine(line: ICutLine, row: Element): void {
    this.rows.set(line, row);
    this.sizes.observe(row);
  }

  public leaveLine(line: ICutLine, row: Element): void {
    this.rows.delete(line);
    if (this.linesIn([row]).length === 0)
      this.sizes.unobserve(row);
  }

  public watchStats(button: HTMLElement): void {
    this.stats.add(button);
    this.sizes.observe(button);
  }

  public leaveStats(button: HTMLElement, statsRow: HTMLElement): void {
    this.stats.delete(button);
    this.sizes.unobserve(button);
    statsRow.style.removeProperty(Resources.statsWidthProperty);
    const lines = this.linesBeside([statsRow]);
    if (lines.length > 0)
      afterNextRender({
        write: () => this.stillShown(lines).forEach(t => t.writeWhole()),
        read: () => this.stillShown(lines).forEach(t => t.cut())
      }, { injector: this.injector });
  }

  private refit(entries: readonly ResizeObserverEntry[]): void {
    const resized = entries.filter(t => !this.stats.has(t.target)).flatMap(({ target }) =>
      this.linesIn([target]).filter(t => !t.isCutFor(target.getBoundingClientRect())));
    const stats = entries.filter(t => this.stats.has(t.target));
    for (const { target, borderBoxSize } of stats)
      for (const { inlineSize } of borderBoxSize)
        target.closest<HTMLElement>(Resources.statsRowSelector)?.style.setProperty(Resources.statsWidthProperty, `${inlineSize}px`);
    LineFitService.fit([...new Set([...resized, ...this.linesBeside(stats.map(t => t.target))])]);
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
