/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RequestFrame {
  public readonly end: number;
  public readonly covered: number;
  public readonly isShown: boolean;

  public constructor(end: number, covered: number, isShown: boolean) {
    this.end = end;
    this.covered = covered;
    this.isShown = isShown;
  }
}
