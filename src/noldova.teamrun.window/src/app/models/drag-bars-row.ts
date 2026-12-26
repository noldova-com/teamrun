/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageShape } from "@noldova/teamrun.protocol";
import type { VirtualListDragRow } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { DragBarsRoom } from "./drag-bars-room";

export class DragBarsRow {
  public readonly top: number;
  public readonly height: number;
  public readonly isPerson: boolean;
  public readonly textWidth: number | null;
  public readonly bars: readonly number[];

  public constructor(top: number, height: number, isPerson: boolean, textWidth: number | null, bars: readonly number[]) {
    this.top = top;
    this.height = height;
    this.isPerson = isPerson;
    this.textWidth = textWidth;
    this.bars = bars;
  }

  public static of(row: VirtualListDragRow, shape: MessageShape | null, room: DragBarsRoom): DragBarsRow {
    const { index, top, height } = row;
    const longest = shape?.personLineLength ?? null;
    if (Object.isNull(shape) || Object.isNull(longest))
      return new DragBarsRow(top, height, false, null,
        DragBarsRow.barsOf(index, room.linesOf(shape?.length ?? null, room.width, height - Resources.dragBarsReplyEdges)));
    const width = Math.min(room.bubbleWidth, Math.max(Resources.dragBarsLeastWidth, longest * room.letter));
    return new DragBarsRow(top, height, true, width, DragBarsRow.barsOf(index, room.linesOf(shape.length, width, height - Resources.dragBarsBubbleEdges)));
  }

  private static barsOf(index: number, lines: number): readonly number[] {
    return Array.from({ length: lines }, (_, line) => line === lines - 1 || line % Resources.dragBarsPerParagraph === Resources.dragBarsPerParagraph - 1
      ? 35 + (index * 5 + line * 11) % 50 : 94 + (index * 7 + line * 13) % 6);
  }
}
