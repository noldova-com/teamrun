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
    Assert.areEqual("$.k.vendor", Assert.throws(() => ApiKey.fromJson({ ...key.toJson(), vendor: 7 }, "$.k"), JsonException).path);
  }

  @TestMethod
  public readsAVendorTeamRunNoLongerOffersAsNoneAndKeepsTheKey(): void {
    const key = new ApiKey("k1", ApiKeyVendor.OpenAI, "Work", "2026-12-10T00:00:00.000Z", "2026-12-10T00:00:00.000Z").toJson();
    const dropped = ApiKey.fromJson({ ...key, vendor: "Google" });
    const missing = ApiKey.fromJson({ ...key, vendor: null });

    Assert.areEqual(JSON.stringify([null, "Work", null]), JSON.stringify([dropped.vendor, dropped.label, missing.vendor]));
    Assert.areEqual(JSON.stringify({ ...key, vendor: null }), JSON.stringify(dropped.toJson()));
    Assert.areEqual(JSON.stringify([ApiKeyVendor.Anthropic, null]), JSON.stringify([ApiKey.vendorOf("Anthropic"), ApiKey.vendorOf("Google")]));
  }

  @TestMethod
  public refusesABlankIdNameOrTimeAndAVendorItDoesNotKnow(): void {
    Assert.areEqual("id", Assert.throws(() => new ApiKey(" ", ApiKeyVendor.OpenAI, "Work", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("vendor", Assert.throws(() => new ApiKey("k1", "Acme" as ApiKeyVendor, "Work", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("label", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.OpenAI, "", "t", "t"), ArgumentException).parameterName);
    Assert.areEqual("createdAt", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.OpenAI, "Work", " ", "t"), ArgumentException).parameterName);
    Assert.areEqual("updatedAt", Assert.throws(() => new ApiKey("k1", ApiKeyVendor.OpenAI, "Work", "t", ""), ArgumentException).parameterName);
  }
}
