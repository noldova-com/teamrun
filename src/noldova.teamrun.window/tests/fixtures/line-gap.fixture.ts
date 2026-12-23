/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LineGap {
  public readonly between: string;
  public readonly size: number;

  public constructor(between: string, size: number) {
    this.between = between;
    this.size = size;
  }
}
