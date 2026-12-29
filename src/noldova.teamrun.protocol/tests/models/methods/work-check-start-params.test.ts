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
import { WorkCheckStartParams } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckStartParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = { messageId: "m1", teammateId: "t1", runsCommands: true, commandsKey: "k1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckStartParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new WorkCheckStartParams("m1", "t1", true, "k1").toJson()));
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckStartParams(" ", "t1", true, "k1"), ArgumentException).parameterName);
    Assert.areEqual("teammateId", Assert.throws(() => new WorkCheckStartParams("m1", " ", true, "k1"), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckStartParams.fromJson({ ...json, runsCommands: "yes" }), JsonException);
  }
}
