/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AnsweredFlag } from "@noldova/teamrun.protocol";

@TestClass
export class AnsweredFlagTests {
  private static readonly json: object = { id: "f1", line: "Which branch?" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(AnsweredFlagTests.json), JSON.stringify(AnsweredFlag.fromReader(JsonReader.fromValue(AnsweredFlagTests.json)).toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new AnsweredFlag(" ", "Which branch?"), ArgumentException);
    Assert.throws(() => new AnsweredFlag("f1", String.empty), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.line", Assert.throws(() => AnsweredFlag.fromReader(JsonReader.fromValue({ id: "f1" })), JsonException).path);
  }
}
