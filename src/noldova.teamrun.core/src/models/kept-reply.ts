/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KeptReply {
  public readonly replyId: string;
  public readonly hop: number;
  public readonly turns: number;

  public constructor(replyId: string, hop: number, turns: number) {
    this.replyId = replyId;
    this.hop = hop;
    this.turns = turns;
  }
}
