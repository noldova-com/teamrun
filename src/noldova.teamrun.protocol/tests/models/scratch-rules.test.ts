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
import { ScratchRules } from "@noldova/teamrun.protocol";

@TestClass
export class ScratchRulesTests {
  private static readonly json: object = { cleansUnused: true, unusedDays: 14, limitsTotal: false, totalGigabytes: 5, isAutomatic: true };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ScratchRulesTests.json), JSON.stringify(ScratchRules.fromJson(ScratchRulesTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new ScratchRules(true, 0, true, 30, false), ArgumentException);
    Assert.throws(() => new ScratchRules(true, 30, true, 0, false), ArgumentException);
    for (const [field, value, path] of [["cleansUnused", 1, "$.cleansUnused"], ["unusedDays", "3", "$.unusedDays"], ["limitsTotal", null, "$.limitsTotal"],
      ["totalGigabytes", 1.5, "$.totalGigabytes"], ["isAutomatic", "yes", "$.isAutomatic"]] as const)
      Assert.areEqual(path, Assert.throws(() => ScratchRules.fromJson({ ...ScratchRulesTests.json, [field]: value }), JsonException).path);
  }

  @TestMethod
  public cleansNothingUntilThePersonChooses(): void {
    Assert.areEqual(JSON.stringify({ cleansUnused: false, unusedDays: 30, limitsTotal: false, totalGigabytes: 30, isAutomatic: false }),
      JSON.stringify(ScratchRules.usual.toJson()));
  }
}
