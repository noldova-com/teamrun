/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeldRow<T> {
  public readonly row: T;
  public readonly isGone: boolean;

  public constructor(row: T, isGone: boolean) {
    this.row = row;
    this.isGone = isGone;
  }
}
