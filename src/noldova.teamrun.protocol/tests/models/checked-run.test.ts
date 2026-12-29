/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CheckedRun, CheckedRunState } from "@noldova/teamrun.protocol";

@TestClass
export class CheckedRunTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { text: "The build failed.", state: "Failed", output: "one error" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CheckedRun.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new CheckedRun("The build failed.", CheckedRunState.Failed, "one error").toJson()));
    Assert.throws(() => CheckedRun.fromJson({ ...json, state: "Broken" }), JsonException);
  }
}
