/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statfs } from "node:fs/promises";

import { TemporaryFolder } from "../processes/temporary-folder.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningPlace {
  private static readonly LINUX_PLATFORM: string = "linux";
  private static readonly LINUX_DISK_ROOT: string = "/var/tmp";
  private static readonly GIGABYTE: number = 1_000_000_000;
  private static readonly NEEDED: number = 16 * OpeningPlace.GIGABYTE;

  private readonly readFreeAsync: (root: string) => Promise<number>;

  public constructor(readFreeAsync: (root: string) => Promise<number>) {
    this.readFreeAsync = readFreeAsync;
  }

  public static locateRoots(platform: string): readonly string[] {
    const root = TemporaryFolder.locateRoot(platform);
    return platform === OpeningPlace.LINUX_PLATFORM ? [root, OpeningPlace.LINUX_DISK_ROOT] : [root];
  }

  public static async readFreeAsync(root: string): Promise<number> {
    const room = await statfs(root);
    return room.bavail * room.bsize;
  }

  public async chooseAsync(roots: readonly string[]): Promise<string> {
    const found: string[] = [];
    for (const root of roots) {
      const free = await this.readFreeAsync(root);
      if (free >= OpeningPlace.NEEDED)
        return root;
      found.push(`${root} has ${(free / OpeningPlace.GIGABYTE).toFixed(1)} GB`);
    }
    throw new ProfileException(`The made-up databases need ${OpeningPlace.NEEDED / OpeningPlace.GIGABYTE} GB of free space, but ${found.join(" and ")}.`);
  }
}
