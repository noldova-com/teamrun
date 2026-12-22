/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LeftOutPackage } from "./left-out-package.ts";

export class NpmCiAttempt {
  private static readonly LINE_PATTERN: RegExp = /\r?\n/;

  public readonly exitCode: number;
  public readonly log: string;
  public readonly leftOut: readonly LeftOutPackage[];

  public constructor(exitCode: number, log: string, leftOut: readonly LeftOutPackage[]) {
    this.exitCode = exitCode;
    this.log = log;
    this.leftOut = leftOut;
  }

  public listLeftOutLines(): readonly string[] {
    return this.log.split(NpmCiAttempt.LINE_PATTERN).filter(t => this.leftOut.some(u => u.isNamedIn(t)));
  }
}
