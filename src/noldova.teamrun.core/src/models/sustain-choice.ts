/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

export class SustainChoice {
  public readonly teammate: Teammate;
  public readonly own: TeammateFallback;
  public readonly entry: TeammateFallback;

  public constructor(teammate: Teammate, own: TeammateFallback, entry: TeammateFallback) {
    this.teammate = teammate;
    this.own = own;
    this.entry = entry;
  }
}
