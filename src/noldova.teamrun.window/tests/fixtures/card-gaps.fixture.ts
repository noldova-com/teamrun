/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CardGaps {
  public readonly text: number;
  public readonly footer: number;
  public readonly expected: number;

  public constructor(text: number, footer: number, expected: number) {
    this.text = text;
    this.footer = footer;
    this.expected = expected;
  }
}
