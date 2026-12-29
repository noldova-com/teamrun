/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SustainEntry } from "./sustain-entry.js";
import type { SustainList } from "./sustain-list.js";
import type { TeammateFallback } from "./teammate-fallback.js";

export class SustainOrder {
  private readonly own: SustainEntry;
  private readonly entries: readonly SustainEntry[];
  private readonly ownElsewhere: TeammateFallback | null;
  private readonly resetsSoonestFirst: boolean;
  private readonly ownList: SustainList | null;

  public constructor(own: SustainEntry, takeOvers: readonly SustainEntry[], ownElsewhere: TeammateFallback | null, resetsSoonestFirst: boolean,
    ownList: SustainList | null = null) {
    this.own = own;
    this.entries = [own, ...takeOvers];
    this.ownElsewhere = ownElsewhere;
    this.resetsSoonestFirst = resetsSoonestFirst;
    this.ownList = ownList;
  }

  public leftFrom(current: string | null, pinned: readonly string[] = [], worksOn: readonly TeammateFallback[] = []): readonly SustainEntry[] {
    const inUse = this.entryOn(current, worksOn);
    const listed = this.entries.filter(t => this.isOfOwnList(t));
    const ordered = [...SustainOrder.inTurn(SustainOrder.leftAfter(this.entries, inUse).filter(t => !listed.includes(t)), this.resetsSoonestFirst),
      ...SustainOrder.inTurn(SustainOrder.leftAfter(listed, listed.find(t => this.isInUseOfOwnList(t))), this.ownList?.resetsSoonestFirst === true)];
    const isAway = Object.isUndefined(inUse) || !this.isHome(inUse);
    const sorted = ordered.toSorted((a, b) => this.rankOf(a, current, isAway) - this.rankOf(b, current, isAway));
    const first = pinned.map(t => sorted.find(u => u === this.entryOn(t, worksOn)) ?? sorted.find(u => u.isOn(t))).find(t => !Object.isUndefined(t));
    return Object.isUndefined(first) ? sorted : [first, ...sorted.filter(t => t !== first)];
  }

  private entryOn(account: string | null, worksOn: readonly TeammateFallback[]): SustainEntry | undefined {
    const entries = this.entries.filter(t => t.isOn(account));
    return worksOn.map(t => entries.find(u => u.entry.equals(t))).find(t => !Object.isUndefined(t)) ?? entries[0];
  }

  private rankOf(entry: SustainEntry, current: string | null, isAway: boolean): number {
    const place = entry.isOn(current) || this.isInUseOfOwnList(entry) ? 0 : isAway && entry === this.own ? 1 : entry.entry === this.ownElsewhere ? 2 : 3;
    return (this.isHome(entry) ? place : place + 4) + (this.isOfOwnList(entry) ? 8 : 0);
  }

  private isOfOwnList(entry: SustainEntry): boolean {
    return this.ownList?.entries.includes(entry.entry) === true;
  }

  private isInUseOfOwnList(entry: SustainEntry): boolean {
    return !Object.isNull(this.ownList) && entry.entry === this.ownList.worksOn;
  }

  private static leftAfter(entries: readonly SustainEntry[], inUse: SustainEntry | undefined): readonly SustainEntry[] {
    const start = Object.isUndefined(inUse) ? 0 : entries.indexOf(inUse);
    return [...entries.slice(start), ...entries.slice(0, start)].filter(t => t.isLeft);
  }

  private static inTurn(entries: readonly SustainEntry[], resetsSoonestFirst: boolean): readonly SustainEntry[] {
    return resetsSoonestFirst ? entries.toSorted((a, b) => SustainEntry.compareResets(a, b)) : entries;
  }

  private isHome(entry: SustainEntry): boolean {
    return entry.kind === this.own.kind && (entry.account === this.own.account || entry.entry.providerId !== this.own.entry.providerId);
  }
}
