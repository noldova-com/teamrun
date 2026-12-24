/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepMoveCase {
  public readonly name: string;
  public readonly after: string;
  public readonly moved: number;

  public constructor(name: string, after: string, moved: number) {
    this.name = name;
    this.after = after;
    this.moved = moved;
  }
}
