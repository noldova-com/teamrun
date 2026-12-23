/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EarlierRead {
  public constructor(public readonly start: number, public readonly before: number) {
  }

  public get rows(): number {
    return this.before - this.start;
  }
}
