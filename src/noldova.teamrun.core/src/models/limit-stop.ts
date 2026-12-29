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
import type { RefusedWindow } from "./refused-window.js";

export class LimitStop {
  public readonly seenAt: string;
  public readonly resetsAt: string | null;
  public readonly refused: RefusedWindow | null;

  public constructor(seenAt: string, resetsAt: string | null, refused: RefusedWindow | null = null) {
    this.seenAt = seenAt;
    this.resetsAt = resetsAt;
    this.refused = refused;
  }

  public static of(windows: readonly PlanWindow[], readAt: string, now: number): LimitStop | null {
    const usedUp = windows.filter(t => t.isUsedUp);
    return usedUp.length === 0 ? null : LimitStop.at(readAt, LimitStop.latestOf(usedUp), now);
  }

  public static at(seenAt: string, reset: number | null, now: number): LimitStop | null {
    if (Object.isNull(reset))
      return new LimitStop(seenAt, null);
    return reset > now ? new LimitStop(seenAt, new Date(reset).toISOString()) : null;
  }

  public static hasRoom(windows: readonly PlanWindow[]): boolean {
    return LimitStop.isWhole(windows) && !windows.some(t => t.isUsedUp);
  }

  public isOver(now: number): boolean {
    return !Object.isNull(this.resetsAt) && Date.parse(this.resetsAt) <= now;
  }

  public afterNotice(seenAt: string, reset: number | null, now: number): LimitStop | null {
    const known = [reset, Object.isNull(this.resetsAt) ? null : Date.parse(this.resetsAt)].filter(t => !Object.isNull(t));
    return LimitStop.at(seenAt, known.length === 0 ? null : Math.max(...known), now);
  }

  public afterRead(windows: readonly PlanWindow[], readAt: string, now: number): LimitStop | null {
    if (this.isOver(now))
      return LimitStop.of(windows, readAt, now);
    if (Date.parse(readAt) <= Date.parse(this.seenAt) || !LimitStop.isWhole(windows))
      return this;
    if (LimitStop.hasRoom(windows))
      return null;
    const later = LimitStop.latestOf(windows.filter(t => t.isUsedUp));
    return Object.isNull(later) || Object.isNull(this.resetsAt) || later <= Date.parse(this.resetsAt) ? this
      : new LimitStop(this.seenAt, new Date(later).toISOString());
  }

  private static isWhole(windows: readonly PlanWindow[]): boolean {
    return Resources.limitPoolWindows.every(t => windows.some(u => u.name === t));
  }

  private static latestOf(usedUp: readonly PlanWindow[]): number | null {
    const resets = usedUp.flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
    return resets.length < usedUp.length ? null : Math.max(...resets);
  }
}
