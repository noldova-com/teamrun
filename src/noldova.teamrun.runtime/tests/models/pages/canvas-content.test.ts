/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class CanvasContentTests {
  private static readonly create: string = "teamrun_canvas_create";
  private static readonly read: string = "teamrun_canvas_read";
  private static readonly arrange: string = "teamrun_canvas_arrange";

  @TestMethod
  public async holdsANewCanvasAtItsFirstVersionWithItsManifest(): Promise<void> {
    using pages = new PagesHarness();

    const created = await pages.callAsync(CanvasContentTests.create, { title: "Options", pages: ["Options", "Flows"] });

    Assert.areEqual("1 1", `${String(created.readInteger("version"))} ${String(created.readObject("canvas").readInteger("version"))}`);
    Assert.areEqual("Options,Flows", CanvasContentTests.pageNamesOf(created));
  }

  @TestMethod
  public async readsAnEarlierVersionsManifestWithTheCanvasAsItIsNow(): Promise<void> {
    using pages = new PagesHarness();
    const id = (await pages.callAsync(CanvasContentTests.create, { title: "Options", pages: ["Options"] })).readObject("canvas").readString("id");
    await pages.callAsync(CanvasContentTests.arrange, { canvas_id: id, base_version: 1, pages: [{ name: "Renamed" }] });

    const current = await pages.callAsync(CanvasContentTests.read, { canvas_id: id });
    const earlier = await pages.callAsync(CanvasContentTests.read, { canvas_id: id, version: 1 });

    Assert.areEqual("2 Renamed", `${String(current.readInteger("version"))} ${CanvasContentTests.pageNamesOf(current)}`);
    Assert.areEqual("1 Options", `${String(earlier.readInteger("version"))} ${CanvasContentTests.pageNamesOf(earlier)}`);
    Assert.areEqual(2, earlier.readObject("canvas").readInteger("version"));
  }

  private static pageNamesOf(answer: JsonReader): string {
    return answer.readObject("manifest").readObjectArray("pages").map(t => t.readString("name")).join();
  }
}
