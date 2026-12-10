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
export class CanvasArrangementTests {
  private static readonly create: string = "teamrun_canvas_create";
  private static readonly add: string = "teamrun_canvas_add_artboard";
  private static readonly arrange: string = "teamrun_canvas_arrange";

  @TestMethod
  public async answersAnArrangementWithTheCanvasNextVersionAndItsManifest(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = (await pages.callAsync(CanvasArrangementTests.create, { title: "Options" })).readObject("canvas").readString("id");
    const artboard = (await pages.callAsync(CanvasArrangementTests.add, { canvas_id: id, base_version: 1, path: "a.html", title: "Home" })).readObject("artboard")
      .readString("id");

    const arranged = await pages.callAsync(CanvasArrangementTests.arrange, { canvas_id: id, base_version: 2, artboards: [{ id: artboard, title: "Start" }] });

    Assert.areEqual("3 3", `${String(arranged.readInteger("version"))} ${String(arranged.readObject("canvas").readInteger("version"))}`);
    Assert.areEqual("Start", arranged.readObject("manifest").readObjectArray("artboards").map(t => t.readString("title")).join());
    Assert.areEqual(0, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
  }

  @TestMethod
  public async releasesARemovedArtboardsPageAsAPageOfItsOwnThatKeepsItsVersions(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = (await pages.callAsync(CanvasArrangementTests.create, { title: "Options" })).readObject("canvas").readString("id");
    const artboard = (await pages.callAsync(CanvasArrangementTests.add, { canvas_id: id, base_version: 1, path: "a.html", title: "Home" })).readObject("artboard");

    const arranged = await pages.callAsync(CanvasArrangementTests.arrange, { canvas_id: id, base_version: 2, artboards: [{ id: artboard.readString("id"), remove: true }] });

    Assert.areEqual(0, arranged.readObject("manifest").readObjectArray("artboards").length);
    Assert.areEqual(artboard.readString("pageId"), (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").map(t => t.readString("id")).join());
    Assert.areEqual("<p>a</p>", (await pages.callAsync(PagesHarness.read, { page_id: artboard.readString("pageId") })).readString("html"));
  }
}
