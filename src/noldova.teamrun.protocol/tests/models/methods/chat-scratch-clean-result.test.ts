/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatScratchCleanResult } from "@noldova/teamrun.protocol";

@TestClass
export class ChatScratchCleanResultTests {
  private static readonly json: object = { moved: ["a"], refused: ["b"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ChatScratchCleanResultTests.json), JSON.stringify(ChatScratchCleanResult.fromJson(ChatScratchCleanResultTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    for (const [field, value, path] of [["moved", 1, "$.moved"], ["refused", [1], "$.refused.0"]] as const)
      Assert.areEqual(path, Assert.throws(() => ChatScratchCleanResult.fromJson({ ...ChatScratchCleanResultTests.json, [field]: value }), JsonException).path);
  }
}
