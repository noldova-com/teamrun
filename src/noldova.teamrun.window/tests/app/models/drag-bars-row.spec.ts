/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageShape } from "@noldova/teamrun.protocol";
import { VirtualListDragRow } from "@noldova/ui.components.angular";

import { DragBarsRoom } from "../../../src/app/models/drag-bars-room";
import { DragBarsRow } from "../../../src/app/models/drag-bars-row";

describe("DragBarsRow", () => {
  const room = new DragBarsRoom(700, 20, 7);
  const of = (height: number, shape: MessageShape | null, index: number = 3): DragBarsRow => DragBarsRow.of(new VirtualListDragRow(index, -40, height, false, false), shape, room);

  it("draws as many lines as a reply's text has at the column's width, and no more than its row holds", () => {
    const [short, long, unread, low] = [new MessageShape("t", 250, null), new MessageShape("t", 90_000, null), null, new MessageShape("t", 0, null)].map((t, index) =>
      of(index === 3 ? 20 : 260, t));

    expect([short, long, unread, low].map(t => t?.bars.length)).toEqual([3, 10, 10, 1]);
    expect([short?.top, short?.height, short?.isPerson, short?.textWidth]).toEqual([-40, 260, false, null]);
  });

  it("makes a person's message as wide as its longest line, within the bubble's limits", () => {
    const widths = [20, 2, 500].map(t => of(160, new MessageShape("t", t, t))).map(t => [t.isPerson, Math.round(t.textWidth ?? 0), t.bars.length]);

    expect(widths).toEqual([[true, 140, 1], [true, 40, 1], [true, 458, 5]]);
  });

  it("ends each paragraph and each text with a shorter line, the same for a row each time", () => {
    const { bars } = of(260, null);

    expect(bars.map(t => t < 90)).toEqual([false, false, false, true, false, false, false, true, false, true]);
    expect(bars.every(t => t >= 35 && t < 100)).toBe(true);
    expect(of(260, null).bars).toEqual(bars);
    expect(of(260, null, 4).bars).not.toEqual(bars);
  });
});
