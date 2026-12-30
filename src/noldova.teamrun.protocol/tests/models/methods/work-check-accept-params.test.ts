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
import { WorkCheckAcceptParams } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckAcceptParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = { messageId: "m1", at: "2026-12-29T10:00:00.000Z", seenKey: "k1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckAcceptParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new WorkCheckAcceptParams("m1", json.at, "k1").toJson()));
    Assert.areEqual("", new WorkCheckAcceptParams("m1", json.at).seenKey);
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckAcceptParams(" ", json.at), ArgumentException).parameterName);
    Assert.areEqual("at", Assert.throws(() => new WorkCheckAcceptParams("m1", " "), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckAcceptParams.fromJson({ ...json, at: null }), JsonException);
  }
}
