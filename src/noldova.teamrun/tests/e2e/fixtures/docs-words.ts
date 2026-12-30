/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JSHandle, Page } from "playwright/test";

export class DocsWords {
  private static readonly RULES: Readonly<Record<string, string>> = {
    "\\b[A-Z][a-z]{2} \\d{1,2}, \\d{4}(?=, \\d{1,2}:\\d{2}\\s[AP]M\\b)": "Dec 16, 2026",
    "\\b\\d{1,2}:\\d{2}(?=\\s[AP]M\\b)": "10:24",
    "(?<=\\b10:24\\s)[AP]M\\b": "AM",
    "(?<=\\bLast backup: .*, )\\d+(?:\\.\\d)? [KMG]B\\b": "1.2 MB",
    "^(?:now|\\d{1,2} min)$": "2 min",
    "(?<=\\bWork(?:ed|ing) for )\\d+s\\b": "4s",
    "(?:\\/[^\\s\\/]+)+\\/tre-[A-Za-z0-9]{6}\\b": "/tmp/tre-000000",
    "\\btre-[A-Za-z0-9]{6}\\b": "tre-000000",
    "\\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\b": "01a00000-0000-7000-8000-000000000000"
  };

  public static async holdAsync(page: Page): Promise<JSHandle<MutationObserver>> {
    return page.evaluateHandle(rules => {
      const patterns = Object.entries(rules).map(([source, words]) => ({ pattern: new RegExp(source, "gu"), words }));
      const write = (): void => {
        const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
          const held = patterns.reduce((text, t) => text.replace(t.pattern, t.words), node.nodeValue ?? "");
          if (held !== node.nodeValue)
            node.nodeValue = held;
        }
      };
      write();
      const watched = new MutationObserver(write);
      watched.observe(document.body, { subtree: true, childList: true, characterData: true });
      return watched;
    }, DocsWords.RULES);
  }

  public static async releaseAsync(observer: JSHandle<MutationObserver>): Promise<void> {
    await observer.evaluate(t => t.disconnect());
    await observer.dispose();
  }
}
