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
import { UnusedCheckpoints } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsTests {
  private static readonly json: object = { id: "p1", path: "/work/shop", size: 300, isRestoreStopped: true };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(UnusedCheckpointsTests.json), JSON.stringify(UnusedCheckpoints.fromJson(UnusedCheckpointsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new UnusedCheckpoints(" ", null, 1), ArgumentException);
    for (const [field, value, path] of [["id", " ", "$.id"], ["path", 1, "$.path"], ["size", null, "$.size"],
      ["isRestoreStopped", null, "$.isRestoreStopped"]] as const)
      Assert.areEqual(path, Assert.throws(() => UnusedCheckpoints.fromJson({ ...UnusedCheckpointsTests.json, [field]: value }), JsonException).path);
  }
}
