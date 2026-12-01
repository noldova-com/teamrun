/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class NpmCiAttempt {
  public readonly exitCode: number;
  public readonly log: string;

  public constructor(exitCode: number, log: string) {
    this.exitCode = exitCode;
    this.log = log;
  }
}
