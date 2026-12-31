/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { stat, statfs } from "node:fs/promises";

export class OpeningDisk {
  private static readonly GIGABYTE: number = 1_000_000_000;

  public readonly device: number;
  public readonly free: number;

  public constructor(device: number, free: number) {
    this.device = device;
    this.free = free;
  }

  public static async readAsync(folder: string): Promise<OpeningDisk> {
    const room = await statfs(folder);
    return new OpeningDisk((await stat(folder)).dev, room.bavail * room.bsize);
  }

  public hasRoom(gigabytes: number): boolean {
    return this.free >= gigabytes * OpeningDisk.GIGABYTE;
  }

  public describe(gigabytes: number): string {
    return `${(Math.floor(this.free / OpeningDisk.GIGABYTE * 10) / 10).toFixed(1)} GB of the ${gigabytes} GB`;
  }
}
