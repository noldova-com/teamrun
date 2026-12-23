/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SentRow {
  public readonly lead: string;
  public readonly words: string;
  public readonly text: string;
  public readonly isWhole: boolean;

  public constructor(lead: string, words: string, text: string, isWhole: boolean) {
    this.lead = lead;
    this.words = words;
    this.text = text;
    this.isWhole = isWhole;
  }
}
