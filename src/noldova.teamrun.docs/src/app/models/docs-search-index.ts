/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { DocsCatalog } from "./docs-catalog";
import { DocsOutline } from "./docs-outline";
import type { DocsPage } from "./docs-page";
import { DocsSearchResult } from "./docs-search-result";
import { DocsSearchSection } from "./docs-search-section";
import { DocsSearchSnippetPart } from "./docs-search-snippet-part";

export class DocsSearchIndex {
  private static readonly LOCALE: string = "en";
  private static readonly WORDS: RegExp = /\S+/gu;
  private static readonly LINE: RegExp = /\r?\n/u;
  private static readonly FENCE: RegExp = /^\s*(?:```|~~~)/u;
  private static readonly PAGE_TITLE: RegExp = /^# /u;
  private static readonly SECTION_HEADING: RegExp = /^#{2,3} +(.+?)[ #]*$/u;
  private static readonly IMAGE: RegExp = /!\[[^\]]*\]\([^)]*\)/gu;
  private static readonly LINK: RegExp = /\[([^\]]*)\]\([^)]*\)/gu;
  private static readonly MARKS: RegExp = /\*\*|__|`|(?<![\p{L}\p{N}])[*_]|[*_](?![\p{L}\p{N}])/gu;
  private static readonly BLOCK_START: RegExp = /^\s*(?:>\s?|[-*+]\s+|\d+\.\s+|#{4,6}\s+)/u;
  private static readonly TABLE_RULE: RegExp = /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/u;
  private static readonly TABLE_BAR: RegExp = /\s*\|\s*/gu;
  private static readonly SPACES: RegExp = /\s+/gu;
  private static readonly SPECIAL: RegExp = /[.*+?^${}()|[\]\\]/gu;
  private static readonly WORD_EDGE: RegExp = /\s/u;
  private static readonly SNIPPET_LEAD: number = 40;
  private static readonly SNIPPET_LENGTH: number = 160;
  private static readonly ELLIPSIS: string = "…";
  private static readonly SPACE: string = " ";
  private static readonly ID_SEPARATOR: string = "-";
  private static readonly FIRST_SUFFIX: number = 1;

  public static readonly catalog: DocsSearchIndex = new DocsSearchIndex(DocsCatalog.pages);

  public readonly sections: readonly DocsSearchSection[];

  public constructor(pages: readonly DocsPage[]) {
    this.sections = pages.flatMap(t => DocsSearchIndex.sectionsOf(t));
  }

  // Each page once, at its best section: every word, in any order, in its title, then in a heading, then anywhere, with the most hits first.
  public search(query: string): readonly DocsSearchResult[] {
    const words = query.toLocaleLowerCase(DocsSearchIndex.LOCALE).match(DocsSearchIndex.WORDS) ?? [];
    if (words.length === 0)
      return [];
    const best = new Map<DocsPage, { section: DocsSearchSection; rank: number; hits: number }>();
    for (const section of this.sections) {
      const rank = section.rankOf(words);
      if (Object.isNull(rank))
        continue;
      const hits = section.hitsOf(words);
      const held = best.get(section.page);
      if (Object.isUndefined(held) || rank < held.rank || (rank === held.rank && hits > held.hits))
        best.set(section.page, { section, rank, hits });
    }
    return [...best.values()]
      .sort((a, b) => a.rank - b.rank || (a.rank === DocsSearchSection.TEXT_RANK ? b.hits - a.hits : 0))
      .map(({ section, rank }) => rank === DocsSearchSection.TITLE_RANK
        ? new DocsSearchResult(section.page, null, null, DocsSearchIndex.snippetOf(this.openingOf(section.page), words))
        : new DocsSearchResult(section.page, section.heading, section.fragment, DocsSearchIndex.snippetOf(section.text, words)));
  }

  private openingOf(page: DocsPage): string {
    return this.sections.find(t => t.page === page && t.text !== String.empty)?.text ?? String.empty;
  }

  private static sectionsOf(page: DocsPage): readonly DocsSearchSection[] {
    const group = Resources.groupLabels[page.group];
    const sections: DocsSearchSection[] = [];
    const taken = new Set<string>();
    let heading: string | null = null;
    let fragment: string | null = null;
    let lines: string[] = [];
    let isInCode = false;
    for (const line of page.text.split(DocsSearchIndex.LINE)) {
      if (DocsSearchIndex.FENCE.test(line)) {
        isInCode = !isInCode;
        continue;
      }
      const match = isInCode ? null : DocsSearchIndex.SECTION_HEADING.exec(line);
      if (Object.isNull(match)) {
        if (isInCode || !DocsSearchIndex.PAGE_TITLE.test(line))
          lines.push(line);
        continue;
      }
      sections.push(new DocsSearchSection(page, group, heading, fragment, DocsSearchIndex.plainOf(lines)));
      heading = DocsSearchIndex.inlineOf(String(match[1]));
      fragment = DocsSearchIndex.freeId(DocsOutline.idOf(heading), taken);
      lines = [];
    }
    sections.push(new DocsSearchSection(page, group, heading, fragment, DocsSearchIndex.plainOf(lines)));
    return sections;
  }

  // The id the page gives the heading, as DocsOutline does: its words, then -1, -2 and so on for a repeat on the page.
  private static freeId(base: string, taken: Set<string>): string {
    let id = base;
    for (let suffix = DocsSearchIndex.FIRST_SUFFIX; taken.has(id); suffix++)
      id = `${base}${DocsSearchIndex.ID_SEPARATOR}${suffix}`;
    taken.add(id);
    return id;
  }

  private static plainOf(lines: readonly string[]): string {
    return lines
      .filter(t => !DocsSearchIndex.TABLE_RULE.test(t))
      .map(t => DocsSearchIndex.inlineOf(t.replace(DocsSearchIndex.BLOCK_START, String.empty).replace(DocsSearchIndex.TABLE_BAR, DocsSearchIndex.SPACE)))
      .join(DocsSearchIndex.SPACE)
      .replace(DocsSearchIndex.SPACES, DocsSearchIndex.SPACE)
      .trim();
  }

  private static inlineOf(markdown: string): string {
    return markdown
      .replace(DocsSearchIndex.IMAGE, String.empty)
      .replace(DocsSearchIndex.LINK, "$1")
      .replace(DocsSearchIndex.MARKS, String.empty)
      .trim();
  }

  // A stretch of the text from a little before its first hit, cut at spaces, with every hit marked.
  private static snippetOf(text: string, words: readonly string[]): readonly DocsSearchSnippetPart[] {
    const lower = text.toLocaleLowerCase(DocsSearchIndex.LOCALE);
    const hits = words.map(t => lower.indexOf(t)).filter(t => t >= 0);
    let start = Math.max(0, (hits.length === 0 ? 0 : Math.min(...hits)) - DocsSearchIndex.SNIPPET_LEAD);
    while (start > 0 && !DocsSearchIndex.WORD_EDGE.test(text.charAt(start - 1)))
      start--;
    let end = Math.min(text.length, start + DocsSearchIndex.SNIPPET_LENGTH);
    while (end < text.length && !DocsSearchIndex.WORD_EDGE.test(text.charAt(end)))
      end++;
    const stretch = [start > 0 ? DocsSearchIndex.ELLIPSIS : String.empty, text.slice(start, end).trim(), end < text.length ? DocsSearchIndex.ELLIPSIS : String.empty].join(String.empty);
    const alternatives = [...words].sort((a, b) => b.length - a.length).map(t => t.replace(DocsSearchIndex.SPECIAL, "\\$&"));
    return stretch.split(new RegExp(`(${alternatives.join("|")})`, "giu"))
      .map((t, index) => new DocsSearchSnippetPart(t, index % 2 === 1))
      .filter(t => t.text !== String.empty);
  }
}
