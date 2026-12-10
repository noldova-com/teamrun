/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, rmSync } from "node:fs";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class PagesResourcesTests {
  private static readonly arrange: string = "teamrun_canvas_arrange";

  @TestMethod
  public async endsAStalePageRefusalWithThePagesCurrentVersion(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b" });

    const stale = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "c" });

    Assert.areEqual("Stale The page has changed since that version. Read its current version and edit that. Its current version is 2.", stale);
  }

  @TestMethod
  public async endsAStaleCanvasRefusalWithTheCanvasCurrentVersion(): Promise<void> {
    using pages = new PagesHarness();
    const id = (await pages.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await pages.callAsync(PagesResourcesTests.arrange, { canvas_id: id, base_version: 1, pages: [{ name: "Flows" }] });

    const stale = await pages.failureAsync(PagesResourcesTests.arrange, { canvas_id: id, base_version: 1, pages: [{ name: "Other" }] });

    Assert.areEqual("Stale The canvas has changed since that version. Read its current version and change that. Its current version is 2.", stale);
  }

  @TestMethod
  public async namesWhichEditCountingFromOneAPageEditWasRefusedFor(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one two two</p>");
    const id = await pages.showAsync();

    const missing = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "none", replace: "x" }] });
    const repeated = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1,
      edits: [{ find: "one", replace: "1" }, { find: "zero", replace: "0" }, { find: "two", replace: "2" }] });
    const third = await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1,
      edits: [{ find: "one", replace: "1" }, { find: "1", replace: "one" }, { find: "two", replace: "2" }] });

    Assert.areEqual("Refused An edit's text to find isn't in the page. Read the page and copy the text exactly. It's edit 1.", missing);
    Assert.areEqual("Refused An edit's text to find isn't in the page. Read the page and copy the text exactly. It's edit 2.", repeated);
    Assert.areEqual("Refused An edit's text to find is in the page more than once. Include more of the text around it so it matches once. It's edit 3.", third);
  }

  @TestMethod
  public async namesTheKindOfAFailureInTheLogLineForACopyThatCantBeWritten(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "one");
    const id = await pages.showAsync();
    pages.file("a.html", "two");
    rmSync(pages.copyOf("c1", id));
    mkdirSync(pages.copyOf("c1", id));

    await pages.callAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 1 });
    rmSync(pages.copyOf("c1", id), { recursive: true });

    Assert.areEqual(1, pages.lines.filter(t => /^A page's version was saved, but its copy for showing could not be written \(\w+\)\.$/.test(t)).length);
  }
}
