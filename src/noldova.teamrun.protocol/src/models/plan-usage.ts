/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { PlanWindowName } from "../enums/plan-window-name.js";
import { Resources } from "../resources.js";
import { PlanWindow } from "./plan-window.js";
import { UsageResets } from "./usage-resets.js";

export class PlanUsage {
  public readonly kind: string;
  public readonly providerId: string | null;
  public readonly windows: readonly PlanWindow[];
  public readonly readAt: string;
  public readonly plan: string | null;
  public readonly usedUp: boolean;
  public readonly usedUpUntil: string | null;
  public readonly pool: string | null;
  public readonly resets: UsageResets | null;
  public readonly refusedWindow: PlanWindow | null;

  public constructor(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan: string | null = null, usedUp: boolean = false,
    usedUpUntil: string | null = null, pool: string | null = windows[0]?.pool ?? null, resets: UsageResets | null = null,
    refusedWindow: PlanWindow | null = null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    if (!Object.isNull(providerId))
      ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    ArgumentException.throwIfNullOrWhitespace(readAt, Resources.readAtField);
    if (!Object.isNull(plan))
      ArgumentException.throwIfNullOrWhitespace(plan, Resources.planField);
    if (new Set(windows.map(t => t.name)).size !== windows.length)
      throw new ArgumentException(Resources.planWindowRepeated, Resources.windowsField);
    if (!Object.isNull(pool))
      ArgumentException.throwIfNullOrWhitespace(pool, Resources.poolField);
    if (windows.some(t => t.pool !== pool))
      throw new ArgumentException(Resources.planWindowPoolsMixed, Resources.windowsField);
    if (!Object.isNull(usedUpUntil)) {
      ArgumentException.throwIfNullOrWhitespace(usedUpUntil, Resources.usedUpUntilField);
      if (!usedUp)
        throw new ArgumentException(Resources.usedUpUntilWithoutUsedUp, Resources.usedUpUntilField);
    }
    if (!Object.isNull(refusedWindow) && !usedUp)
      throw new ArgumentException(Resources.refusedWindowWithoutUsedUp, Resources.refusedWindowField);

    this.kind = kind;
    this.providerId = providerId;
    this.windows = [...windows];
    this.readAt = readAt;
    this.plan = plan;
    this.usedUp = usedUp;
    this.usedUpUntil = usedUpUntil;
    this.pool = pool;
    this.resets = resets;
    this.refusedWindow = refusedWindow;
  }

  public get stoppedWindow(): PlanWindow | null {
    if (!this.usedUp)
      return null;
    const refused = this.refusedWindow;
    if (!Object.isNull(refused))
      return this.windows.find(t => t.name === refused.name) ?? refused;
    const names = Object.values(PlanWindowName);
    const until = Object.isNull(this.usedUpUntil) ? Number.NaN : Date.parse(this.usedUpUntil);
    const windows = this.windows.toSorted((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
    const resetting = windows.filter(t => !Object.isNull(t.resetsAt) && Math.abs(Date.parse(t.resetsAt) - until) < Resources.stopResetTolerance);
    return resetting.toSorted((a, b) => b.percent - a.percent).at(0) ?? windows.find(t => t.isUsedUp) ?? null;
  }

  public hasPassedReset(now: number): boolean {
    return this.resetTimes().some(t => t <= now);
  }

  public soonestResetAfter(now: number): number {
    return Math.min(...this.resetTimes().filter(t => t > now));
  }

  private resetTimes(): readonly number[] {
    return this.windows.flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
  }

  public static fromJson(value: unknown, path?: string): PlanUsage {
    const reader = JsonReader.fromValue(value, path);
    return new PlanUsage(reader.readNonBlankString(Resources.kindField), reader.readNullableString(Resources.providerIdField),
      reader.readObjectArray(Resources.windowsField).map(t => PlanWindow.fromReader(t)), reader.readNonBlankString(Resources.readAtField),
      reader.hasField(Resources.planField) ? reader.readNullableString(Resources.planField) : null,
      reader.hasField(Resources.usedUpField) && reader.readBoolean(Resources.usedUpField),
      reader.hasField(Resources.usedUpUntilField) ? reader.readNullableString(Resources.usedUpUntilField) : null,
      reader.hasField(Resources.poolField) ? reader.readNullableString(Resources.poolField) : undefined,
      !reader.hasField(Resources.resetsField) || Object.isNull(reader.readValue(Resources.resetsField)) ? null
        : UsageResets.fromJson(reader.readValue(Resources.resetsField), Resources.resetsField),
      !reader.hasField(Resources.refusedWindowField) || Object.isNull(reader.readValue(Resources.refusedWindowField)) ? null
        : PlanWindow.fromJson(reader.readValue(Resources.refusedWindowField), Resources.refusedWindowField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.providerIdField]: this.providerId,
      [Resources.windowsField]: this.windows.map(t => t.toJson()),
      [Resources.readAtField]: this.readAt,
      [Resources.planField]: this.plan,
      [Resources.usedUpField]: this.usedUp,
      [Resources.usedUpUntilField]: this.usedUpUntil,
      [Resources.poolField]: this.pool,
      [Resources.resetsField]: this.resets?.toJson() ?? null,
      [Resources.refusedWindowField]: this.refusedWindow?.toJson() ?? null
    };
  }
}
