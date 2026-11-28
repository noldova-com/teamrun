/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { DocsPage } from "./docs-page";
import type { DocsSearchSnippetPart } from "./docs-search-snippet-part";

export class DocsSearchResult {
  public readonly page: DocsPage;
  public readonly heading: string | null;
  public readonly fragment: string | null;
  public readonly snippet: readonly DocsSearchSnippetPart[];

  public constructor(page: DocsPage, heading: string | null, fragment: string | null, snippet: readonly DocsSearchSnippetPart[]) {
    this.page = page;
    this.heading = heading;
    this.fragment = fragment;
    this.snippet = snippet;
  }

  public get link(): string {
    return Object.isNull(this.fragment) ? this.page.link : `${this.page.link}#${this.fragment}`;
  }
}
