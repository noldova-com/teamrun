/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { PrivateStandingState } from "../enums/private-standing-state.js";

export class PrivateStanding {
  public readonly state: PrivateStandingState;
  public readonly gone: readonly string[];

  public constructor(state: PrivateStandingState, gone: readonly string[] = []) {
    this.state = state;
    this.gone = [...gone];
  }
}
