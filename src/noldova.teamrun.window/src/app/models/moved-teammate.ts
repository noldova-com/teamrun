/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

export class MovedTeammate {
  public readonly own: Teammate;
  public readonly there: Teammate;

  public constructor(own: Teammate, there: Teammate) {
    this.own = own;
    this.there = there;
  }
}
