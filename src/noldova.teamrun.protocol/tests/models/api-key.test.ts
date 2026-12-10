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
import { ApiKey, ApiKeyVendor } from "@noldova/teamrun.protocol";

@TestClass
export class ApiKeyTests {
  @TestMethod
  public keepsItsVendorNameAndTimesAndNoValue(): void {
    const key = ApiKey.fromJson(new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", "2026-12-10T00:00:00.000Z", "2026-12-10T01:00:00.000Z").toJson());

    Assert.areEqual(JSON.stringify({ id: "k1", vendor: "Anthropic", label: "Work", createdAt: "2026-12-10T00:00:00.000Z",
      updatedAt: "2026-12-10T01:00:00.000Z" }),
      JSON.stringify(key.toJson()));
    Assert.areEqual("$.k.vendor", Assert.throws(() => ApiKey.fromJson({ ...key.toJson(), vendor: "Acme" }, "$.k"), JsonException).path);
  }

  @TestMethod
  public refusesABlankIdNameOrTimeAndAVendorItDoesNotKnow(): void {
    Assert.areEqual("id", Assert.throws(() => new ApiKey(" ", ApiKeyVendor.OpenAI, "Work", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("vendor", Assert.throws(() => new ApiKey("k1", "Acme" as ApiKeyVendor, "Work", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("label", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.Google, "", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("createdAt", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.Google, "Work", " ", "t"), ArgumentException).parameterName);
    Assert.areEqual("updatedAt", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.Google, "Work", "t", ""), ArgumentException).parameterName);
  }
}
