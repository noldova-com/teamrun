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
export class PageExceptionTests {
  @TestMethod
  public async becomesAToolFailureWithItsOwnCodeAndMessage(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>b</p>" });

    const refused = await pages.failureAsync(PagesHarness.read, { page_id: "missing" });
    const stale = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>c</p>" });

    Assert.areEqual("Refused This chat has no page with that id. List the chat's pages to find it.", refused);
    Assert.areEqual("Stale", stale.slice(0, 5));
  }

  @TestMethod
  public async carriesTheTooLargeCodeForAFileOverTheSizeLimitAndSavesNoPage(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("big.html", Buffer.alloc(6 * 1024 * 1024, 0x61));

    const failure = await pages.failureAsync(PagesHarness.show, { path: "big.html", title: "B" });

    Assert.areEqual("TooLarge The page is over 5 MB.", failure.slice(0, 31));
    Assert.areEqual(0, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
  }
}
