/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GroupStateCase {
  public readonly state: string;
  public readonly between: string;

  public constructor(state: string, between: string) {
    this.state = state;
    this.between = between;
  }
}
