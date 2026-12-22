/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MessageStateStep {
  public readonly state: string;
  public readonly input: number | null;

  public constructor(state: string, input: number | null = null) {
    this.state = state;
    this.input = input;
  }
}
