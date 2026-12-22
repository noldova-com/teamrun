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
import { ScratchRulesRunParams } from "@noldova/teamrun.protocol";

@TestClass
export class ScratchRulesRunParamsTests {
  private static readonly json: object = { chatIds: ["c1", "c2"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ScratchRulesRunParamsTests.json), JSON.stringify(ScratchRulesRunParams.fromJson(ScratchRulesRunParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ScratchRulesRunParams(["c1", " "]), ArgumentException);
    for (const [field, value, path] of [["chatIds", "c1", "$.chatIds"], ["chatIds", [1], "$.chatIds[0]"]] as const)
      Assert.areEqual(path, Assert.throws(() => ScratchRulesRunParams.fromJson({ ...ScratchRulesRunParamsTests.json, [field]: value }), JsonException).path);
  }
}
