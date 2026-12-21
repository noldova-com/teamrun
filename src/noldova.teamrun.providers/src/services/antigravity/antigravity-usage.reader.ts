/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { PlanWindow, type PlanWindowName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class AntigravityUsageReader {
  public static read(output: string): readonly PlanWindow[] | null {
    try {
      const windows = JsonReader.parse(output).readObject(Resources.commandField).readObject(Resources.dataField).readObjectArray(Resources.antigravityGroupsField)
        .flatMap(t => t.readObjectArray(Resources.antigravityBucketsField)).flatMap(t => AntigravityUsageReader.windowOf(t));
      return windows.length === 0 ? null : Resources.antigravityLimitPools.flatMap(t => [...Resources.antigravityWindowNames.values()]
        .flatMap(u => windows.filter(v => v.pool === t.id && v.name === u)));
    }
    catch {
      return null;
    }
  }

  private static windowOf(bucket: JsonReader): readonly PlanWindow[] {
    const id = bucket.readNonBlankString(Resources.idField);
    const pool = Resources.antigravityLimitPools.find(t => id.startsWith(`${t.id}${Resources.antigravityBucketSeparator}`));
    const name: PlanWindowName | undefined = Resources.antigravityWindowNames.get(bucket.readNonBlankString(Resources.antigravityWindowField));
    if (Object.isUndefined(pool) || Object.isUndefined(name))
      return [];
    const used = Math.round(Math.min(Math.max(1 - bucket.readNumber(Resources.antigravityRemainingField), 0), 1) * Resources.percentScale);
    const reset = bucket.hasField(Resources.antigravityResetField) ? bucket.readNullableString(Resources.antigravityResetField) : null;
    return [new PlanWindow(name, used, reset, null, null, false, null, pool.id)];
  }
}
