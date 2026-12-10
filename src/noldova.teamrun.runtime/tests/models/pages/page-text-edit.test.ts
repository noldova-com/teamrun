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
export class PageTextEditTests {
  @TestMethod
  public async replacesEachFoundTextInTurnAndLetsAReplacementBeEmpty(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one two</p>");
    const id = await pages.showAsync();

    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "one", replace: "three" }, { find: " two", replace: "" }] });

    Assert.areEqual("<p>three</p>", (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html"));
  }

  @TestMethod
  public async refusesAnEditWithNoTextToFindAndLeavesThePageAsItWas(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one</p>");
    const id = await pages.showAsync();

    const failure = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "", replace: "x" }] });

    Assert.isTrue(failure.includes("An edit's text to find isn't in the page. Read the page and copy the text exactly."), failure);
    const current = await pages.callAsync(PagesHarness.read, { page_id: id });
    Assert.areEqual("1 <p>one</p>", `${String(current.readInteger("version"))} ${current.readString("html")}`);
  }
}
