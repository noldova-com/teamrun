/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { StoredApiKey } from "@noldova/teamrun.core";
import { ApiKey, ApiKeyVendor } from "@noldova/teamrun.protocol";

@TestClass
export class StoredApiKeyTests {
  @TestMethod
  public readsItsIdAndTimesFromItsKeyAndKeepsTheReferenceBesideIt(): void {
    const key = new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", "2026-12-09T10:00:00.000Z", "2026-12-09T11:00:00.000Z");

    const stored = new StoredApiKey(key, "teamrun.apiKey0123456789abcdef0123456789abcdef");

    Assert.areEqual(JSON.stringify(["k1", "2026-12-09T10:00:00.000Z", "2026-12-09T11:00:00.000Z", "teamrun.apiKey0123456789abcdef0123456789abcdef"]),
      JSON.stringify([stored.id, stored.createdAt, stored.updatedAt, stored.reference]));
  }
}
