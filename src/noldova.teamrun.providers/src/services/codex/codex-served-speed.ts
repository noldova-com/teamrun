/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class CodexServedSpeed {
  public readonly speed: string | null;
  public readonly unavailable: string | null;

  private constructor(speed: string | null, unavailable: string | null) {
    this.speed = speed;
    this.unavailable = unavailable;
  }

  public static of(requested: string | null, tier: string | null | undefined): CodexServedSpeed {
    if (Object.isNull(requested) || Object.isUndefined(tier))
      return new CodexServedSpeed(null, null);
    const speed = Object.isNull(tier) || tier === Resources.codexDefaultTier ? Resources.codexStandardTier : tier;
    return new CodexServedSpeed(speed, speed === requested ? null : Resources.codexTierNotServedReason);
  }

  public applyTo(observed: ObservedSettings): ObservedSettings {
    return new ObservedSettings(observed.kind, observed.model, observed.effort, observed.harnessVersion, observed.unavailableModel, this.speed, this.unavailable);
  }
}
