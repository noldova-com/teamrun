/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CanvasView, Page, PageAuthor, PageVersion } from "@noldova/teamrun.protocol";

@TestClass
export class CanvasViewTests {
  private static readonly canvas: object = {
    id: "v1", chatId: "c1", title: "Options", version: 2, madeBy: { teammateId: "t1", name: "Opus" }, editedBy: { teammateId: null, name: "Sol" },
    path: "/chats/c1", bytes: 120, createdAt: "2026-11-11T10:00:00.000Z", updatedAt: "2026-11-11T10:05:00.000Z", kind: "Canvas"
  };
  private static readonly json: object = {
    page: CanvasViewTests.canvas,
    versions: [{ version: 2, editedBy: { teammateId: null, name: "Sol" }, createdAt: "t2" }, { version: 1, editedBy: { teammateId: "t1", name: "Opus" }, createdAt: "t1" }],
    version: 1, address: "http://127.0.0.1:4000/canvases/v1?k=key&v=1", width: 696, height: 520,
    frames: [
      { artboardId: "a1", title: "Home", anchor: "artboard-a1", x: 48, y: 88, width: 200, height: 184 },
      { artboardId: "a2", title: "Cart", anchor: "artboard-a2", x: 448, y: 48, width: 200, height: 424 }
    ]
  };

  @TestMethod
  public roundTripsThroughJsonWithTheCanvasItsVersionsTheStagesAddressItsSizeAndItsFrames(): void {
    const view = CanvasView.fromJson(CanvasViewTests.json);

    Assert.areEqual(JSON.stringify(CanvasViewTests.json), JSON.stringify(view.toJson()));
    Assert.areEqual("v1,2,2|1,1", [view.page.id, view.page.version, view.versions.map(t => t.version).join("|"), view.version].join(","));
    Assert.areEqual("696x520 a1@48,88 a2@448,48",
      [`${String(view.width)}x${String(view.height)}`, ...view.frames.map(t => `${t.artboardId}@${String(t.x)},${String(t.y)}`)].join(" "));
  }

  @TestMethod
  public rejectsAPageThatIsntACanvasAVersionThatIsntKeptABlankAddressAStageWithNoSizeAndABadVersionWithItsPath(): void {
    const canvas = Page.fromJson(CanvasViewTests.canvas);
    const page = Page.fromJson({ ...CanvasViewTests.canvas, kind: "Page" });
    const versions = [new PageVersion(2, new PageAuthor(null, "Sol"), "t2")];

    Assert.throws(() => new CanvasView(page, versions, 2, "http://a", 1, 1, []), ArgumentException);
    Assert.throws(() => new CanvasView(canvas, versions, 1, "http://a", 1, 1, []), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasView(canvas, [], 2, "http://a", 1, 1, []), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasView(canvas, versions, 2, " ", 1, 1, []), ArgumentException);
    Assert.throws(() => new CanvasView(canvas, versions, 2, "http://a", 0, 1, []), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasView(canvas, versions, 2, "http://a", 1, -1, []), ArgumentOutOfRangeException);
    const exception = Assert.throws(() => CanvasView.fromJson({ ...CanvasViewTests.json, versions: [{ version: "2" }] }), JsonException);
    Assert.isTrue(exception.message.includes("versions"));
    const frame = Assert.throws(() => CanvasView.fromJson({ ...CanvasViewTests.json, frames: [{ artboardId: "a1" }] }), JsonException);
    Assert.isTrue(frame.message.includes("frames"));
  }
}
