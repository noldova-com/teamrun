/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { UnusedFilesParams } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedFilesParamsTests {
  private static readonly json: object = { kind: "Pages" };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(UnusedFilesParamsTests.json), JSON.stringify(UnusedFilesParams.fromJson(UnusedFilesParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    for (const [field, value, path] of [["kind", "Other", "$.kind"]] as const)
      Assert.areEqual(path, Assert.throws(() => UnusedFilesParams.fromJson({ ...UnusedFilesParamsTests.json, [field]: value }), JsonException).path);
  }
}
