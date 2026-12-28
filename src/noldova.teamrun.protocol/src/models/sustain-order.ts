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

  public leftFrom(current: string | null, pinned: readonly string[] = []): readonly SustainEntry[] {
    const at = this.entries.findIndex(t => t.isOn(current));
    const start = Math.max(at, 0);
    const after = [...this.entries.slice(start), ...this.entries.slice(0, start)].filter(t => t.isLeft);
    const ordered = this.resetsSoonestFirst ? after.toSorted((a, b) => SustainEntry.compareResets(a, b)) : after;
    const isAway = at < 0 || this.entries.slice(at, at + 1).some(t => !this.isHome(t));
    const sorted = ordered.toSorted((a, b) => this.rankOf(a, current, isAway) - this.rankOf(b, current, isAway));
    const first = pinned.map(t => sorted.find(u => u.isOn(t))).find(t => !Object.isUndefined(t));
    return Object.isUndefined(first) ? sorted : [first, ...sorted.filter(t => t !== first)];
  }

  private rankOf(entry: SustainEntry, current: string | null, isAway: boolean): number {
    const place = entry.isOn(current) ? 0 : isAway && entry === this.own ? 1 : entry.entry === this.ownElsewhere ? 2 : 3;
    return this.isHome(entry) ? place : place + 4;
  }

  private isHome(entry: SustainEntry): boolean {
    return entry.kind === this.own.kind && (entry.account === this.own.account || entry.entry.providerId !== this.own.entry.providerId);
  }
}
