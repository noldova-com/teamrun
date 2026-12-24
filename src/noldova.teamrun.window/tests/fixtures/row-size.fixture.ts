/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

export class RowSize {
  public static expectHeight(row: Element): void {
    AppearanceFixture.expectPixels(row.getBoundingClientRect().height, AppearanceFixture.measureLook("row-height"));
  }

  public static expectCorners(row: Element, corner: string = "row-radius", part: string | null = null): void {
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(row, part).borderTopLeftRadius), AppearanceFixture.measureLook(corner));
  }

  public static expectGap(upper: Element, lower: Element, gap: string = "row-gap"): void {
    AppearanceFixture.expectPixels(lower.getBoundingClientRect().top - upper.getBoundingClientRect().bottom, AppearanceFixture.measureLook(gap));
  }

  public static expectGapAnswers(upper: Element, lower: Element): void {
    upper.scrollIntoView({ block: "center" });
    const box = upper.getBoundingClientRect();
    const middle = (box.bottom + lower.getBoundingClientRect().top) / 2;
    const reached = [box.left + 1, box.left + box.width / 2, box.right - 1].map(t => document.elementFromPoint(t, middle));
    expect(reached.map(t => upper.contains(t) || lower.contains(t))).toEqual([true, true, true]);
  }
}
