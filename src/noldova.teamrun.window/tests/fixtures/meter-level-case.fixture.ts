/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MeterLevelCase {
  public readonly percent: number;
  public readonly hour: number;

  public constructor(percent: number, hour: number) {
    this.percent = percent;
    this.hour = hour;
  }
}
