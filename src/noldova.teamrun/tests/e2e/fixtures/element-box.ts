/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, expect } from "playwright/test";

import type { IElementRect } from "../interfaces/i-element-rect.ts";

export class ElementBox {
  public static readonly TOLERANCE_REM: number = 0.05;

  public readonly left: number;
  public readonly right: number;
  public readonly top: number;
  public readonly bottom: number;

  public constructor(left: number, right: number, top: number, bottom: number) {
    this.left = left;
    this.right = right;
    this.top = top;
    this.bottom = bottom;
  }

  public static async ofAsync(locator: Locator): Promise<ElementBox> {
    const box = await locator.evaluate((t): IElementRect => {
      const rect = t.getBoundingClientRect();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { left: rect.left / rem, right: rect.right / rem, top: rect.top / rem, bottom: rect.bottom / rem };
    });
    return new ElementBox(box.left, box.right, box.top, box.bottom);
  }

  public static expectAt(actual: number, expected: number, what: string): void {
    expect(Math.abs(actual - expected), `${what}: ${actual} rem against ${expected} rem`).toBeLessThan(ElementBox.TOLERANCE_REM);
  }
}
