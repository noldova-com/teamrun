/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { PlanWindow } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { LimitStop } from "./limit-stop.js";

export class AccountRefusal {
  public readonly stop: LimitStop;
  private readonly windows: readonly PlanWindow[];

  public constructor(stop: LimitStop, windows: readonly PlanWindow[]) {
    this.stop = stop;
    this.windows = windows;
  }

  public static of(held: AccountRefusal | null, seenAt: string, reset: number | null, windows: readonly PlanWindow[], now: number): AccountRefusal | null {
    const known = reset ?? AccountRefusal.nearResetOf(windows, now);
    const stop = Object.isNull(held) || held.stop.isOver(now) ? LimitStop.at(seenAt, known, now) : held.stop.afterNotice(seenAt, known, now);
    return Object.isNull(stop) ? null : new AccountRefusal(stop, windows);
  }

  public stopWith(read: LimitStop | null): LimitStop {
    if (Object.isNull(read) || Object.isNull(read.resetsAt))
      return this.stop;
    return Object.isNull(this.stop.resetsAt) || Date.parse(read.resetsAt) > Date.parse(this.stop.resetsAt) ? read : this.stop;
  }

  public afterRead(windows: readonly PlanWindow[], readAt: string, now: number): AccountRefusal | null {
    if (this.stop.isOver(now))
      return null;
    if (Date.parse(readAt) <= Date.parse(this.stop.seenAt))
      return this;
    if (Object.isNull(this.stop.resetsAt)) {
      const reset = AccountRefusal.nearResetOf(windows, now);
      return Object.isNull(reset) ? null : new AccountRefusal(new LimitStop(this.stop.seenAt, new Date(reset).toISOString()), windows);
    }
    if (windows.length === 0)
      return this;
    return this.hasRoom(windows, Date.parse(this.stop.resetsAt)) ? null : new AccountRefusal(this.stop, windows);
  }

  private hasRoom(windows: readonly PlanWindow[], reset: number): boolean {
    const before = AccountRefusal.refusedOf(this.windows, reset);
    const after = Object.isUndefined(before) ? AccountRefusal.refusedOf(windows, reset) : windows.find(t => t.name === before.name);
    const refusedAt = Object.isUndefined(before) ? Resources.nearFullPercent : AccountRefusal.percentOf(before);
    return !Object.isUndefined(after) && AccountRefusal.percentOf(after) < refusedAt;
  }

  private static refusedOf(windows: readonly PlanWindow[], reset: number): PlanWindow | undefined {
    return AccountRefusal.byUse(windows)
      .find(t => !Object.isNull(t.resetsAt) && Math.abs(Date.parse(t.resetsAt) - reset) < Resources.refusedResetTolerance);
  }

  private static nearResetOf(windows: readonly PlanWindow[], now: number): number | null {
    const resets = AccountRefusal.byUse(windows).filter(t => AccountRefusal.percentOf(t) >= Resources.nearFullPercent)
      .flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
    return resets.find(t => t > now) ?? null;
  }

  private static byUse(windows: readonly PlanWindow[]): readonly PlanWindow[] {
    return windows.toSorted((a, b) => AccountRefusal.percentOf(b) - AccountRefusal.percentOf(a));
  }

  private static percentOf(window: PlanWindow): number {
    const { usedPercent, used, allowance } = window;
    if (!Object.isNull(usedPercent))
      return Math.round(usedPercent);
    return Object.isNull(used) || Object.isNull(allowance) || allowance === 0 ? 0 : Math.round(used / allowance * Resources.percentScale);
  }
}
