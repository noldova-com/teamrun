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
import { UnusedCheckpointsFinishParams } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsFinishParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify({ id: "p1" }), JSON.stringify(UnusedCheckpointsFinishParams.fromJson({ id: "p1" }).toJson()));
  }

  @TestMethod
  public rejectsABlankIdWithItsPath(): void {
    Assert.throws(() => new UnusedCheckpointsFinishParams(" "), ArgumentException);
    Assert.areEqual("$.id", Assert.throws(() => UnusedCheckpointsFinishParams.fromJson({ id: " " }), JsonException).path);
  }
}
