/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class QuoteWayCase {
  public readonly way: string;
  public readonly quoteAsync: () => Promise<void>;

  public constructor(way: string, quoteAsync: () => Promise<void>) {
    this.way = way;
    this.quoteAsync = quoteAsync;
  }
}
