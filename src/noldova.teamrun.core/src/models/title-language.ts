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
    const language = TitleLanguage.languageOf(title);
    const asked = TitleLanguage.languageOf(opening);
    return Object.isNull(language) || Object.isNull(asked) || language === asked;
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

  private static languageOf(text: string): string | null {
    const words = text.toLocaleLowerCase().split(Resources.titleWordSeparatorPattern);
    let found: string | null = null;
    let most = 0;
    let tied = false;
    for (const [language, known] of Resources.titleLanguageWords) {
      const count = words.filter(t => known.has(t)).length;
      if (count > most) {
        found = language;
        most = count;
        tied = false;
      }
      else if (count === most && count > 0)
        tied = true;
    }
    return tied ? null : found;
  }
}
