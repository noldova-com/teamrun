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
import { AttachmentShare } from "@noldova/teamrun.protocol";

@TestClass
export class AttachmentShareTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { grant: "0123456789abcdef0123456789abcdef" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(AttachmentShare.fromJson(json).toJson()));
  }

  @TestMethod
  public keepsAPicturesSizeAndLeavesItOutWhenThereIsNone(): void {
    const json = { grant: "0123456789abcdef0123456789abcdef", shownWidth: 666.5, shownHeight: 400 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(AttachmentShare.fromJson(json).toJson()));
    Assert.isNull(AttachmentShare.fromJson({ grant: json.grant }).shownWidth);
    Assert.isNull(AttachmentShare.fromJson({ grant: json.grant }).shownHeight);
  }

  @TestMethod
  public rejectsASizeThatIsNoSize(): void {
    for (const length of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      for (const size of [[length, 1], [1, length]] as const)
        Assert.throws(() => new AttachmentShare("0123456789abcdef0123456789abcdef", ...size), ArgumentOutOfRangeException);
    for (const size of [[null, 1], [1, null]] as const)
      Assert.throws(() => new AttachmentShare("0123456789abcdef0123456789abcdef", ...size), ArgumentException);
  }

  @TestMethod
  public rejectsABlankGrant(): void {
    Assert.throws(() => new AttachmentShare(" "), ArgumentException);
  }

  @TestMethod
  public rejectsAMissingGrantWithItsPath(): void {
    Assert.areEqual("$.grant", Assert.throws(() => AttachmentShare.fromJson({}), JsonException).path);
  }
}
