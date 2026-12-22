/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ImageHeader, ShownSize } from "@noldova/teamrun.protocol";

@TestClass
export class ShownSizeTests {
  @TestMethod
  public takesAPicturesSizeFromItsHeaderByItsDensity(): void {
    const sizes = [new ImageHeader("image/png", 641, 480, 2), new ImageHeader("image/gif", 600, 400), new ImageHeader("image/png", 65_535, 1)];

    Assert.areEqual("320.5x240, 600x400, 65535x1", sizes.map(t => ShownSizeTests.textOf(ShownSize.ofHeader(t))).join(", "));
  }

  @TestMethod
  public takesNoSizeFromAMissingHeaderOrOneNoPictureCanHave(): void {
    for (const header of [null, new ImageHeader("image/png", 4_294_967_295, 4_294_967_295), new ImageHeader("image/png", 65_536, 1),
      new ImageHeader("image/png", 1, 65_536), new ImageHeader("image/png", 0, 1), new ImageHeader("image/png", 1, 0)])
      Assert.isNull(ShownSize.ofHeader(header));
  }

  @TestMethod
  public readsTheSizeAStepStoredAndNoneFromADamagedOne(): void {
    const size = new ShownSize(320.5, 240);
    Assert.areEqual("320.5x240", ShownSizeTests.textOf(ShownSize.ofPayload({ storedPath: "/data/images/r1-0.png", ...size.toJson() })));

    for (const payload of [null, "text", 1, [320, 240], {}, { shownWidth: 320 }, { shownHeight: 240 }, { shownWidth: "320", shownHeight: 240 },
      { shownWidth: 320, shownHeight: null }, { shownWidth: -320, shownHeight: 240 }, { shownWidth: 320, shownHeight: 1e300 }])
      Assert.isNull(ShownSize.ofPayload(payload));
  }

  @TestMethod
  public rejectsALengthNoPictureShowsAt(): void {
    for (const length of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 65_536]) {
      Assert.throws(() => new ShownSize(length, 1), ArgumentOutOfRangeException);
      Assert.throws(() => new ShownSize(1, length), ArgumentOutOfRangeException);
    }
  }

  private static textOf(size: ShownSize | null): string {
    Assert.isNotNull(size);
    return `${size.width}x${size.height}`;
  }
}
