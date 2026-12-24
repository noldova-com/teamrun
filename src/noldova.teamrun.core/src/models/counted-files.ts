/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CountedFiles {
  public readonly size: number;
  public readonly files: number;
  public readonly changedAt: number;
  public readonly touchedAt: number;

  public constructor(size: number, files: number, changedAt: number, touchedAt: number) {
    this.size = size;
    this.files = files;
    this.changedAt = changedAt;
    this.touchedAt = touchedAt;
  }
}
