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
import { UnusedFiles, UnusedFilesKind } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedFilesTests {
  private static readonly json: object = { kind: "Scratch", path: "/data/scratch", items: [{ name: "c1", kind: "Folder", size: 12, files: 2, changedAt: "2026-10-10T10:00:00.000Z" }] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(UnusedFilesTests.json), JSON.stringify(UnusedFiles.fromJson(UnusedFilesTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new UnusedFiles(UnusedFilesKind.Scratch, " ", []), ArgumentException);
    for (const [field, value, path] of [["kind", "Other", "$.kind"], ["path", " ", "$.path"], ["items", [{}], "$.items.0.name"]] as const)
      Assert.areEqual(path, Assert.throws(() => UnusedFiles.fromJson({ ...UnusedFilesTests.json, [field]: value }), JsonException).path);
  }
}
