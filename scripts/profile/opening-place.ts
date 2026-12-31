/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { TemporaryFolder } from "../processes/temporary-folder.ts";
import type { OpeningDisk } from "./opening-disk.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningPlace {
  private static readonly LINUX_PLATFORM: string = "linux";
  private static readonly LINUX_DISK_ROOT: string = "/var/tmp";
  private static readonly DATABASES: number = 22;
  private static readonly BUILDS: number = 14;
  private static readonly FOLDER: readonly string[] = ["_build", "opening"];

  public readonly builds: string;
  private readonly readDiskAsync: (folder: string) => Promise<OpeningDisk>;
  private readonly cleanAsync: (root: string) => Promise<void>;

  public constructor(checkout: string, readDiskAsync: (folder: string) => Promise<OpeningDisk>, cleanAsync: (root: string) => Promise<void>) {
    this.builds = path.join(checkout, ...OpeningPlace.FOLDER);
    this.readDiskAsync = readDiskAsync;
    this.cleanAsync = cleanAsync;
  }

  public static locateRoots(platform: string): readonly string[] {
    const root = TemporaryFolder.locateRoot(platform);
    return platform === OpeningPlace.LINUX_PLATFORM ? [root, OpeningPlace.LINUX_DISK_ROOT] : [root];
  }

  public async openAsync<T>(roots: readonly string[], createAsync: (root: string) => Promise<T>): Promise<T> {
    const refusals = new Map<string, string>();
    for (const root of roots)
      await this.cleanAsync(root).catch((error: unknown) => refusals.set(root, OpeningPlace.refusalOf(root, error)));
    const built = await this.readDiskAsync(this.builds);
    const hasBuildRoom = built.hasRoom(OpeningPlace.BUILDS);
    const found: string[] = [];
    let sharesAll = true;
    for (const root of roots.filter(t => !refusals.has(t))) {
      try {
        const disk = await this.readDiskAsync(root);
        const isShared = disk.device === built.device;
        const needed = OpeningPlace.DATABASES + (isShared ? OpeningPlace.BUILDS : 0);
        sharesAll &&= isShared;
        if (!disk.hasRoom(needed))
          found.push(`${root} has ${disk.describe(needed)} the made-up databases${isShared ? " and the four builds on the same disk" : ""} need`);
        else if (hasBuildRoom)
          return await createAsync(root);
      }
      catch (error) {
        refusals.set(root, OpeningPlace.refusalOf(root, error));
      }
    }
    found.push(...refusals.values());
    if (!hasBuildRoom && !(sharesAll && refusals.size === 0))
      found.unshift(`${this.builds} has ${built.describe(OpeningPlace.BUILDS)} the four builds need`);
    throw new ProfileException(`There isn't enough room to compare the versions: ${found.join(", and ")}.`);
  }

  private static refusalOf(root: string, error: unknown): string {
    return `${root} can't take the ${OpeningPlace.DATABASES} GB of the made-up databases: ${error instanceof Error ? error.message : String(error)}`;
  }
}
