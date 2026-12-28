/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type PlanUsage, type Provider, SustainEntry, type TeammateFallback } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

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

  public get account(): string {
    return [this.provider.id, this.usage?.pool ?? String.empty].join(Resources.limitPoolSeparator);
  }

  public get sustainEntry(): SustainEntry {
    return new SustainEntry(this.entry, this.account, this.provider.kind, this.hasRoom, this.soonestReset);
  }

  public isSameAs(other: AccountUse): boolean {
    return this.provider.id === other.provider.id && this.usage === other.usage;
  }
}
