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
import { ChatScratchCleanParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatScratchCleanParamsTests {
  private static readonly json: object = { chatId: "c1", names: ["a", " b"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ChatScratchCleanParamsTests.json), JSON.stringify(ChatScratchCleanParams.fromJson(ChatScratchCleanParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ChatScratchCleanParams(" ", []), ArgumentException);
    Assert.throws(() => new ChatScratchCleanParams("c1", ["a", String.empty]), ArgumentException);
    for (const [field, value, path] of [["chatId", " ", "$.chatId"], ["names", ["a", 1], "$.names.1"]] as const)
      Assert.areEqual(path, Assert.throws(() => ChatScratchCleanParams.fromJson({ ...ChatScratchCleanParamsTests.json, [field]: value }), JsonException).path);
  }
}
