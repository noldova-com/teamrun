/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class RowWords {
  private static readonly rounding: number = 0.5;

  public static areCut(words: HTMLElement, rowSelector: string, arrowSelector: string): boolean {
    const row = words.closest(rowSelector);
    if (Object.isNull(row))
      return false;
    const { left, right } = words.getBoundingClientRect();
    let end = right;
    for (let beside = words.nextElementSibling; !Object.isNull(beside); beside = beside.nextElementSibling)
      if (!beside.matches(arrowSelector) && getComputedStyle(beside).position !== "absolute")
        end = beside.getBoundingClientRect().right;
    const room = row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingInlineEnd) - left - (end - right);
    return words.scrollWidth + RowWords.rounding > room;
  }
}
