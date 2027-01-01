/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GrokReleaseTarget {
  public readonly target: string;
  public readonly program: string;

  public constructor(target: string, program: string) {
    this.target = target;
    this.program = program;
  }
}
