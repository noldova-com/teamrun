/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

export class StepRoster {
  public static readonly none: StepRoster = new StepRoster([], null);

  public readonly teammates: readonly Teammate[];
  public readonly senderId: string | null;

  public constructor(teammates: readonly Teammate[], senderId: string | null) {
    this.teammates = teammates;
    this.senderId = senderId;
  }
}
