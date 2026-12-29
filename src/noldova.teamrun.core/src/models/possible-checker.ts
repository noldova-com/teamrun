/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CheckCandidate } from "@noldova/teamrun.protocol";

import type { CheckerReach } from "../enums/checker-reach.js";

export class PossibleChecker {
  public readonly candidate: CheckCandidate;
  public readonly reach: CheckerReach;

  public constructor(candidate: CheckCandidate, reach: CheckerReach) {
    this.candidate = candidate;
    this.reach = reach;
  }
}
