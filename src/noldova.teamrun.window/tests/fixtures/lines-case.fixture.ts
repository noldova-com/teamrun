/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LinesCase {
  public readonly when: string;
  public readonly mine: string;
  public readonly theirs: string;

  public constructor(when: string, mine: string, theirs: string) {
    this.when = when;
    this.mine = mine;
    this.theirs = theirs;
  }
}
