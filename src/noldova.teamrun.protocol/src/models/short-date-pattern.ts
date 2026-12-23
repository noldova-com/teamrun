/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class ShortDatePattern {
  public static dateTimeOf(pattern: string): string {
    return ShortDatePattern.without(pattern, Resources.yearAndWeekdayTokens);
  }

  public static without(pattern: string, dropped: readonly string[]): string {
    const tokens = new Set<string>();
    const pieces: string[] = [];
    pattern.split(Resources.datePatternToken).forEach((text, index) => {
      const isToken = index % 2 === 1 && !text.startsWith(Resources.datePatternQuote);
      const last = pieces.at(-1);
      if (isToken)
        tokens.add(text);
      if (!isToken && !Object.isUndefined(last) && !tokens.has(last))
        pieces.splice(-1, 1, last + text);
      else if (text.length > 0)
        pieces.push(text);
    });
    const kept: string[] = [];
    let isAfterDropped = false;
    for (const piece of pieces) {
      const isSkipped = isAfterDropped && !tokens.has(piece);
      isAfterDropped = false;
      if (isSkipped)
        continue;
      if (!dropped.includes(piece)) {
        kept.push(piece);
        continue;
      }
      const before = kept.at(-1);
      if (Object.isUndefined(before) || tokens.has(before))
        isAfterDropped = true;
      else
        kept.pop();
    }
    return kept.some(t => tokens.has(t)) ? kept.join(String.empty) : Resources.defaultShortDateFormat;
  }
}
