/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class LightTextWidth {
  private readonly pen: CanvasRenderingContext2D | null = document.createElement(Resources.canvasTag).getContext(Resources.canvasContext);
  private readonly font: string;
  private readonly spacing: string;

  public constructor(element: Element) {
    const style = getComputedStyle(element);
    this.font = style.font;
    this.spacing = style.letterSpacing;
  }

  public growth(from: string, to: string): number {
    if (from === to)
      return 0;
    if (Object.isNull(this.pen))
      return Number.POSITIVE_INFINITY;
    this.pen.font = this.font;
    this.pen.letterSpacing = this.spacing;
    return this.pen.measureText(to).width - this.pen.measureText(from).width;
  }
}
