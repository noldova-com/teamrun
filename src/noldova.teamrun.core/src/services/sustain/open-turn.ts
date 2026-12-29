/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenTurn {
  public readonly index: number;
  public readonly size: number;

  public constructor(index: number, size: number) {
    this.index = index;
    this.size = size;
  }
}
