/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SeparateTestRun {
  private static readonly STOPPED: RegExp = /\nStopped before the \d+ checks that build, compile or run tests, because a check above failed: (.+)\.\n/;

  public readonly root: string;
  public readonly exitCode: number;
  public readonly text: string;

  public constructor(root: string, exitCode: number, text: string) {
    this.root = root;
    this.exitCode = exitCode;
    this.text = text;
  }

  public get stopped(): string {
    return SeparateTestRun.STOPPED.exec(this.text)?.[1] ?? "";
  }
}
