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
import { UnusedFilesCleanParams, UnusedFilesKind } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedFilesCleanParamsTests {
  private static readonly json: object = { kind: "Attachments", names: ["a.png", "draft-files/c1"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(UnusedFilesCleanParamsTests.json), JSON.stringify(UnusedFilesCleanParams.fromJson(UnusedFilesCleanParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new UnusedFilesCleanParams(UnusedFilesKind.Pages, ["a", ""]), ArgumentException);
    for (const [field, value, path] of [["kind", "Other", "$.kind"], ["names", ["a", 1], "$.names.1"]] as const)
      Assert.areEqual(path, Assert.throws(() => UnusedFilesCleanParams.fromJson({ ...UnusedFilesCleanParamsTests.json, [field]: value }), JsonException).path);
  }
}
