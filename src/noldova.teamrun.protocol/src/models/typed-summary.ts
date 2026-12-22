/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class TypedSummary {
  public static hideIn(tool: string, input: JsonObject): JsonObject {
    const field = Resources.typedSummaryFields.get(tool);
    const typed = Resources.hiddenInputFields.get(tool);
    const summary = Object.isUndefined(field) ? undefined : input[field];
    if (Object.isUndefined(field) || Object.isUndefined(typed) || !Object.isString(summary))
      return input;
    return TypedSummary.textsIn(input, typed).some(t => summary.includes(t)) ? { ...input, [field]: Resources.hiddenSummary } : input;
  }

  private static textsIn(value: JsonValue, typed: string): readonly string[] {
    if (Array.isArray(value))
      return value.flatMap(t => TypedSummary.textsIn(t, typed));
    if (!TypedSummary.isJsonObject(value))
      return [];
    return Object.entries(value).flatMap(([field, entry]) => field === typed && Object.isString(entry)
      ? [entry.replace(Resources.typedTextEnds, String.empty)].filter(t => t.length > 0) : TypedSummary.textsIn(entry, typed));
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
