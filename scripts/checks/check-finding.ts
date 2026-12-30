/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CheckFinding {
  public readonly index: number;
  public readonly problem: string;

  public constructor(index: number, problem: string) {
    this.index = index;
    this.problem = problem;
  }
}
