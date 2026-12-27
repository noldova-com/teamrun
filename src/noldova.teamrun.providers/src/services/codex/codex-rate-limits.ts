/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { PlanWindow, PlanWindowName, UsageReset, UsageResets } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { UsageValues } from "../usage-values.js";

export class CodexRateLimits {
  private readonly windows: Map<PlanWindowName, PlanWindow> = new Map();

  public read(snapshot: JsonValue | undefined): readonly PlanWindow[] | null {
    const before = [...this.windows];
    this.windows.clear();
    const windows = this.merge(snapshot);
    if (Object.isNull(windows))
      before.forEach(([name, window]) => this.windows.set(name, window));
    return windows;
  }

  public merge(snapshot: JsonValue | undefined): readonly PlanWindow[] | null {
    const limits = UsageValues.objectOf(snapshot);
    const limitId = limits?.[Resources.limitIdField];
    if (Object.isNull(limits) || !Object.isNullOrUndefined(limitId) && limitId !== Resources.codexLimitId)
      return null;
    for (const field of [Resources.primaryField, Resources.secondaryField]) {
      const window = CodexRateLimits.windowOf(limits[field]);
      if (!Object.isNull(window))
        this.windows.set(window.name, window);
    }
    const credits = UsageValues.objectOf(limits[Resources.creditsField]);
    if (!Object.isNull(credits)) {
      const window = CodexRateLimits.creditsOf(credits);
      if (Object.isNull(window))
        this.windows.delete(PlanWindowName.Credits);
      else
        this.windows.set(window.name, window);
    }

    return [...this.windows.values()];
  }

  public static resetsOf(value: JsonValue | undefined): UsageResets | null {
    const summary = UsageValues.objectOf(value);
    const available = UsageValues.count(summary?.[Resources.availableCountField]) ?? 0;
    const credits = summary?.[Resources.creditsField];
    const known = (Array.isArray(credits) ? credits : []).flatMap(t => CodexRateLimits.resetOf(t))
      .toSorted((a, b) => a.expiry === b.expiry ? 0 : a.expiry - b.expiry).slice(0, available);
    return available === 0 ? null : new UsageResets(available, known);
  }

  private static resetOf(value: JsonValue): readonly UsageReset[] {
    const credit = UsageValues.objectOf(value);
    const id = credit?.[Resources.idField];
    if (credit?.[Resources.statusField] !== Resources.availableCreditStatus || !Object.isString(id) || String.isNullOrWhitespace(id))
      return [];
    const expiresAt = UsageValues.count(credit[Resources.expiresAtField]);
    return [new UsageReset(id, Object.isNull(expiresAt) ? null : new Date(expiresAt * Resources.millisecondsPerSecond).toISOString(),
      UsageValues.text(credit[Resources.titleField]), UsageValues.text(credit[Resources.descriptionField]))];
  }

  private static creditsOf(credits: JsonObject): PlanWindow | null {
    if (credits[Resources.unlimitedField] === true)
      return new PlanWindow(PlanWindowName.Credits, null, null, null, null, true);
    const balance = credits[Resources.balanceField];
    const amount = typeof balance === "string" && balance.trim().length > 0 ? UsageValues.amount(Number(balance)) : null;
    return credits[Resources.hasCreditsField] !== true || Object.isNull(amount) ? null
      : new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, amount);
  }

  private static nameOf(minutes: number): PlanWindowName | null {
    const named = [...Resources.codexWindowMinutes].find(([, length]) => Math.abs(minutes - length) <= length * Resources.codexWindowTolerance);
    return Object.isUndefined(named) ? null : named[0];
  }

  private static windowOf(value: JsonValue | undefined): PlanWindow | null {
    const window = UsageValues.objectOf(value);
    const minutes = UsageValues.count(window?.[Resources.windowDurationMinsField]);
    const name = Object.isNull(minutes) ? null : CodexRateLimits.nameOf(minutes);
    const resetsAt = UsageValues.count(window?.[Resources.resetsAtField]);

    return UsageValues.window(name, window?.[Resources.usedPercentField], Object.isNull(resetsAt) ? null : new Date(resetsAt * Resources.millisecondsPerSecond).toISOString());
  }
}
