/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CountedSize {
  public readonly size: number;
  public readonly countedAt: number;

  public constructor(size: number, countedAt: number) {
    this.size = size;
    this.countedAt = countedAt;
  }
}
