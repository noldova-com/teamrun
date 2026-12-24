/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ResultLengthCase {
  public readonly length: number;
  public readonly isWholeAtOnce: boolean;

  public constructor(length: number, isWholeAtOnce: boolean) {
    this.length = length;
    this.isWholeAtOnce = isWholeAtOnce;
  }
}
