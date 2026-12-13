/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BigIntStats } from "node:fs";

export class LocatedFile {
  public static readonly missing: LocatedFile = new LocatedFile(null, 0, 0n, 0n, false);
  public static readonly outside: LocatedFile = new LocatedFile(null, 0, 0n, 0n, true);

  public readonly path: string | null;
  public readonly bytes: number;
  public readonly isOutside: boolean;
  private readonly device: bigint;
  private readonly inode: bigint;

  private constructor(path: string | null, bytes: number, device: bigint, inode: bigint, isOutside: boolean) {
    this.path = path;
    this.bytes = bytes;
    this.device = device;
    this.inode = inode;
    this.isOutside = isOutside;
  }

  public static at(path: string, stats: BigIntStats): LocatedFile {
    return new LocatedFile(path, Number(stats.size), LocatedFile.deviceOf(stats), stats.ino, false);
  }

  public isSame(stats: BigIntStats): boolean {
    return stats.isFile() && stats.ino === this.inode && LocatedFile.deviceOf(stats) === this.device && Number(stats.size) === this.bytes;
  }

  private static deviceOf(stats: BigIntStats): bigint {
    return BigInt.asUintN(32, stats.dev);
  }
}
