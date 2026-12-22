/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { page } from "vitest/browser";

import { Required } from "./required.fixture";

export class PaintedPixels {
  public static async countAsync(element: HTMLElement, color: string): Promise<number> {
    const patch = document.body.appendChild(document.createElement("div"));
    patch.style.cssText = `width: 20px; height: 20px; forced-color-adjust: none; background: ${color}`;
    const painted = await PaintedPixels.readAsync(patch).finally(() => patch.remove());
    const wanted = painted.subarray(painted.length / 2, painted.length / 2 + 3);
    const data = await PaintedPixels.readAsync(element);
    let count = 0;
    for (let index = 0; index < data.length; index += 4)
      if (wanted.every((t, channel) => Math.abs(t - (data[index + channel] ?? Number.NaN)) <= 48))
        count++;
    return count;
  }

  private static async readAsync(element: HTMLElement): Promise<Uint8ClampedArray> {
    const image = new Image();
    image.src = `data:image/png;base64,${await page.screenshot({ element, save: false })}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const drawing = Required.of(canvas.getContext("2d"));
    drawing.drawImage(image, 0, 0);
    return drawing.getImageData(0, 0, image.width, image.height).data;
  }
}
