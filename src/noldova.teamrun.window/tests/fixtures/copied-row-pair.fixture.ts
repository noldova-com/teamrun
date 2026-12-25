/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CopiedRowPair {
  public readonly row: string;
  public readonly text: string;
  public readonly markdown: string;

  public constructor(row: string, text: string, markdown: string) {
    this.row = row;
    this.text = CopiedRowPair.wordsOf(text);
    this.markdown = CopiedRowPair.wordsOf(markdown);
  }

  private static wordsOf(text: string): string {
    return text.replace(/\s+/g, "");
  }
}
