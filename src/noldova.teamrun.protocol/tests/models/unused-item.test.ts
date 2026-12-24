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
import { ScratchItemKind, UnusedItem } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedItemTests {
  private static readonly json: object = { name: "c1", kind: "Folder", size: 12, files: 2, changedAt: "2026-10-10T10:00:00.000Z" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(UnusedItemTests.json), JSON.stringify(UnusedItem.fromJson(UnusedItemTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new UnusedItem("", ScratchItemKind.File, 1, 1, "2026-10-10T10:00:00.000Z"), ArgumentException);
    Assert.throws(() => new UnusedItem("a", ScratchItemKind.File, 1, 1, " "), ArgumentException);
    for (const [field, value, path] of [["name", 1, "$.name"], ["kind", "Other", "$.kind"], ["size", null, "$.size"], ["files", "2", "$.files"], ["changedAt", " ", "$.changedAt"]] as const)
      Assert.areEqual(path, Assert.throws(() => UnusedItem.fromJson({ ...UnusedItemTests.json, [field]: value }), JsonException).path);
  }
}
