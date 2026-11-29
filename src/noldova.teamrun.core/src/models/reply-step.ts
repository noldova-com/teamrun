/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReplyStep {
  public readonly hop: number;
  public readonly turns: number;

  public constructor(hop: number, turns: number) {
    this.hop = hop;
    this.turns = turns;
  }
}
