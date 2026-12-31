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
import { WorkCheckSendBackParams } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckSendBackParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = { messageId: "m1", at: "2026-12-29T10:00:00.000Z", text: "Please finish it." };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckSendBackParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new WorkCheckSendBackParams("m1", json.at, "Please finish it.").toJson()));
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckSendBackParams(" ", json.at, "Please finish it."), ArgumentException).parameterName);
    Assert.areEqual("at", Assert.throws(() => new WorkCheckSendBackParams("m1", " ", "Please finish it."), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckSendBackParams.fromJson({ ...json, text: null }), JsonException);
  }
}
