/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UsageLevel } from "../../../src/app/enums/usage-level";
import { ProviderRow } from "../../../src/app/models/provider-row";
import { ResetOffer } from "../../../src/app/models/reset-offer";
import { UsageMeter } from "../../../src/app/models/usage-meter";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ProviderRow", () => {
  it("keeps what a provider's row shows, and its own copy of the limits", () => {
    const limits = [new UsageMeter("5h", 40, "40%", UsageLevel.Warning, "Five hours")];
    const row = new ProviderRow(SampleData.provider, "Signed in", "green", "me@example.com", "Personal", true, false, true, "Signed in.", "Home", "Pro", limits,
      "No limits yet.", "Check the plan.", "codex login");

    expect([row.provider, row.status, row.dot, row.account, row.accountDetail, row.isNote, row.isFailed, row.isError, row.announcement, row.sameAccountAs, row.plan,
      row.limits, row.limits === limits, row.limitsNote, row.warning, row.command]).toEqual([SampleData.provider, "Signed in", "green", "me@example.com", "Personal",
      true, false, true, "Signed in.", "Home", "Pro", limits, false, "No limits yet.", "Check the plan.", "codex login"]);
  });

  it("counts as used up only when it is told so", () => {
    const row = (...given: readonly boolean[]): ProviderRow =>
      new ProviderRow(SampleData.provider, "", "", "", "", false, false, false, null, null, "", [], null, null, null, null, null, ...given);

    expect([row(true).isUsedUp, row().isUsedUp, row(true).hasMore]).toEqual([true, false, false]);
  });

  it("offers no reset unless it is given one", () => {
    const reset = new ResetOffer("1 free reset", null);
    const row = (given?: ResetOffer): ProviderRow =>
      new ProviderRow(SampleData.provider, "", "", "", "", false, false, false, null, null, "", [], null, null, null, null, given);

    expect([row(reset).reset, row().reset]).toEqual([reset, null]);
  });
});
