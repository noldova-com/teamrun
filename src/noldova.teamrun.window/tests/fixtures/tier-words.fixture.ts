/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TierWords {
  public readonly tier: string;
  public readonly words: string;

  public constructor(tier: string, words: string) {
    this.tier = tier;
    this.words = words;
  }
}
