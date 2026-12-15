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
  public readonly isEndKnown: boolean;
  public readonly branches: readonly string[];
  public readonly unnamed: number;
  public readonly shown: readonly ShownPush[];

  public constructor(startedAt: number, endedAt: number, isEndKnown: boolean, branches: readonly string[], unnamed: number, shown: readonly ShownPush[]) {
    this.startedAt = startedAt;
    this.endedAt = endedAt;
    this.isEndKnown = isEndKnown;
    this.branches = [...branches];
    this.unnamed = unnamed;
    this.shown = [...shown];
  }

  public matchesOf(entries: readonly PushLogEntry[]): readonly PushLogEntry[] {
    const first = Math.floor(this.startedAt / 1000);
    const last = Math.floor(this.endedAt / 1000);
    const within = entries.filter(t => t.seconds >= first && t.seconds <= last).toSorted((a, b) => a.seconds - b.seconds);
    const named = this.branches.flatMap(t => within.filter(e => e.branch === t).slice(0, this.isEndKnown ? undefined : 1));
    if (this.shown.length > 0)
      return within.filter(t => named.includes(t) || this.shown.some(s => s.shows(t)));
    const others = within.filter(t => !this.branches.includes(t.branch)).slice(0, this.unnamed);
    return within.filter(t => named.includes(t) || others.includes(t));
  }
}
