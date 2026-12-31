/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningPlace } from "../../opening-place.ts";

export class OpeningPlaceFixture {
  public static chooseAsync(free: ReadonlyMap<string, number>): Promise<string> {
    return new OpeningPlace(t => Promise.resolve(free.get(t) ?? 0)).chooseAsync([...free.keys()]);
  }
}
