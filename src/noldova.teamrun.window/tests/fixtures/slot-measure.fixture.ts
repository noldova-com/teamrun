/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SlotMeasure {
  public readonly height: number;
  public readonly atEnd: boolean;

  public constructor(height: number, atEnd: boolean) {
    this.height = height;
    this.atEnd = atEnd;
  }
}
