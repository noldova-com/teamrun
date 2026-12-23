/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { PushLogEntry } from "./push-log-entry.js";
import type { ShownPush } from "./shown-push.js";

export class PushStep {
  public readonly startedAt: number;
  public readonly endedAt: number;
  public readonly branches: readonly string[];
  public readonly unnamed: number;
  public readonly shown: readonly ShownPush[];

  public constructor(startedAt: number, endedAt: number, branches: readonly string[], unnamed: number, shown: readonly ShownPush[]) {
    this.startedAt = startedAt;
    this.endedAt = endedAt;
    this.branches = [...branches];
    this.unnamed = unnamed;
    this.shown = [...shown];
  }

  public matchesOf(entries: readonly PushLogEntry[]): readonly PushLogEntry[] {
    const first = Math.floor(this.startedAt / 1000);
    const last = Math.floor(this.endedAt / 1000);
    const within = entries.filter(t => t.seconds >= first && t.seconds <= last).toSorted((a, b) => a.seconds - b.seconds);
    const shown = new Set<PushLogEntry>();
    for (const push of this.shown) {
      const entry = within.find(t => !shown.has(t) && push.shows(t));
      if (!Object.isUndefined(entry))
        shown.add(entry);
    }
    const quiet = this.branches.filter(t => !this.shown.some(s => s.branch === t));
    const named = [...Map.groupBy(quiet, t => t)].flatMap(([branch, pushes]) => PushStep.sureOf(within.filter(t => t.branch === branch), pushes.length));
    const others = PushStep.sureOf(within.filter(t => !this.branches.includes(t.branch)), this.shown.length > 0 ? 0 : this.unnamed);
    return within.filter(t => shown.has(t) || named.includes(t) || others.includes(t));
  }

  private static sureOf(entries: readonly PushLogEntry[], pushes: number): readonly PushLogEntry[] {
    return entries.length > pushes ? [] : entries;
  }
}
