/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningBuilds } from "../../opening-builds.ts";

export class OpeningBuildsFixture {
  public static of(first: readonly (number | null)[], second: readonly (number | null)[]): OpeningBuilds {
    const builds = new OpeningBuilds();
    for (const value of first)
      builds.add(1, value);
    for (const value of second)
      builds.add(2, value);
    return builds;
  }
}
