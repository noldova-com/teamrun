/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class QuotePlace {
  public readonly start: number;
  public readonly top: number;

  private constructor(start: number, top: number) {
    this.start = start;
    this.top = top;
  }

  public static of(range: Range, area: HTMLElement): QuotePlace | null {
    const bounds = area.getBoundingClientRect();
    const line = [...range.getClientRects()].findLast(t => t.width > 0 && t.top >= bounds.top && t.bottom <= bounds.bottom);
    return Object.isUndefined(line) ? null : new QuotePlace(line.right - bounds.left, line.bottom - bounds.top);
  }
}
