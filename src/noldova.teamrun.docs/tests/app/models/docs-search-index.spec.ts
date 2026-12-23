/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DocsGroup } from "../../../src/app/enums/docs-group";
import { DocsCatalog } from "../../../src/app/models/docs-catalog";
import { DocsOutline } from "../../../src/app/models/docs-outline";
import { DocsPage } from "../../../src/app/models/docs-page";
import { DocsSearchIndex } from "../../../src/app/models/docs-search-index";

describe("DocsSearchIndex", () => {
  const titles = (query: string): readonly string[] => DocsSearchIndex.catalog.search(query).map(t => t.page.title);

  it("finds nothing for an empty or blank query", () => {
    expect(DocsSearchIndex.catalog.search("")).toEqual([]);
    expect(DocsSearchIndex.catalog.search("   ")).toEqual([]);
  });

  it.each(["Install", "  install ", "INST", "Checking a download"])("finds the Install page by %s", query => {
    expect(titles(query)).toContain("Install");
  });

  it("finds nothing for a word no page holds", () => {
    expect(DocsSearchIndex.catalog.search("zzzz-no-such-term")).toEqual([]);
  });

  it("finds a word only the text holds, at its section, with the section's heading, a link to it and the hit marked", () => {
    const [result, ...others] = DocsSearchIndex.catalog.search("SHA256");

    expect(others).toEqual([]);
    expect([result?.page.title, result?.heading, result?.fragment, result?.link])
      .toEqual(["Install", "Checking a download", "checking-a-download", "/install#checking-a-download"]);
    expect(result?.snippet.filter(t => t.isMatch).map(t => t.text)).toEqual(["sha256"]);
  });

  it("matches every word, in any order, within one section", () => {
    const [first] = DocsSearchIndex.catalog.search("message send");

    expect(titles("message send")).toEqual(titles("send message"));
    expect([first?.page.title, first?.heading]).toEqual(["Write to your teammates", "Send a message"]);
  });

  it("puts the pages whose title holds every word first, in the menu's order, linked to the page's top", () => {
    const results = DocsSearchIndex.catalog.search("install");

    expect([results[0]?.page.title, results[0]?.heading, results[0]?.link]).toEqual(["Install", null, "/install"]);
    expect(results.filter(t => t.page.title === "Install")).toHaveLength(1);
  });

  it("lists each page once", () => {
    const pages = DocsSearchIndex.catalog.search("the").map(t => t.page);

    expect(new Set(pages).size).toBe(pages.length);
  });

  it("splits every page into its opening and its second- and third-level sections, each linked by the id its outline gives the heading", () => {
    const install = DocsSearchIndex.catalog.sections.filter(t => t.page.file === "install");
    const fragments = DocsCatalog.pages.map(page => DocsSearchIndex.catalog.sections.filter(t => t.page === page && t.fragment !== null).map(t => t.fragment));

    expect(new Set(DocsSearchIndex.catalog.sections.map(t => t.page))).toEqual(new Set(DocsCatalog.pages));
    expect(install.map(t => t.heading))
      .toEqual([null, "What your computer needs", "Windows", "macOS", "Linux", "Checking a download", "Updates", "Quitting or updating while work runs",
        "Uninstall", "Uninstall on Windows", "Uninstall on macOS", "Uninstall on Linux", "What stays"]);
    expect(install.slice(1).every(t => t.fragment === DocsOutline.idOf(t.heading ?? ""))).toBe(true);
    expect(fragments.every(t => new Set(t).size === t.length)).toBe(true);
    expect(DocsSearchIndex.catalog.sections.find(t => t.heading === "1. Add a provider")?.fragment).toBe("1-add-a-provider");
  });

  it("keeps the Markdown out of the text it searches: no links, images, emphasis, code marks or table rules", () => {
    expect(DocsSearchIndex.catalog.sections.filter(t => /\]\(|!\[|\*\*|`|\|\s*-{3}|^#/u.test(t.text)).map(t => `${t.page.file}#${t.fragment ?? ""}`))
      .toEqual([]);
  });

  it("cuts the snippet at spaces a little before the first hit, with an ellipsis where the text goes on", () => {
    const snippet = DocsSearchIndex.catalog.search("hand-offs")[0]?.snippet.map(t => t.text).join("") ?? "";

    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.length).toBeLessThanOrEqual(200);
    expect(snippet.toLowerCase()).toContain("hand-offs");
  });
  it("links a heading the page repeats by the id its outline gives the repeat: its words, then -1, -2", () => {
    const page = new DocsPage("Notes", "notes", DocsGroup.Reference, "notes", "# Notes\n\n## Notes\n\nOne.\n\n## Notes\n\nTwo.\n\n## Notes\n\nThree.\n");
    const index = new DocsSearchIndex([page]);

    expect(index.sections.map(t => t.fragment)).toEqual([null, "notes", "notes-1", "notes-2"]);
    expect(index.search("three").map(t => t.link)).toEqual(["/notes#notes-2"]);
  });

  it("keeps a line starting # inside a code block as the section's text, and gives a page with no text an empty snippet", () => {
    const code = new DocsPage("Code", "code", DocsGroup.Reference, "code", "# Code\n\n## Shell\n\n```sh\n# a comment\n```\n");
    const blank = new DocsPage("Blank", "blank", DocsGroup.Reference, "blank", "# Blank\n");
    const index = new DocsSearchIndex([code, blank]);

    expect(index.sections.filter(t => t.page === code).map(t => t.text)).toEqual(["", "# a comment"]);
    expect(index.search("blank").map(t => [t.page, t.snippet.map(u => u.text).join(String())])).toEqual([[blank, String()]]);
  });
});
