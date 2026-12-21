/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DraftReadParams } from "@noldova/teamrun.protocol";

@TestClass
export class DraftReadParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    for (const json of [{ chatId: "conv-1", windowKey: "main", unansweredId: "write-1" }, { chatId: "conv-1", windowKey: "main", unansweredId: null }])
      Assert.areEqual(JSON.stringify(json), JSON.stringify(DraftReadParams.fromJson(json).toJson()));
    Assert.isNull(new DraftReadParams("conv-1", "main").unansweredId);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new DraftReadParams(String.empty, "main"), ArgumentException);
    Assert.throws(() => new DraftReadParams("conv-1", " "), ArgumentException);
    Assert.throws(() => new DraftReadParams("conv-1", "main", " "), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.windowKey", Assert.throws(() => DraftReadParams.fromJson({ chatId: "conv-1" }), JsonException).path);
  }
}
