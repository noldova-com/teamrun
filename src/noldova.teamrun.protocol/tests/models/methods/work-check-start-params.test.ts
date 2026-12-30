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
import { CheckCandidate, WorkCheckStartParams } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckStartParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const checker = new CheckCandidate("t1", "Ada", "Codex", false, "p1", null);
    const json = { messageId: "m1", checker: checker.toJson(), runsCommands: true, commandsKey: "k1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckStartParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new WorkCheckStartParams("m1", checker, true, "k1").toJson()));
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckStartParams(" ", checker, true, "k1"), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckStartParams.fromJson({ ...json, runsCommands: "yes" }), JsonException);
  }
}
