/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DocsPage } from "./docs-page";

export class DocsSearchSection {
  public static readonly TITLE_RANK: number = 0;
  public static readonly HEADING_RANK: number = 1;
  public static readonly TEXT_RANK: number = 2;

  private static readonly LOCALE: string = "en";

  public readonly page: DocsPage;
  public readonly heading: string | null;
  public readonly fragment: string | null;
  public readonly text: string;
  private readonly pageTerms: string;
  private readonly headingTerms: string;
  private readonly lowerText: string;

  public constructor(page: DocsPage, group: string, heading: string | null, fragment: string | null, text: string) {
    this.page = page;
    this.heading = heading;
    this.fragment = fragment;
    this.text = text;
    this.pageTerms = `${page.title} ${group}`.toLocaleLowerCase(DocsSearchSection.LOCALE);
    this.headingTerms = (heading ?? String.empty).toLocaleLowerCase(DocsSearchSection.LOCALE);
    this.lowerText = text.toLocaleLowerCase(DocsSearchSection.LOCALE);
  }

  public rankOf(words: readonly string[]): number | null {
    if (words.every(t => this.pageTerms.includes(t)))
      return DocsSearchSection.TITLE_RANK;
    if (!Object.isNull(this.heading) && words.every(t => this.headingTerms.includes(t)))
      return DocsSearchSection.HEADING_RANK;
    return words.every(t => this.pageTerms.includes(t) || this.headingTerms.includes(t) || this.lowerText.includes(t)) ? DocsSearchSection.TEXT_RANK : null;
  }

  public hitsOf(words: readonly string[]): number {
    return words.reduce((count, word) => count + this.lowerText.split(word).length - 1, 0);
  }
}
