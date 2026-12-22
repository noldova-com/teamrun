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
import { DraftWriteId } from "@noldova/teamrun.protocol";

@TestClass
export class DraftWriteIdTests {
  private static readonly json: object = { windowKey: "main", id: "write-1" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(DraftWriteIdTests.json), JSON.stringify(DraftWriteId.fromReader(JsonReader.fromValue(DraftWriteIdTests.json)).toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new DraftWriteId(" ", "write-1"), ArgumentException);
    Assert.throws(() => new DraftWriteId("main", String.empty), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.id", Assert.throws(() => DraftWriteId.fromReader(JsonReader.fromValue({ windowKey: "main" })), JsonException).path);
  }
}
