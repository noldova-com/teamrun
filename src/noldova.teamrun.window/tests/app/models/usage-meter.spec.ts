/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UsageLevel } from "../../../src/app/enums/usage-level";
import { UsageMeter } from "../../../src/app/models/usage-meter";

describe("UsageMeter", () => {
  it("keeps a meter's label, percent or none, text, level and description", () => {
    const meters = [new UsageMeter("5 h", 80, "80%", UsageLevel.Warning, "Resets at 9:00"), new UsageMeter("Week", null, "—", UsageLevel.Normal, "")];

    expect(meters.map(t => [t.label, t.percent, t.text, t.level, t.description]))
      .toEqual([["5 h", 80, "80%", UsageLevel.Warning, "Resets at 9:00"], ["Week", null, "—", UsageLevel.Normal, ""]]);
  });
});
