/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KeptReply {
  public readonly isKept: boolean;
  public readonly away: symbol | null;

  public constructor(isKept: boolean, away: symbol | null) {
    this.isKept = isKept;
    this.away = away;
  }
}
