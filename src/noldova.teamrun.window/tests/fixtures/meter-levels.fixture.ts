/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MeterLevels {
  public readonly meter: string[];
  public readonly text: string[];

  public constructor(meter: string[], text: string[]) {
    this.meter = meter;
    this.text = text;
  }
}
