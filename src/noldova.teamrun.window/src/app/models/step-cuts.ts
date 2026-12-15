/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepCuts {
  public readonly input: boolean;
  public readonly output: boolean;

  public constructor(input: boolean, output: boolean) {
    this.input = input;
    this.output = output;
  }
}
