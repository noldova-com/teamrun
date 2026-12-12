/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

// A text cut around the first place a search matches it, so the page can mark the match; no match leaves the whole text before it.
export class InstructionMatch {
  public readonly before: string;
  public readonly match: string;
  public readonly after: string;

  public constructor(before: string, match: string, after: string) {
    this.before = before;
    this.match = match;
    this.after = after;
  }

  public static of(text: string, query: string): InstructionMatch {
    const index = query.length === 0 ? -1 : text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
    if (index < 0)
      return new InstructionMatch(text, String.empty, String.empty);
    return new InstructionMatch(text.slice(0, index), text.slice(index, index + query.length), text.slice(index + query.length));
  }
}
