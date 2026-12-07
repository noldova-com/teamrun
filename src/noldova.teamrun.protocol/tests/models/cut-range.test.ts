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
import { ContentClip, CutRange } from "@noldova/teamrun.protocol";

@TestClass
export class CutRangeTests {
  @TestMethod
  public holdsTheNextEntriesOfACutArrayOrObject(): void {
    const range = new CutRange([1, 2], 5, false, [new ContentClip("$.\"payload\".\"cells\"[3]", 300_000)]);
    const fields = new CutRange({ k3: 3 }, 4, true);

    Assert.areEqual("[1,2] 5 false 1", `${JSON.stringify(range.value)} ${String(range.next)} ${String(range.isEnd)} ${String(range.clips.length)}`);
    Assert.areEqual("{\"k3\":3} 4 true 0", `${JSON.stringify(fields.value)} ${String(fields.next)} ${String(fields.isEnd)} ${String(fields.clips.length)}`);
  }

  @TestMethod
  public rejectsAValueThatIsNoArrayOrObjectAndAnInvalidNextOffset(): void {
    Assert.throws(() => new CutRange("a", 1, true), ArgumentException);
    Assert.throws(() => new CutRange(null, 1, true), ArgumentException);
    Assert.throws(() => new CutRange([1], -1, true), ArgumentOutOfRangeException);
    Assert.throws(() => new CutRange([1], 1.5, true), ArgumentOutOfRangeException);
  }

  @TestMethod
  public roundTripsThroughJsonWithClipsOnlyWhenAStringWasCut(): void {
    const json = { value: [1, 2], next: 2, isEnd: true };
    const clipped = { value: { k1: "x" }, next: 1, isEnd: false, clips: [{ path: "$.\"payload\".\"k1\"", length: 300_000 }] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CutRange.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(clipped), JSON.stringify(CutRange.fromJson(clipped).toJson()));
    Assert.throws(() => CutRange.fromJson({ value: [1], next: 1 }), JsonException);
  }
}
