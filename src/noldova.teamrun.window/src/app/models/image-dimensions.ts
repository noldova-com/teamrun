/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ImageHeaderReader, type ShownSize } from "@noldova/teamrun.protocol";

export class ImageDimensions {
  public readonly width: number;
  public readonly height: number;

  public constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  public static ofData(data: string): ImageDimensions | null {
    const header = ImageHeaderReader.readBase64(data);
    return Object.isNull(header) ? null : new ImageDimensions(header.shownWidth, header.shownHeight);
  }

  public static ofShown(size: ShownSize | null): ImageDimensions | null {
    return Object.isNull(size) ? null : new ImageDimensions(size.width, size.height);
  }

  public get ratio(): number {
    return this.width / this.height;
  }

  public get length(): number {
    return Math.max(this.width, this.height);
  }

  public withLength(length: number): ImageDimensions {
    const scale = length / this.length;
    return new ImageDimensions(this.width * scale, this.height * scale);
  }
}
