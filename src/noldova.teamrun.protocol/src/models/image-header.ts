/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ImageHeader {
  public readonly mediaType: string;
  public readonly width: number;
  public readonly height: number;
  public readonly density: number | null;

  public constructor(mediaType: string, width: number, height: number, density: number | null = null) {
    this.mediaType = mediaType;
    this.width = width;
    this.height = height;
    this.density = density;
  }

  public get shownWidth(): number {
    return this.width / (this.density ?? 1);
  }

  public get shownHeight(): number {
    return this.height / (this.density ?? 1);
  }
}
