/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MachineReading {
  public readonly freeMiB: number;
  public readonly cpuPercent: number | null;
  public readonly browsers: number | null;

  public constructor(freeMiB: number, cpuPercent: number | null, browsers: number | null) {
    this.freeMiB = freeMiB;
    this.cpuPercent = cpuPercent;
    this.browsers = browsers;
  }
}
