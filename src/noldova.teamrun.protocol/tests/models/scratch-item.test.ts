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
import { ScratchItem, ScratchItemKind } from "@noldova/teamrun.protocol";

@TestClass
export class ScratchItemTests {
  private static readonly json: object = { name: " map builds", kind: "Folder", size: null, changedAt: "2026-12-22T09:00:00.000Z", target: null };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = ScratchItem.fromJson(ScratchItemTests.json);

    Assert.areEqual(ScratchItemKind.Folder, value.kind);
    Assert.areEqual(JSON.stringify(ScratchItemTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual(12, ScratchItem.fromJson({ ...ScratchItemTests.json, kind: "File", size: 12 }).size);
    const link = { ...ScratchItemTests.json, kind: "Link", size: 12, target: { path: "/work/map", kind: "Folder" } };
    Assert.areEqual(JSON.stringify(link), JSON.stringify(ScratchItem.fromJson(link).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ScratchItem(String.empty, ScratchItemKind.File, 1, "t"), ArgumentException);
    Assert.throws(() => new ScratchItem("a", ScratchItemKind.File, 1, " "), ArgumentException);
    for (const [field, value] of [["name", 1], ["kind", "Pipe"], ["size", "1"], ["changedAt", " "], ["target", 1]] as const)
      Assert.areEqual(`$.${field}`, Assert.throws(() => ScratchItem.fromJson({ ...ScratchItemTests.json, [field]: value }), JsonException).path);
  }
}
