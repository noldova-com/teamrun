/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SlotAtTop {
  public readonly row: number;
  public readonly offset: number;

  public constructor(row: number, offset: number) {
    this.row = row;
    this.offset = offset;
  }
}
