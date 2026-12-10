/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PaneWidthCase {
  public readonly width: number;
  public readonly bars: boolean;

  public constructor(width: number, bars: boolean) {
    this.width = width;
    this.bars = bars;
  }
}
