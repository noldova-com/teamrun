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
import { ApiKeyCreateParams, ApiKeyVendor } from "@noldova/teamrun.protocol";

@TestClass
export class ApiKeyCreateParamsTests {
  @TestMethod
  public carriesTheVendorTheNameAndOnlyTheReferenceTheValueWasSavedUnder(): void {
    const json = new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", "teamrun.apiKey0123456789abcdef0123456789abcdef").toJson();

    Assert.areEqual(JSON.stringify({ vendor: "Anthropic", label: "Work", reference: "teamrun.apiKey0123456789abcdef0123456789abcdef" }),
      JSON.stringify(ApiKeyCreateParams.fromJson(json).toJson()));
    Assert.areEqual("$.p.vendor", Assert.throws(() => ApiKeyCreateParams.fromJson({ ...json, vendor: "Acme" }, "$.p"), JsonException).path);
  }

  @TestMethod
  public refusesAVendorItDoesNotKnowABlankNameOrAReferenceOfAnotherForm(): void {
    const reference = "teamrun.apiKey0123456789abcdef0123456789abcdef";
    Assert.areEqual("vendor", Assert.throws(() => new ApiKeyCreateParams("Acme" as ApiKeyVendor, "Work", reference), ArgumentException).parameterName);
    Assert.areEqual("label", Assert.throws(() => new ApiKeyCreateParams(ApiKeyVendor.OpenAI, " ", reference), ArgumentException).parameterName);
    for (const reference of ["teamrun.mcpSecret0123456789abcdef0123456789abcdef", "teamrun.apiKey0123", "placeholder-not-a-key"])
      Assert.areEqual("reference", Assert.throws(() => new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Work", reference), ArgumentException).parameterName);
  }
}
