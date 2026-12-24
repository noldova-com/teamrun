/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

import type { DocsSectionLink } from "./docs-section-link.ts";

export class DocsSectionLinks {
  private static readonly PAGE_END: RegExp = /\/$/u;
  private static readonly ANCHOR_START: string = "#";

  private readonly site: string;
  private readonly sections: Set<string> = new Set();
  private readonly links: DocsSectionLink[] = [];

  public constructor(site: string) {
    this.site = site;
  }

  public addSections(page: string, anchors: readonly string[]): void {
    for (const anchor of anchors)
      this.sections.add(this.locate(`${page}${DocsSectionLinks.ANCHOR_START}${encodeURIComponent(anchor)}`));
  }

  public addLinks(links: readonly DocsSectionLink[]): void {
    this.links.push(...links);
  }

  public findMissing(): readonly string[] {
    return this.links.filter(t => !this.sections.has(this.locate(t.target))).map(t => `${t.page} links to ${t.target}, a section the built site doesn't have.`);
  }

  private locate(link: string): string {
    const address = new URL(link, this.site);
    return `${address.origin}${address.pathname.replace(DocsSectionLinks.PAGE_END, String.empty)}${decodeURIComponent(address.hash)}`;
  }
}
