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
import { CanvasFrame } from "@noldova/teamrun.protocol";

@TestClass
export class CanvasFrameTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { artboardId: "a1", title: "Home", anchor: "artboard-a1", x: 48, y: 0.5, width: 1280, height: 824 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CanvasFrame.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsABlankArtboardTitleOrAnchorAPlaceThatIsntFiniteAndASizeThatIsntPositive(): void {
    Assert.throws(() => new CanvasFrame(" ", "Home", "artboard-a1", 0, 0, 1, 1), ArgumentException);
    Assert.throws(() => new CanvasFrame("a1", " ", "artboard-a1", 0, 0, 1, 1), ArgumentException);
    Assert.throws(() => new CanvasFrame("a1", "Home", " ", 0, 0, 1, 1), ArgumentException);
    Assert.throws(() => new CanvasFrame("a1", "Home", "artboard-a1", Number.NaN, 0, 1, 1), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasFrame("a1", "Home", "artboard-a1", 0, Number.POSITIVE_INFINITY, 1, 1), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasFrame("a1", "Home", "artboard-a1", 0, 0, 0, 1), ArgumentOutOfRangeException);
    Assert.throws(() => new CanvasFrame("a1", "Home", "artboard-a1", 0, 0, 1, -1), ArgumentOutOfRangeException);
    const frame = new CanvasFrame("a1", "Home", "artboard-a1", -3, 0, 1, 1);
    Assert.areEqual("a1 Home -3", `${frame.artboardId} ${frame.title} ${String(frame.x)}`);
  }

  @TestMethod
  public rejectsABadFieldWithItsPath(): void {
    const json = { artboardId: "a1", title: "Home", anchor: "artboard-a1", x: "0", y: 0, width: 1, height: 1 };
    const exception = Assert.throws(() => CanvasFrame.fromJson(json, "frames[0]"), JsonException);

    Assert.isTrue(exception.message.includes("frames[0].x"));
  }
}
