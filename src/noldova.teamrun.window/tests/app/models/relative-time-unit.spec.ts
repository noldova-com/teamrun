/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RelativeTimeUnit } from "../../../src/app/models/relative-time-unit";

describe("RelativeTimeUnit", () => {
  it("keeps a unit and how many minutes it spans", () => {
    const made = new RelativeTimeUnit("hour", 60);

    expect([made.unit, made.minutes]).toEqual(["hour", 60]);
  });
});
