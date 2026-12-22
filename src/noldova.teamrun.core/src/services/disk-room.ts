/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statfsSync } from "node:fs";

import { DiskRoomException } from "../exceptions/disk-room.exception.js";
import { Resources } from "../resources.js";

export class DiskRoom {
  private readonly folder: string;
  private readonly reserve: number;

  public constructor(folder: string, reserve: number = Resources.compactionReserveBytes) {
    this.folder = folder;
    this.reserve = reserve;
  }

  public require(): void {
    const free = DiskRoom.measureFreeBytes(this.folder);
    if (free < this.reserve)
      throw new DiskRoomException(Resources.formatDiskRoomShort(this.reserve, free));
  }

  public static measureFreeBytes(folder: string): number {
    const space = statfsSync(folder);
    return space.bavail * space.bsize;
  }
}
