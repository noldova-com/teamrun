/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TemporaryFolder } from "../processes/temporary-folder.ts";
import type { OpeningDisk } from "./opening-disk.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningPlace {
  private static readonly LINUX_PLATFORM: string = "linux";
  private static readonly LINUX_DISK_ROOT: string = "/var/tmp";
  private static readonly DATABASES: number = 18;
  private static readonly BUILDS: number = 12;

  private readonly readDiskAsync: (folder: string) => Promise<OpeningDisk>;

  public constructor(readDiskAsync: (folder: string) => Promise<OpeningDisk>) {
    this.readDiskAsync = readDiskAsync;
  }

  public static locateRoots(platform: string): readonly string[] {
    const root = TemporaryFolder.locateRoot(platform);
    return platform === OpeningPlace.LINUX_PLATFORM ? [root, OpeningPlace.LINUX_DISK_ROOT] : [root];
  }

  public async chooseAsync(roots: readonly string[], checkout: string): Promise<string> {
    const built = await this.readDiskAsync(checkout);
    if (!built.hasRoom(OpeningPlace.BUILDS))
      throw new ProfileException(`There isn't enough free space: ${checkout} has ${built.describe(OpeningPlace.BUILDS)} the four builds need.`);
    const found: string[] = [];
    for (const root of roots) {
      const disk = await this.readDiskAsync(root);
      const isShared = disk.device === built.device;
      const needed = OpeningPlace.DATABASES + (isShared ? OpeningPlace.BUILDS : 0);
      if (disk.hasRoom(needed))
        return root;
      found.push(`${root} has ${disk.describe(needed)} the made-up databases${isShared ? " and the four builds on the same disk" : ""} need`);
    }
    throw new ProfileException(`There isn't enough free space: ${found.join(", and ")}.`);
  }
}
