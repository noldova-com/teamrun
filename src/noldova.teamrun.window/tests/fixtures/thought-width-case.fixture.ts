/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ThoughtWidthCase {
  public readonly width: number;
  public readonly hasLine: boolean;

  public constructor(width: number, hasLine: boolean) {
    this.width = width;
    this.hasLine = hasLine;
  }
}
