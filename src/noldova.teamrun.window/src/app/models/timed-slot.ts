/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TimedSlot {
  public readonly id: string;
  public readonly at: number;

  public constructor(id: string, at: number) {
    this.id = id;
    this.at = at;
  }
}
