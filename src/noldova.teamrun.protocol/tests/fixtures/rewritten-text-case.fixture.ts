/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RewrittenTextCase {
  public readonly text: string;
  public readonly expected: string;

  public constructor(text: string, expected: string) {
    this.text = text;
    this.expected = expected;
  }
}
