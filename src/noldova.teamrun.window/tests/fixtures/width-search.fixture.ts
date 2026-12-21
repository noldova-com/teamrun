/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WidthSearch {
  private static readonly widths: number = 60;

  public static async firstAsync(row: string, start: number, matchesAsync: (width: number) => Promise<boolean>): Promise<number> {
    const tried = Array.from({ length: WidthSearch.widths }, (_, index) => start - index);
    for (const width of tried)
      if (await matchesAsync(width))
        return width;
    throw new Error(`The row "${row}" offers no button at any width from ${String(start)} px down to ${String(start - WidthSearch.widths + 1)} px.`);
  }
}
