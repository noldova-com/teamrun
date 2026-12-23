/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class NpmRelease {
  public readonly version: string;
  public readonly isWithdrawn: boolean;

  public constructor(version: string, isWithdrawn: boolean) {
    this.version = version;
    this.isWithdrawn = isWithdrawn;
  }
}
