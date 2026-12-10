/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyIdParams } from "@noldova/teamrun.protocol";

@TestClass
export class ApiKeyIdParamsTests {
  @TestMethod
  public carriesTheKeyAndRefusesABlankOne(): void {
    Assert.areEqual(JSON.stringify({ apiKeyId: "k1" }), JSON.stringify(ApiKeyIdParams.fromJson(new ApiKeyIdParams("k1").toJson()).toJson()));
    Assert.areEqual("apiKeyId", Assert.throws(() => new ApiKeyIdParams(" "), ArgumentException).parameterName);
  }
}
