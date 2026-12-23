/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class RowBand {
  public constructor(public readonly left: string, public readonly right: string, public readonly colors: readonly string[]) {
  }

  public static of(row: HTMLElement): RowBand {
    const cells = [...row.children];
    const first = Required.of(cells[0]);
    const last = Required.of(cells.at(-1));
    const start = getComputedStyle(first, "::before");
    const end = getComputedStyle(last, "::after");
    const left = first.getBoundingClientRect().left + Number.parseFloat(start.left);
    const right = last.getBoundingClientRect().left + Number.parseFloat(end.left) + Number.parseFloat(end.width);
    return new RowBand(left.toFixed(1), right.toFixed(1), [...new Set([...cells.map(t => getComputedStyle(t).backgroundColor), start.backgroundColor, end.backgroundColor])]);
  }

  public static around(table: HTMLElement, room: number, color: string): RowBand {
    const box = table.getBoundingClientRect();
    return new RowBand((box.left - room).toFixed(1), (box.right + room).toFixed(1), [color]);
  }
}
