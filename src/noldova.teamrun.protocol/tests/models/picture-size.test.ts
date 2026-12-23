/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PictureSize, ShownSize } from "@noldova/teamrun.protocol";

@TestClass
export class PictureSizeTests {
  @TestMethod
  public readsTheEntriesThatCanBeUsedAndNoneFromAnythingElse(): void {
    const sun = { path: "/work/sun.png", shownWidth: 320.5, shownHeight: 240 };
    const moon = { path: "/work/moon.png", shownWidth: 1, shownHeight: 2 };
    const damaged = [null, "text", 7, [], {}, { path: "/work/a.png" }, { ...sun, path: " " }, { ...sun, path: 1 }, { ...sun, shownWidth: 0 }, { shownWidth: 1, shownHeight: 1 }];

    Assert.areEqual(JSON.stringify([sun, moon]), JSON.stringify(PictureSize.readAll([sun, ...damaged, moon]).map(t => t.toJson())));
    for (const value of [null, "text", 7, {}, sun])
      Assert.areEqual(0, PictureSize.readAll(value).length);
  }

  @TestMethod
  public rejectsABlankPath(): void {
    Assert.throws(() => new PictureSize(" ", new ShownSize(1, 1)), ArgumentException);
  }
}
