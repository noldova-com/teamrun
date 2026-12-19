/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class AntigravityLimitResets {
  private readonly noticed: Map<string, number> = new Map();

  public hasRoom(windows: readonly PlanWindow[], pool: string | null): boolean {
    return [...Resources.antigravityWindowNames.values()].every(t => windows.some(u => u.pool === pool && u.name === t && !u.isUsedUp));
  }

  public stop(providerId: string | null, pool: string | null, windows: readonly PlanWindow[], noticedAt: number | null, now: number): readonly PlanWindow[] {
    if (!Object.isNull(noticedAt))
      this.noticed.set(AntigravityLimitResets.keyOf(providerId, pool), noticedAt);
    const shown = windows.some(t => t.pool === pool && t.isUsedUp) ? windows
      : [...windows, new PlanWindow(PlanWindowName.Quota, Resources.percentScale, null, null, null, false, null, pool)];
    return this.settle(providerId, shown, now).map(t => t.pool === pool && t.isUsedUp && !Object.isNull(t.resetsAt) && Date.parse(t.resetsAt) < now
      ? AntigravityLimitResets.withReset(t, null) : t);
  }

  public settle(providerId: string | null, windows: readonly PlanWindow[], now: number): readonly PlanWindow[] {
    return windows.map(t => t.isUsedUp ? this.settled(providerId, windows, t, now) : t);
  }

  public static latestOf(windows: readonly PlanWindow[], pool: string | null): string | null {
    const resets = windows.filter(t => t.pool === pool && t.isUsedUp).map(t => t.resetsAt);
    const known = resets.filter(t => !Object.isNull(t));
    return known.length < resets.length || known.length === 0 ? null : new Date(Math.max(...known.map(t => Date.parse(t)))).toISOString();
  }

  private settled(providerId: string | null, windows: readonly PlanWindow[], window: PlanWindow, now: number): PlanWindow {
    const noticed = this.noticed.get(AntigravityLimitResets.keyOf(providerId, window.pool));
    const floor = Object.isUndefined(noticed) || noticed < now ? null : noticed;
    const own = AntigravityLimitResets.comingOf(window, now);
    if (!Object.isNull(own) && own >= (floor ?? own))
      return window;
    const others = windows.filter(t => t.pool === window.pool && t.isUsedUp).flatMap(t => AntigravityLimitResets.comingOf(t, now) ?? []);
    const reset = floor ?? (others.length === 0 ? null : Math.max(...others));
    return Object.isNull(reset) ? window : AntigravityLimitResets.withReset(window, new Date(reset).toISOString());
  }

  private static comingOf(window: PlanWindow, now: number): number | null {
    const reset = Object.isNull(window.resetsAt) ? Number.NaN : Date.parse(window.resetsAt);
    return reset > now ? reset : null;
  }

  private static withReset(window: PlanWindow, resetsAt: string | null): PlanWindow {
    return new PlanWindow(window.name, window.usedPercent, resetsAt, window.used, window.allowance, window.unlimited, window.balance, window.pool);
  }

  private static keyOf(providerId: string | null, pool: string | null): string {
    return JSON.stringify([providerId, pool]);
  }
}
