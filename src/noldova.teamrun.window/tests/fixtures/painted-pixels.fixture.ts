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
  private static readonly INSET: number = 20;
  private static readonly SIDE: number = 0.1;
  private static readonly TINT: number = 12;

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

  public static async reddishAtEdgeAsync(element: HTMLElement, isAtEnd: boolean, depth: number): Promise<number> {
    const { data, width, height } = await PaintedPixels.drawAsync(await page.screenshot({ element, save: false }));
    const lines = Math.ceil(depth * devicePixelRatio);
    const [side, first] = [Math.ceil(width * PaintedPixels.SIDE), isAtEnd ? height - lines : 0];
    let count = 0;
    for (let y = first; y < first + lines; y++)
      for (let x = side; x < width - side; x++) {
        const index = (y * width + x) * 4;
        const [red, green] = data.subarray(index, index + 2);
        if (Required.of(red) - Required.of(green) > PaintedPixels.TINT)
          count++;
      }
    return count;
  }

  public static async sideColorsAsync(element: HTMLElement): Promise<readonly string[]> {
    const { data, width, height } = await PaintedPixels.drawAsync(await page.screenshot({ element, save: false }));
    const [side, below] = [Math.ceil(width * PaintedPixels.SIDE), 2 * width];
    return [side, below, below + width - 1, (height - 1) * width + side].map(t => data.subarray(t * 4, t * 4 + 3).join(" "));
  }

  public static async nearEndAsync(picture: string): Promise<readonly number[]> {
    const { data, width, height } = await PaintedPixels.drawAsync(picture);
    const index = ((height - PaintedPixels.INSET) * width + width - PaintedPixels.INSET) * 4;
    return [...data.subarray(index, index + 3)];
  }

  private static async readAsync(element: HTMLElement): Promise<Uint8ClampedArray> {
    return (await PaintedPixels.drawAsync(await page.screenshot({ element, save: false }))).data;
  }

  private static async drawAsync(picture: string): Promise<ImageData> {
    const image = new Image();
    image.src = `data:image/png;base64,${picture}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const drawing = Required.of(canvas.getContext("2d"));
    drawing.drawImage(image, 0, 0);
    return drawing.getImageData(0, 0, image.width, image.height);
  }
}
