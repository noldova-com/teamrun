/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentRange } from "@noldova/teamrun.protocol";

@TestClass
export class ContentRangeTests {
  @TestMethod
  public holdsAPartOfAClippedValue(): void {
    const range = new ContentRange("abc", 3, false);

    Assert.areEqual("abc", range.text);
    Assert.areEqual(3, range.next);
    Assert.isFalse(range.isEnd);
  }

  @TestMethod
  public rejectsAnInvalidNextOffset(): void {
    Assert.throws(() => new ContentRange("a", -1, true), ArgumentOutOfRangeException);
    Assert.throws(() => new ContentRange("a", 1.5, true), ArgumentOutOfRangeException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { text: "abc", next: 3, isEnd: true };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ContentRange.fromJson(json).toJson()));
    Assert.throws(() => ContentRange.fromJson({ text: "abc", next: 3 }), JsonException);
  }
}
