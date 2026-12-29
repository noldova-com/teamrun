/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { AccessibilityFixture } from "./accessibility.fixture";
import { PaintedPixels } from "./painted-pixels.fixture";

export class CoveredEdge {
  private static readonly EDGE: number = 2;
  private static readonly FADED: string = "nol-window-faded";
  private static readonly ZOOMS: readonly number[] = [1, 1.25];
  private static readonly PARTS: readonly number[] = [0, 0.25, 0.5, 0.75];

  public static async expectTopAsync(scroller: HTMLElement, moved: HTMLElement, rows: string, depth: number = CoveredEdge.EDGE): Promise<void> {
    await CoveredEdge.expectAsync(scroller, moved, rows, false, depth);
  }

  public static async expectBottomAsync(scroller: HTMLElement, moved: HTMLElement, rows: string, depth: number = CoveredEdge.EDGE): Promise<void> {
    await CoveredEdge.expectAsync(scroller, moved, rows, true, depth);
  }

  public static fade(): void {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    document.body.classList.add(CoveredEdge.FADED);
  }

  public static unfade(): void {
    document.body.classList.remove(CoveredEdge.FADED);
    AppearanceFixture.reset();
  }

  public static expectClearOfScrollbar(stripped: HTMLElement, scroller: HTMLElement): void {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    try {
      const strip = Number.parseFloat(getComputedStyle(stripped, "::after").width);
      const scrollbar = Number.parseFloat(getComputedStyle(scroller, "::-webkit-scrollbar").width);
      expect(scrollbar).toBeGreaterThan(0);
      expect(scroller.offsetWidth - strip).toBeCloseTo(scrollbar, 1);
    }
    finally {
      AppearanceFixture.reset();
    }
  }

  private static async expectAsync(scroller: HTMLElement, moved: HTMLElement, rows: string, isAtEnd: boolean, depth: number): Promise<void> {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const paint = document.head.appendChild(document.createElement("style"));
    paint.textContent = `${rows} { background: rgb(255, 0, 0) !important; forced-color-adjust: none !important; }`;
    const shown: string[] = [];
    try {
      for (const zoom of CoveredEdge.ZOOMS)
        for (const part of CoveredEdge.PARTS) {
          moved.style.zoom = String(zoom);
          moved.style.marginTop = `${part}px`;
          await AccessibilityFixture.framesAsync(2);
          const count = await PaintedPixels.reddishAtEdgeAsync(scroller, isAtEnd, depth);
          if (count > 0)
            shown.push(`${count} pixels at ${part}px and a zoom of ${zoom}`);
        }
    }
    finally {
      paint.remove();
      moved.style.zoom = "";
      moved.style.marginTop = "";
      if (!document.body.classList.contains(CoveredEdge.FADED))
        AppearanceFixture.reset();
    }
    expect(shown).toEqual([]);
  }
}
