/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextRange } from "@noldova/desktop.window";

import { Resources } from "../../resources";

export class SearchMatch {
  public static rangeOf(text: string | null, query: string | null): TextRange | null {
    if (Object.isNull(text) || Object.isNull(query) || String.isNullOrWhitespace(query))
      return null;
    const left = query.startsWith(Resources.searchSpace);
    const right = query.endsWith(Resources.searchSpace);
    const word = query.slice(left ? 1 : 0, right ? -1 : undefined).toLowerCase();
    const value = text.toLowerCase();
    for (let start = value.indexOf(word); start >= 0; start = value.indexOf(word, start + 1)) {
      const end = start + word.length;
      if (end <= text.length && (!left || start === 0 || Resources.searchBoundary.test(value.charAt(start - 1)))
        && (!right || end === value.length || Resources.searchBoundary.test(value.charAt(end))))
        return new TextRange(start, word.length);
    }
    return null;
  }
}
