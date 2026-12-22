/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ImageHeader } from "@noldova/teamrun.protocol";

@TestClass
export class ImageHeaderTests {
  @TestMethod
  public showsAtItsPixelsDividedByItsDensityOrAtItsPixels(): void {
    const headers = [new ImageHeader("image/png", 600, 400, 2), new ImageHeader("image/gif", 600, 400)];

    Assert.areEqual("image/png 600 400 2 300 200, image/gif 600 400 null 600 400",
      headers.map(t => [t.mediaType, t.width, t.height, String(t.density), t.shownWidth, t.shownHeight].join(" ")).join(", "));
  }
}
