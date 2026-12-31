/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { OpeningDisk } from "../../opening-disk.ts";
import { OpeningPlace } from "../../opening-place.ts";

export class OpeningPlaceFixture {
  private static readonly CHECKOUT: string = "/checkout";
  public static readonly BUILDS: string = path.join(OpeningPlaceFixture.CHECKOUT, "_build", "opening");

  public static openAsync(disks: ReadonlyMap<string, OpeningDisk>, refusing: ReadonlyMap<string, string> = new Map()): Promise<string> {
    const roots = [...disks.keys()].filter(t => t !== OpeningPlaceFixture.BUILDS);
    const known = new Map([[OpeningPlaceFixture.CHECKOUT, OpeningPlaceFixture.disk(9, 900)], ...disks]);
    const place = new OpeningPlace(OpeningPlaceFixture.CHECKOUT,
      t => OpeningPlaceFixture.unlessRefused(refusing, "disk", t, known.get(t) ?? new OpeningDisk(0, 0)),
      t => OpeningPlaceFixture.unlessRefused(refusing, "clean", t, undefined));
    return place.openAsync(roots, t => OpeningPlaceFixture.unlessRefused(refusing, "create", t, t));
  }

  private static unlessRefused<T>(refusing: ReadonlyMap<string, string>, step: string, root: string, value: T): Promise<T> {
    return refusing.get(root) === step ? Promise.reject(new Error(`no ${step}`)) : Promise.resolve(value);
  }

  public static disk(device: number, gigabytes: number): OpeningDisk {
    return new OpeningDisk(device, gigabytes * 1_000_000_000);
  }
}
