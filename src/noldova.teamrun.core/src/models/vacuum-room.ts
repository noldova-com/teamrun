/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Resources } from "../resources.js";

export class VacuumRoom {
  public readonly liveBytes: number;

  public constructor(liveBytes: number) {
    this.liveBytes = liveBytes;
  }

  public get needed(): number {
    return Math.ceil(this.liveBytes * Resources.vacuumSpaceMargin);
  }

  public get isWithinLimit(): boolean {
    return this.liveBytes <= Resources.vacuumLiveBytesLimit;
  }

  public available(dataFreeBytes: number, temporaryFreeBytes: number): number {
    return Math.min(dataFreeBytes / 2, temporaryFreeBytes);
  }

  public refusalOf(dataFreeBytes: number, temporaryFreeBytes: number): string | null {
    const available = this.available(dataFreeBytes, temporaryFreeBytes);
    return available < this.needed ? Resources.formatVacuumSkipped(this.needed, available) : null;
  }
}
