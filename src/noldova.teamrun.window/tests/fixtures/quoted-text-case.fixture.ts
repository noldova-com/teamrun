/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class QuotedTextCase {
  public readonly kind: string;
  public readonly markdown: string;
  public readonly quote: string;

  public constructor(kind: string, markdown: string, quote: string) {
    this.kind = kind;
    this.markdown = markdown;
    this.quote = quote;
  }
}
