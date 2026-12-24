/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningTimes } from "../../opening-times.ts";

export class OpeningTimesFixture {
  public static of(...values: readonly (number | null)[]): OpeningTimes {
    const times = new OpeningTimes();
    for (const value of values)
      times.add(value);
    return times;
  }
}
