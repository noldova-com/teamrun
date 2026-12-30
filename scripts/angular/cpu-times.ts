/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CpuTimes {
  public readonly busy: number;
  public readonly total: number;

  public constructor(busy: number, total: number) {
    this.busy = busy;
    this.total = total;
  }
}
