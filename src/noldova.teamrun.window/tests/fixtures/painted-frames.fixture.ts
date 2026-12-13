/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class PaintedFrames {
  public readonly places: readonly number[];
  public readonly heights: readonly number[];

  public constructor(places: readonly number[], heights: readonly number[]) {
    this.places = places;
    this.heights = heights;
  }
}
