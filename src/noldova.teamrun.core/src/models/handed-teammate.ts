/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Provider, RequestedSettings, Teammate } from "@noldova/teamrun.protocol";

export class HandedTeammate {
  public readonly teammate: Teammate;
  public readonly provider: Provider;
  public readonly requested: RequestedSettings;
  public readonly mode: string;
  public readonly cappedFrom: string | null;
  public readonly level: number;
  public readonly ceiling: number;
  public readonly ceilingName: string;

  public constructor(teammate: Teammate, provider: Provider, requested: RequestedSettings, mode: string, cappedFrom: string | null, level: number,
    ceiling: number, ceilingName: string) {
    this.teammate = teammate;
    this.provider = provider;
    this.requested = requested;
    this.mode = mode;
    this.cappedFrom = cappedFrom;
    this.level = level;
    this.ceiling = ceiling;
    this.ceilingName = ceilingName;
  }
}
