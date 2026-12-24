/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SearchHitCase {
  public readonly index: number;
  public readonly phrase: string;

  public constructor(index: number, phrase: string) {
    this.index = index;
    this.phrase = phrase;
  }
}
