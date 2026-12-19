/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { LimitPool } from "@noldova/teamrun.protocol";

@TestClass
export class LimitPoolTests {
  @TestMethod
  public roundTripsThroughJsonWithAnEmptyPrefixForEveryOtherModel(): void {
    for (const json of [{ id: "gemini", displayName: "Gemini", modelPrefix: "gemini-" }, { id: "3p", displayName: "Claude and GPT", modelPrefix: "" }])
      Assert.areEqual(JSON.stringify(json), JSON.stringify(LimitPool.fromReader(JsonReader.fromValue(json)).toJson()));
  }

  @TestMethod
  public refusesABlankIdOrName(): void {
    Assert.throws(() => new LimitPool(" ", "Gemini", "gemini-"), ArgumentException);
    Assert.throws(() => new LimitPool("gemini", "", "gemini-"), ArgumentException);
    Assert.throws(() => LimitPool.fromReader(JsonReader.fromValue({ id: "gemini", displayName: "Gemini" })), JsonException);
  }
}
