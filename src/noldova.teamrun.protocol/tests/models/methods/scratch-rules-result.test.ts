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
import { ScratchRulesResult } from "@noldova/teamrun.protocol";

@TestClass
export class ScratchRulesResultTests {
  private static readonly json: object = { cleaned: 2, kept: 1, size: 7 };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ScratchRulesResultTests.json), JSON.stringify(ScratchRulesResult.fromJson(ScratchRulesResultTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ScratchRulesResult(-1, 0, 0), ArgumentException);
    Assert.throws(() => new ScratchRulesResult(0, -1, 0), ArgumentException);
    Assert.throws(() => new ScratchRulesResult(0, 0, -1), ArgumentException);
    for (const [field, value, path] of [["cleaned", "2", "$.cleaned"], ["kept", null, "$.kept"], ["size", 1.5, "$.size"]] as const)
      Assert.areEqual(path, Assert.throws(() => ScratchRulesResult.fromJson({ ...ScratchRulesResultTests.json, [field]: value }), JsonException).path);
  }
}
