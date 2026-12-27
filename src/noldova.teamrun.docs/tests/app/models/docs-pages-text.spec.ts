/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { releasedVersion } from "@docs-generated/release";

import { routes } from "../../../src/app/app.routes";
import { DocsCatalog } from "../../../src/app/models/docs-catalog";
import type { DocsPage } from "../../../src/app/models/docs-page";
import { Resources } from "../../../src/resources";

describe("The guide's pages", () => {
  const siteLinks = /\]\((https:\/\/teamrun\.noldova\.dev\/[^)\s]*)\)/gu;

  const textOf = (file: string): string => DocsCatalog.pages.find(t => t.file === file)?.text ?? String.empty;

  it("finds an in-site link on the site's pages, and every one leads to a page of the catalog", () => {
    const paths = new Set(routes.map(t => t.path));
    const linksOf = (page: DocsPage): string[] => [...page.text.matchAll(siteLinks)].map(t => String(t[1]));
    const links = DocsCatalog.pages.flatMap(t => linksOf(t));
    const pathOf = (link: string): string => link.slice(Resources.siteLink.length).replace(/#.*$/u, String()).replace(/\/$/u, String());

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter(t => !paths.has(pathOf(t)))).toEqual([]);
    expect(DocsCatalog.pages.filter(t => t.file === "home").flatMap(t => linksOf(t))).toContain(`${Resources.siteLink}getting-started`);
  });

  it("ends Troubleshooting with Still stuck?, linking TeamRun's GitHub issues", () => {
    const sections = textOf("troubleshooting").split(/^## /mu);

    expect([sections.at(-1)?.split("\n")[0], sections.at(-1)?.includes("](https://github.com/noldova-com/teamrun/issues)")]).toEqual(["Still stuck?", true]);
  });

  it("lists every release on Changelog newest first, the released version at its top, each under its version's heading with its date, and links TeamRun's GitHub releases", () => {
    const notes = textOf("changelog");
    const releases = [...notes.matchAll(/^## (.+)\n\n(.*)$/gmu)].map(t => ({ version: String(t[1]), date: String(t[2]) }));
    const versions = releases.map(t => t.version);
    const newest = (a: string, b: string): number => b.localeCompare(a, "en", { numeric: true });

    expect([versions[0], notes.match(/^## /gmu)?.length]).toEqual([releasedVersion, versions.length]);
    expect(versions).toEqual([...versions].sort(newest));
    expect(releases.filter(t => !/^\*[A-Z][a-z]+ \d{1,2}, \d{4}\*$/u.test(t.date))).toEqual([]);
    expect(notes.includes("](https://github.com/noldova-com/downloads/releases)")).toBe(true);
  });

  it("leaves no page's link to another page, or to a section of its own, as a relative address the site can't open", () => {
    expect(DocsCatalog.pages.filter(t => /\]\((?:[a-z0-9-]+\.md[#)]|#)/u.test(t.text)).map(t => t.file)).toEqual([]);
  });
});
