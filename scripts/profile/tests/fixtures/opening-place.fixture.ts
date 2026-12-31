/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningDisk } from "../../opening-disk.ts";
import { OpeningPlace } from "../../opening-place.ts";

export class OpeningPlaceFixture {
  public static readonly CHECKOUT: string = "/checkout";

  public static chooseAsync(disks: ReadonlyMap<string, OpeningDisk>): Promise<string> {
    const roots = [...disks.keys()].filter(t => t !== OpeningPlaceFixture.CHECKOUT);
    return new OpeningPlace(t => Promise.resolve(disks.get(t) ?? new OpeningDisk(0, 0))).chooseAsync(roots, OpeningPlaceFixture.CHECKOUT);
  }

  public static disk(device: number, gigabytes: number): OpeningDisk {
    return new OpeningDisk(device, gigabytes * 1_000_000_000);
  }
}
