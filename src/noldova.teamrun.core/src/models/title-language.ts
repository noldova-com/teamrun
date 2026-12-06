/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class TitleLanguage {
  public static fits(title: string, opening: string): boolean {
    const script = TitleLanguage.scriptOf(title);
    if (!Object.isNull(script) && !Object.isNull(TitleLanguage.scriptOf(opening)) && Object.isNull(opening.match(script)))
      return false;
    const marked = TitleLanguage.languageOf(title);
    const words = TitleLanguage.wordsOf(opening);
    return Object.isNull(marked) || words.some(t => marked.has(t)) || !Array.from(Resources.titleLanguageWords.values()).some(t => words.some(u => t.has(u)));
  }

  private static scriptOf(text: string): RegExp | null {
    let found: RegExp | null = null;
    let most = 0;
    for (const script of Resources.titleScriptPatterns) {
      const count = text.match(script)?.length ?? 0;
      if (count > most) {
        found = script;
        most = count;
      }
    }
    return found;
  }

  private static wordsOf(text: string): readonly string[] {
    return text.toLocaleLowerCase().split(Resources.titleWordSeparatorPattern);
  }

  private static languageOf(text: string): ReadonlySet<string> | null {
    const words = TitleLanguage.wordsOf(text);
    let found: ReadonlySet<string> | null = null;
    let most = 0;
    let tied = false;
    for (const known of Resources.titleLanguageWords.values()) {
      const count = words.filter(t => known.has(t)).length;
      if (count > most) {
        found = known;
        most = count;
        tied = false;
      }
      else if (count === most && count > 0)
        tied = true;
    }
    return tied ? null : found;
  }
}
