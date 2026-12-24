/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EndedRowCase {
  public readonly width: string;
  public readonly size: number;
  public readonly isAnswered: boolean;

  public constructor(width: string, size: number, isAnswered: boolean) {
    this.width = width;
    this.size = size;
    this.isAnswered = isAnswered;
  }
}
