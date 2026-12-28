/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PlanUsage, Provider, TeammateFallback } from "@noldova/teamrun.protocol";

export class AccountUse {
  public readonly provider: Provider;
  public readonly usage: PlanUsage | null;
  public readonly entry: TeammateFallback;

  public constructor(provider: Provider, usage: PlanUsage | null, entry: TeammateFallback) {
    this.provider = provider;
    this.usage = usage;
    this.entry = entry;
  }

  public get hasRoom(): boolean {
    return this.usage?.usedUp !== true;
  }

  public get soonestReset(): number {
    return Math.min(...(this.usage?.windows ?? []).flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]));
  }

  public isSameAs(other: AccountUse): boolean {
    return this.provider.id === other.provider.id && this.usage === other.usage;
  }

  public static compareResets(a: AccountUse, b: AccountUse): number {
    return a.soonestReset === b.soonestReset ? 0 : a.soonestReset - b.soonestReset;
  }
}
