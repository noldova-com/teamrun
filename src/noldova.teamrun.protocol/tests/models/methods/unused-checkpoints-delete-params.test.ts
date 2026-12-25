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
import { UnusedCheckpointsDeleteParams } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsDeleteParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify({ id: "p1" }), JSON.stringify(UnusedCheckpointsDeleteParams.fromJson({ id: "p1" }).toJson()));
    Assert.areEqual(JSON.stringify({ id: "p1", givesUpRestore: true }),
      JSON.stringify(UnusedCheckpointsDeleteParams.fromJson({ id: "p1", givesUpRestore: true }).toJson()));
    Assert.isFalse(UnusedCheckpointsDeleteParams.fromJson({ id: "p1", givesUpRestore: false }).givesUpRestore);
  }

  @TestMethod
  public rejectsABlankIdWithItsPath(): void {
    Assert.throws(() => new UnusedCheckpointsDeleteParams(" "), ArgumentException);
    Assert.areEqual("$.id", Assert.throws(() => UnusedCheckpointsDeleteParams.fromJson({ id: " " }), JsonException).path);
    Assert.areEqual("$.givesUpRestore", Assert.throws(() => UnusedCheckpointsDeleteParams.fromJson({ id: "p1", givesUpRestore: 1 }), JsonException).path);
  }
}
