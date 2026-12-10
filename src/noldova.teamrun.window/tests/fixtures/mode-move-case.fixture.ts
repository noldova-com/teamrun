/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class ModeMoveCase {
  public readonly name: string;
  public readonly moves: boolean;
  public readonly mode: string | null;

  public constructor(name: string, moves: boolean, mode: string | null) {
    this.name = name;
    this.moves = moves;
    this.mode = mode;
  }
}
