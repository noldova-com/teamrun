/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class PageContentTests {
  @TestMethod
  public async readsTheCurrentVersionWithItsPageEditorAndHtml(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one</p>");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" }, "Sol");

    const content = await pages.callAsync(PagesHarness.read, { page_id: id });

    Assert.areEqual(`${id} 2`, `${content.readObject("page").readString("id")} ${String(content.readInteger("version"))}`);
    Assert.areEqual("Sol <p>two</p>", `${content.readObject("editedBy").readString("name")} ${content.readString("html")}`);
  }

  @TestMethod
  public async readsAnEarlierVersionWithTheEditorAndHtmlOfThatVersionAndThePageAsItIsNow(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one</p>");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" }, "Sol");

    const content = await pages.callAsync(PagesHarness.read, { page_id: id, version: 1 });

    Assert.areEqual(1, content.readInteger("version"));
    Assert.areEqual("Opus <p>one</p>", `${content.readObject("editedBy").readString("name")} ${content.readString("html")}`);
    Assert.areEqual(2, content.readObject("page").readInteger("version"));
  }
}
