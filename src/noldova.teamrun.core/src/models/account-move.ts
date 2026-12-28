/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate, TeammateFallback, TeammateMoveRefusal } from "@noldova/teamrun.protocol";

export class AccountMove {
  public readonly teammate: Teammate;
  public readonly entry: TeammateFallback | null;
  public readonly reason: TeammateMoveRefusal | null;

  public constructor(teammate: Teammate, entry: TeammateFallback | null, reason: TeammateMoveRefusal | null) {
    this.teammate = teammate;
    this.entry = entry;
    this.reason = reason;
  }
}
