/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

export class RowInView {
  public static expect(page: Element, row: Element, name: string, facts: string): void {
    const [room, title, under] = [page, PartReads.one(row, name), PartReads.one(row, facts)].map(t => t.getBoundingClientRect());
    const buttons = [...row.querySelectorAll("button.nol-button-secondary")].map(t => t.getBoundingClientRect());
    const last = Required.of(buttons.at(-1));
    expect(Math.abs(last.right - Required.of(room).right)).toBeLessThanOrEqual(1);
    expect(Math.min(...buttons.map(t => t.left))).toBeGreaterThanOrEqual(Required.of(title).right);
    expect(Required.of(under).top).toBeGreaterThanOrEqual(Required.of(title).bottom - 1);
    expect(Math.abs(Required.of(under).left - Required.of(title).left)).toBeLessThanOrEqual(1);
  }
}
