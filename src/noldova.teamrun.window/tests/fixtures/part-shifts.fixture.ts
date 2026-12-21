/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { HistoryView } from "./history-view.fixture";
import { Required } from "./required.fixture";
import type { WatchedPart } from "./watched-part.fixture";

export class PartShifts {
  private readonly places: Map<string, (number | null)[]> = new Map();
  private readonly tick: HTMLElement = document.createElement("div");
  private observer: ResizeObserver | null = null;
  private frame: number = 0;

  private constructor(private readonly root: () => Element | null, private readonly parts: readonly WatchedPart[]) {
    this.tick.style.cssText = "position: absolute; height: 1px; width: 1px";
  }

  public static duringAsync(view: HistoryView, parts: readonly WatchedPart[], change: () => Promise<void>): Promise<readonly string[]> {
    return PartShifts.readAsync(new PartShifts(() => view.viewport(), parts), parts, change);
  }

  public static inWindowAsync(parts: readonly WatchedPart[], change: () => Promise<void>): Promise<readonly string[]> {
    return PartShifts.readAsync(new PartShifts(() => null, parts), parts, change);
  }

  private static async readAsync(shifts: PartShifts, parts: readonly WatchedPart[], change: () => Promise<void>): Promise<readonly string[]> {
    document.body.append(shifts.tick);
    await shifts.lookAsync();
    shifts.watch();
    try {
      await change();
    } finally {
      cancelAnimationFrame(shifts.frame);
      shifts.observer?.disconnect();
      shifts.tick.remove();
    }
    await shifts.lookAsync();
    return parts.map(t => `${t.name} ${shifts.describe(t)}`);
  }

  private watch(): void {
    this.observer?.disconnect();
    this.observer = new ResizeObserver(() => void this.lookAsync());
    this.observer.observe(this.tick);
    this.frame = requestAnimationFrame(() => this.watch());
  }

  private lookAsync(): Promise<void> {
    const found = new Map(this.parts.map(t => [t, t.find() ?? null]));
    return new Promise<void>(resolve => {
      const seen = new IntersectionObserver(entries => {
        seen.disconnect();
        for (const [part, element] of found) {
          const entry = entries.find(t => t.target === element);
          const place = Object.isUndefined(entry) ? null : part.placeIn(entry.boundingClientRect, Required.of(entry.rootBounds));
          this.places.set(part.name, [...this.places.get(part.name) ?? [], place]);
        }
        resolve();
      }, { root: this.root() });
      for (const element of [this.tick, ...found.values()])
        if (!Object.isNull(element))
          seen.observe(element);
    });
  }

  private describe(part: WatchedPart): string {
    const places = Required.of(this.places.get(part.name));
    const shown = places.filter(t => !Object.isNull(t));
    if (shown.length === 0)
      return "never shows";
    const gone = shown.length === places.length ? "" : `, missing in ${places.length - shown.length} of ${places.length} frames`;
    const largest = Math.max(...shown.map(t => Math.abs(t - Required.of(shown[0]))));
    return `${largest < 1 ? "0" : largest.toFixed(1)} px${gone}`;
  }
}
