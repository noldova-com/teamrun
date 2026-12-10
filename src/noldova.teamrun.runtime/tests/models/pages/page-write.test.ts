/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class PageWriteTests {
  @TestMethod
  public async savesANewPageAsItsFirstVersionAndItsHtmlAsTheCopy(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>new</p>");

    const page = await pages.callAsync(PagesHarness.show, { path: "a.html", title: "A" });

    const id = page.readString("id");
    Assert.areEqual(1, page.readInteger("version"));
    Assert.areEqual(page.readString("createdAt"), page.readString("updatedAt"));
    Assert.areEqual("<p>new</p>", readFileSync(pages.copyOf("c1", id), "utf8"));
    Assert.areEqual(1, pages.database.readAll("SELECT id FROM pages").length);
  }

  @TestMethod
  public async savesTheNextVersionOfAnExistingPageInItsOwnRowKeepingEachVersionsHtml(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one</p>");
    const id = await pages.showAsync();

    const edited = await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" });

    Assert.areEqual(2, edited.readInteger("version"));
    Assert.areEqual(1, pages.database.readAll("SELECT id FROM pages").length);
    Assert.areEqual(2, pages.database.readAll("SELECT * FROM pageVersions").length);
    Assert.areEqual("<p>two</p>", readFileSync(pages.copyOf("c1", id), "utf8"));
    Assert.areEqual("<p>one</p>", (await pages.callAsync(PagesHarness.read, { page_id: id, version: 1 })).readString("html"));
  }
}
