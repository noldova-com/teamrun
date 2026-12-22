/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatScratchSize } from "@noldova/teamrun.protocol";

@TestClass
export class ChatScratchSizeTests {
  private static readonly json: object = { chatId: "c1", size: null, usedAt: "2026-03-05T10:00:00.000Z" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ChatScratchSizeTests.json), JSON.stringify(ChatScratchSize.fromJson(ChatScratchSizeTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ChatScratchSize(" ", 1, "2026-03-05T10:00:00.000Z"), ArgumentException);
    Assert.throws(() => new ChatScratchSize("c1", 1, " "), ArgumentException);
    for (const [field, value, path] of [["chatId", " ", "$.chatId"], ["size", "3", "$.size"], ["usedAt", " ", "$.usedAt"]] as const)
      Assert.areEqual(path, Assert.throws(() => ChatScratchSize.fromJson({ ...ChatScratchSizeTests.json, [field]: value }), JsonException).path);
  }
}
