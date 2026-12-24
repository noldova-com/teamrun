/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { UnusedCheckpointsDeleteResult, UnusedCheckpointsOutcome } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsDeleteResultTests {
  @TestMethod
  public roundTripsEachOutcomeThroughJson(): void {
    for (const outcome of Object.values(UnusedCheckpointsOutcome))
      Assert.areEqual(outcome, UnusedCheckpointsDeleteResult.fromJson(new UnusedCheckpointsDeleteResult(outcome).toJson()).outcome);
  }

  @TestMethod
  public rejectsAnUnknownOutcomeWithItsPath(): void {
    Assert.areEqual("$.outcome", Assert.throws(() => UnusedCheckpointsDeleteResult.fromJson({ outcome: "Lost" }), JsonException).path);
  }
}
