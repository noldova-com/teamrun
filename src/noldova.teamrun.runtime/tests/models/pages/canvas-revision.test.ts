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
export class CanvasRevisionTests {
  private static readonly create: string = "teamrun_canvas_create";
  private static readonly add: string = "teamrun_canvas_add_artboard";
  private static readonly revise: string = "teamrun_canvas_revise_artboard";

  @TestMethod
  public async answersAnAddedArtboardWithTheCanvasItsArtboardAndThePageItShows(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = (await pages.callAsync(CanvasRevisionTests.create, { title: "Options" })).readObject("canvas").readString("id");

    const added = await pages.callAsync(CanvasRevisionTests.add, { canvas_id: id, base_version: 1, path: "a.html", title: "Home" });

    Assert.areEqual(`${id} 2`, `${added.readObject("canvas").readString("id")} ${String(added.readObject("canvas").readInteger("version"))}`);
    Assert.areEqual(added.readObject("page").readString("id"), added.readObject("artboard").readString("pageId"));
    Assert.areEqual("Home 1", `${added.readObject("page").readString("title")} ${String(added.readObject("page").readInteger("version"))}`);
  }

  @TestMethod
  public async answersARevisedArtboardWithItsPagesNextVersionAndTheCanvasNextVersion(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = (await pages.callAsync(CanvasRevisionTests.create, { title: "Options" })).readObject("canvas").readString("id");
    const artboard = (await pages.callAsync(CanvasRevisionTests.add, { canvas_id: id, base_version: 1, path: "a.html", title: "Home" })).readObject("artboard");

    const revised = await pages.callAsync(CanvasRevisionTests.revise, { canvas_id: id, base_version: 2, artboard_id: artboard.readString("id"), html: "<p>b</p>" },
      "Sol");

    Assert.areEqual(3, revised.readObject("canvas").readInteger("version"));
    Assert.areEqual(`${artboard.readString("id")} 2`, `${revised.readObject("artboard").readString("id")} ${String(revised.readObject("artboard").readInteger("pageVersion"))}`);
    Assert.areEqual(`${artboard.readString("pageId")} 2 Sol`, [revised.readObject("page").readString("id"), revised.readObject("page").readInteger("version"),
      revised.readObject("page").readObject("editedBy").readString("name")].join(" "));
  }
}
