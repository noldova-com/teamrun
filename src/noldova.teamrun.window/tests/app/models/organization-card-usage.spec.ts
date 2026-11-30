/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UsageLevel } from "../../../src/app/enums/usage-level";
import { OrganizationCardUsage } from "../../../src/app/models/organization-card-usage";
import { UsageMeter } from "../../../src/app/models/usage-meter";

describe("OrganizationCardUsage", () => {
  it("keeps the meter and how much of it is used", () => {
    const meter = new UsageMeter("Weekly", 40, "40%", UsageLevel.Normal, "40% of the week used");
    const usage = new OrganizationCardUsage(meter, 0.4);

    expect([usage.meter, usage.used]).toEqual([meter, 0.4]);
  });
});
