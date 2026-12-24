/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { KnownDrive } from "./known-drive.js";

export class DriveList {
  public readonly drives: ReadonlyMap<string, KnownDrive>;
  public readonly unclear: ReadonlySet<string>;
  public readonly isWhole: boolean;

  public constructor(drives: ReadonlyMap<string, KnownDrive> = new Map(), unclear: ReadonlySet<string> = new Set(), isWhole: boolean = false) {
    this.drives = drives;
    this.unclear = unclear;
    this.isWhole = isWhole;
  }

  public lacks(letter: string): boolean {
    return this.isWhole && !this.drives.has(letter) && !this.unclear.has(letter);
  }
}
