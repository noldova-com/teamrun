/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EntryRun {
  public readonly exitCode: number;
  public readonly files: readonly string[];
  public readonly stoppedClaiming: boolean;

  public constructor(exitCode: number, files: readonly string[], stoppedClaiming: boolean) {
    this.exitCode = exitCode;
    this.files = files;
    this.stoppedClaiming = stoppedClaiming;
  }
}
