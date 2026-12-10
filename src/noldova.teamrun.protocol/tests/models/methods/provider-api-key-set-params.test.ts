/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderApiKeySetParams } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderApiKeySetParamsTests {
  @TestMethod
  public carriesTheProviderAndAKeyOrNullForItsOwnSignIn(): void {
    for (const apiKeyId of ["k1", null])
      Assert.areEqual(JSON.stringify({ providerId: "p1", apiKeyId }),
        JSON.stringify(ProviderApiKeySetParams.fromJson(new ProviderApiKeySetParams("p1", apiKeyId).toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankProviderOrABlankKey(): void {
    Assert.areEqual("providerId", Assert.throws(() => new ProviderApiKeySetParams(" ", null), ArgumentException).parameterName);
    Assert.areEqual("apiKeyId", Assert.throws(() => new ProviderApiKeySetParams("p1", " "), ArgumentException).parameterName);
  }
}
