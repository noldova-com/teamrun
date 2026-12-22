/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ScratchRules {
  public static readonly usual: ScratchRules = new ScratchRules(false, Resources.scratchRuleDays, false, Resources.scratchRuleGigabytes, false);

  public readonly cleansUnused: boolean;
  public readonly unusedDays: number;
  public readonly limitsTotal: boolean;
  public readonly totalGigabytes: number;
  public readonly isAutomatic: boolean;

  public constructor(cleansUnused: boolean, unusedDays: number, limitsTotal: boolean, totalGigabytes: number, isAutomatic: boolean) {
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(unusedDays, Resources.unusedDaysField);
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(totalGigabytes, Resources.totalGigabytesField);

    this.cleansUnused = cleansUnused;
    this.unusedDays = unusedDays;
    this.limitsTotal = limitsTotal;
    this.totalGigabytes = totalGigabytes;
    this.isAutomatic = isAutomatic;
  }

  public static fromJson(value: unknown, path?: string): ScratchRules {
    const reader = JsonReader.fromValue(value, path);
    return new ScratchRules(reader.readBoolean(Resources.cleansUnusedField), reader.readInteger(Resources.unusedDaysField),
      reader.readBoolean(Resources.limitsTotalField), reader.readInteger(Resources.totalGigabytesField), reader.readBoolean(Resources.isAutomaticField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.cleansUnusedField]: this.cleansUnused,
      [Resources.unusedDaysField]: this.unusedDays,
      [Resources.limitsTotalField]: this.limitsTotal,
      [Resources.totalGigabytesField]: this.totalGigabytes,
      [Resources.isAutomaticField]: this.isAutomatic
    };
  }
}
