/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ImageLoadWait {
  public readonly count: number;
  public readonly settle: () => void;

  public constructor(count: number, settle: () => void) {
    this.count = count;
    this.settle = settle;
  }
}
