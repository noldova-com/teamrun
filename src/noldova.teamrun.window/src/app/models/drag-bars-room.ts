/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class DragBarsRoom {
  public readonly width: number;
  public readonly line: number;
  public readonly letter: number;

  public constructor(width: number, line: number, letter: number) {
    this.width = width;
    this.line = line;
    this.letter = letter;
  }

  public static of(column: HTMLElement): DragBarsRoom {
    const { fontSize, lineHeight } = getComputedStyle(column);
    return new DragBarsRoom(column.clientWidth, Number.parseFloat(lineHeight), Number.parseFloat(fontSize) * Resources.dragBarsLetterWidth);
  }

  public get bubbleWidth(): number {
    return this.width * Resources.dragBarsBubbleShare - 2 * Resources.dragBarsBubblePadding;
  }

  public linesOf(length: number | null, width: number, height: number): number {
    const most = Math.floor(height / (this.line + Resources.dragBarsGap / Resources.dragBarsPerParagraph));
    const wanted = Object.isNull(length) ? most : Math.ceil(length * this.letter / width);
    return Math.max(1, Math.min(most, wanted));
  }
}
