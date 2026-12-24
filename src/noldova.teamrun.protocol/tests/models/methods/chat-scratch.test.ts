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
import { ChatScratch } from "@noldova/teamrun.protocol";

@TestClass
export class ChatScratchTests {
  private static readonly json: object = {
    path: "/data/scratch/c1",
    exists: true,
    items: [{ name: "a", kind: "Link", size: 3, changedAt: "t", target: { path: "/data/site", kind: "Folder" } }],
    size: 3
  };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ChatScratchTests.json), JSON.stringify(ChatScratch.fromJson(ChatScratchTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ChatScratch(" ", false, [], null), ArgumentException);
    for (const [field, value, path] of [["path", " ", "$.path"], ["exists", 1, "$.exists"], ["items", [1], "$.items.0"], ["size", "3", "$.size"]] as const)
      Assert.areEqual(path, Assert.throws(() => ChatScratch.fromJson({ ...ChatScratchTests.json, [field]: value }), JsonException).path);
  }
}
