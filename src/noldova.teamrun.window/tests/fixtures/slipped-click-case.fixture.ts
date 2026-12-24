/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SlippedClickCase {
  public readonly shown: string;
  public readonly slip: number;
  public readonly taken: number;

  public constructor(shown: string, slip: number, taken: number) {
    this.shown = shown;
    this.slip = slip;
    this.taken = taken;
  }
}
