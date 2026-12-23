/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatScratchMeasureParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatScratchMeasureParamsTests {
  private static readonly json: object = { chatId: "c1", name: "a" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ChatScratchMeasureParamsTests.json), JSON.stringify(ChatScratchMeasureParams.fromJson(ChatScratchMeasureParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ChatScratchMeasureParams(" "), ArgumentException);
    Assert.throws(() => new ChatScratchMeasureParams("c1", String.empty), ArgumentException);
    Assert.isNull(new ChatScratchMeasureParams("c1").name);
    for (const [field, value, path] of [["chatId", " ", "$.chatId"], ["name", 1, "$.name"]] as const)
      Assert.areEqual(path, Assert.throws(() => ChatScratchMeasureParams.fromJson({ ...ChatScratchMeasureParamsTests.json, [field]: value }), JsonException).path);
  }
}
