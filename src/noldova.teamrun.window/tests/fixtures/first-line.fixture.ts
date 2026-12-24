/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { PartReads } from "./part-reads.fixture";

export class FirstLine {
  public static middleOf(element: Element): number {
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = range.getClientRects()[0] ?? element.getBoundingClientRect();
    return box.top + box.height / 2;
  }

  public static expectShared(row: Element, name: string, others: readonly string[]): void {
    const middle = FirstLine.middleOf(PartReads.one(row, name));
    for (const other of others)
      AppearanceFixture.expectPixels(FirstLine.middleOf(PartReads.one(row, other)), middle);
  }

  public static expectSameSpace(row: Element, oneLine: Element, name: string, last: string, tolerance: number): void {
    const [box, usual] = [row.getBoundingClientRect(), oneLine.getBoundingClientRect()];
    const above = FirstLine.middleOf(PartReads.one(row, name)) - box.top;
    const usualAbove = FirstLine.middleOf(PartReads.one(oneLine, name)) - usual.top;
    const below = box.bottom - PartReads.one(row, last).getBoundingClientRect().bottom;
    const usualBelow = usual.bottom - PartReads.one(oneLine, name).getBoundingClientRect().bottom;
    AppearanceFixture.expectPixels(above, usualAbove);
    expect(Math.abs(below - usualBelow)).toBeLessThanOrEqual(tolerance);
  }

  public static expectButtonOn(row: Element, name: string, button: string): void {
    expect(Math.abs(FirstLine.middleOf(PartReads.one(row, button)) - FirstLine.middleOf(PartReads.one(row, name)))).toBeLessThan(1);
  }
}
