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
import { RefusedWindow } from "./refused-window.js";

export class AccountRefusal {
  public readonly stop: LimitStop;

  public constructor(stop: LimitStop) {
    this.stop = stop;
  }

  public static of(held: AccountRefusal | null, seenAt: string, reset: number | null, windows: readonly PlanWindow[], now: number): AccountRefusal | null {
    const known = reset ?? AccountRefusal.nearResetOf(windows, now);
    const last = Object.isNull(held) || held.stop.isOver(now) ? null : held.stop;
    const stop = Object.isNull(last) ? LimitStop.at(seenAt, known, now) : last.afterNotice(seenAt, known, now);
    if (Object.isNull(stop))
      return null;
    const kept = AccountRefusal.resetOf(last) === AccountRefusal.resetOf(stop) ? last?.refused ?? null : null;
    return new AccountRefusal(new LimitStop(stop.seenAt, stop.resetsAt, AccountRefusal.refusedOf(windows, stop) ?? kept));
  }

  public stopWith(read: LimitStop | null): LimitStop {
    if (Object.isNull(read) || Object.isNull(read.resetsAt))
      return this.stop;
    return Object.isNull(this.stop.resetsAt) || Date.parse(read.resetsAt) > Date.parse(this.stop.resetsAt) ? read : this.stop;
  }

  public afterRead(windows: readonly PlanWindow[], readAt: string, now: number): AccountRefusal | null {
    if (this.stop.isOver(now))
      return null;
    const { seenAt, resetsAt, refused } = this.stop;
    if (Date.parse(readAt) <= Date.parse(seenAt))
      return this;
    if (Object.isNull(resetsAt))
      return AccountRefusal.learnedFrom(windows, seenAt, now);
    const read = Object.isNull(refused) ? AccountRefusal.refusedOf(windows, this.stop) : AccountRefusal.namedOf(windows, refused.name);
    if (Object.isNull(read) || read.percent === refused?.percent)
      return this;
    return read.percent < (refused?.percent ?? Resources.nearFullPercent) ? null : new AccountRefusal(new LimitStop(seenAt, resetsAt, read));
  }

  private static learnedFrom(windows: readonly PlanWindow[], seenAt: string, now: number): AccountRefusal | null {
    const reset = AccountRefusal.nearResetOf(windows, now);
    if (Object.isNull(reset))
      return null;
    const resetsAt = new Date(reset).toISOString();
    return new AccountRefusal(new LimitStop(seenAt, resetsAt, AccountRefusal.refusedOf(windows, new LimitStop(seenAt, resetsAt))));
  }

  private static resetOf(stop: LimitStop | null): number | null {
    const resetsAt = stop?.resetsAt ?? null;
    return Object.isNull(resetsAt) ? null : Date.parse(resetsAt);
  }

  private static refusedOf(windows: readonly PlanWindow[], stop: LimitStop): RefusedWindow | null {
    const reset = AccountRefusal.resetOf(stop);
    return AccountRefusal.markOf(AccountRefusal.byUse(windows).find(t => !Object.isNull(reset) && !Object.isNull(t.resetsAt)
      && Math.abs(Date.parse(t.resetsAt) - reset) < Resources.refusedResetTolerance));
  }

  private static namedOf(windows: readonly PlanWindow[], name: string): RefusedWindow | null {
    return AccountRefusal.markOf(windows.find(t => t.name === name));
  }

  private static markOf(window: PlanWindow | undefined): RefusedWindow | null {
    return Object.isUndefined(window) ? null : new RefusedWindow(window.name, window.percent);
  }

  private static nearResetOf(windows: readonly PlanWindow[], now: number): number | null {
    const resets = AccountRefusal.byUse(windows).filter(t => t.percent >= Resources.nearFullPercent)
      .flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
    return resets.find(t => t > now) ?? null;
  }

  private static byUse(windows: readonly PlanWindow[]): readonly PlanWindow[] {
    return windows.toSorted((a, b) => b.percent - a.percent);
  }
}
