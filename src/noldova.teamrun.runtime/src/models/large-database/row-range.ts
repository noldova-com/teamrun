/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RowRange {
  public readonly after: number;
  public readonly last: number;

  public constructor(after: number, last: number) {
    this.after = after;
    this.last = last;
  }
}
