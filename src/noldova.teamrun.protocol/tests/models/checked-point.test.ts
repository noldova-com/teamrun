/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CheckedPoint } from "@noldova/teamrun.protocol";

@TestClass
export class CheckedPointTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { text: "It stops at zero.", reply: "It has to.", path: "src/cart.ts", line: 12 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CheckedPoint.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new CheckedPoint("It stops at zero.", "It has to.", "src/cart.ts", 12).toJson()));
    Assert.throws(() => CheckedPoint.fromJson({ ...json, line: "12" }), JsonException);
  }
}
