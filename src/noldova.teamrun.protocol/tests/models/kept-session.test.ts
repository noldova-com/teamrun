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
import { KeptSession } from "@noldova/teamrun.protocol";

@TestClass
export class KeptSessionTests {
  @TestMethod
  public preservesItsFieldsAndRejectsMalformedValues(): void {
    const json = new KeptSession("work", "native-1").toJson();

    Assert.areEqual(JSON.stringify({ providerId: "work", nativeSessionId: "native-1" }), JSON.stringify(KeptSession.fromJson(json).toJson()));
    Assert.areEqual("$.kept.nativeSessionId", Assert.throws(() => KeptSession.fromJson({ ...json, nativeSessionId: 3 }, "$.kept"), JsonException).path);
    Assert.areEqual("providerId", Assert.throws(() => new KeptSession(" ", "native-1"), ArgumentException).parameterName);
    Assert.areEqual("nativeSessionId", Assert.throws(() => new KeptSession("work", " "), ArgumentException).parameterName);
  }
}
