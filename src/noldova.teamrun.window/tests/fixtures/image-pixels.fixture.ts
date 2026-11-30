/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class ImagePixels {
  public static png(width: number, height: number, fill: string = "transparent"): string {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const drawing = Required.of(canvas.getContext("2d"));
    drawing.fillStyle = fill;
    drawing.fillRect(0, 0, width, height);
    const url = canvas.toDataURL("image/png");
    return url.slice(url.indexOf(",") + 1);
  }
}
