/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { HiddenText } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

@TestClass
export class HiddenTextTests {
  private static readonly MASK: string = ProtocolResources.maskedText;

  @TestMethod
  @TestData("a part of a text", "send ab now", "send # now")
  @TestData("two parts of a text", "ab, then ab.", "#, then #.")
  @TestData("a whole text", "ab", "#")
  @TestData("a text in a list in an object", { a: [1, "ab", null], b: true }, { a: [1, "#", null], b: true })
  @TestData("nothing", { a: "ab" }, { a: "ab" })
  public acceptsHidden(_: string, before: JsonValue, after: JsonValue): void {
    Assert.isTrue(HiddenText.isOnlyHidden(before, HiddenTextTests.masked(after)));
  }

  @TestMethod
  @TestData("a changed text", "send ab", "sent #")
  @TestData("a changed end", "send ab now", "send # soon")
  @TestData("a changed middle", "a b c", "# x #")
  @TestData("ends that overlap", "aba", "ab#ba")
  @TestData("a text without a mask", "ab", "a")
  @TestData("another number", { a: 1 }, { a: 2 })
  @TestData("a lost field", { a: "ab", b: 1 }, { a: "#" })
  @TestData("a renamed field", { a: "ab" }, { b: "ab" })
  @TestData("a shorter list", ["ab", 1], ["#"])
  @TestData("a list for an object", { 0: "ab" }, ["ab"])
  @TestData("a mask for an object", { a: "ab" }, "#")
  @TestData("a mask for a number", 12, "#")
  public refusesAnyOtherChange(_: string, before: JsonValue, after: JsonValue): void {
    Assert.isFalse(HiddenText.isOnlyHidden(before, HiddenTextTests.masked(after)));
  }

  private static masked(value: JsonValue): JsonValue {
    const masked: JsonValue = JSON.parse(JSON.stringify(value).replaceAll("#", HiddenTextTests.MASK));
    return masked;
  }
}
