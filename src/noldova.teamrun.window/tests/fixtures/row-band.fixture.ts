/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class RowBand {
  private static readonly unpainted: string = "rgba(0, 0, 0, 0)";

  public constructor(public readonly left: string, public readonly right: string, public readonly colors: readonly string[]) {
  }

  public static of(row: HTMLElement): RowBand {
    const cells = [...row.children];
    const band = getComputedStyle(Required.of(cells[0]), "::before");
    const left = row.getBoundingClientRect().left + Number.parseFloat(band.left);
    const right = left + Number.parseFloat(band.width);
    const painted = cells.map(t => getComputedStyle(t).backgroundColor).filter(t => t !== RowBand.unpainted);
    return new RowBand(left.toFixed(1), right.toFixed(1), [...new Set([band.backgroundColor, ...painted])]);
  }

  public static around(table: HTMLElement, room: number, color: string): RowBand {
    const box = table.getBoundingClientRect();
    return new RowBand((box.left - room).toFixed(1), (box.right + room).toFixed(1), [color]);
  }
}
