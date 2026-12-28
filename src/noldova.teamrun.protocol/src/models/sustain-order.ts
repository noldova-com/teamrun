/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SustainEntry } from "./sustain-entry.js";
import type { TeammateFallback } from "./teammate-fallback.js";

export class SustainOrder {
  private readonly own: SustainEntry;
  private readonly entries: readonly SustainEntry[];
  private readonly ownElsewhere: TeammateFallback | null;
  private readonly resetsSoonestFirst: boolean;

  public constructor(own: SustainEntry, takeOvers: readonly SustainEntry[], ownElsewhere: TeammateFallback | null, resetsSoonestFirst: boolean) {
    this.own = own;
    this.entries = [own, ...takeOvers];
    this.ownElsewhere = ownElsewhere;
    this.resetsSoonestFirst = resetsSoonestFirst;
  }

  public leftFrom(current: string | null): readonly SustainEntry[] {
    const at = this.entries.findIndex(t => t.isOn(current));
    const after = [...this.entries.slice(at + 1), ...this.entries.slice(0, at + 1)].filter(t => t.isLeft);
    const ordered = this.resetsSoonestFirst ? after.toSorted((a, b) => SustainEntry.compareResets(a, b)) : after;
    const isAway = this.entries[at]?.kind !== this.own.kind;
    return ordered.toSorted((a, b) => this.rankOf(a, current, isAway) - this.rankOf(b, current, isAway));
  }

  private rankOf(entry: SustainEntry, current: string | null, isAway: boolean): number {
    const isHome = entry.kind === this.own.kind;
    const isFirst = isHome ? isAway && entry === this.own : entry.entry === this.ownElsewhere;
    return (isHome ? 0 : 3) + (entry.isOn(current) ? 0 : isFirst ? 1 : 2);
  }
}
