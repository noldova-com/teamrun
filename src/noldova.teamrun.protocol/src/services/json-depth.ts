/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class JsonDepth {
  public static limit(value: JsonValue, levels: number): JsonValue {
    return JsonDepth.limitAt(value, levels, levels);
  }

  public static isCut(payload: JsonValue): boolean {
    return Object.isObject(payload) ? Object.values(payload).some(t => JsonDepth.isCut(t as JsonValue))
      : payload === Resources.formatNestedTooDeep(Resources.payloadMaximumDepth) || payload === Resources.formatNestedTooDeep(JsonReader.maximumDepth);
  }

  public static read(value: unknown, path?: string): JsonValue {
    return JsonReader.toJsonValue(JsonDepth.limit(value as JsonValue, JsonReader.maximumDepth), path);
  }

  public static parse(text: string, path?: string): JsonReader {
    return JsonReader.fromValue(JsonDepth.limit(JsonDepth.parseText(text, path), JsonReader.maximumDepth), path);
  }

  public static parseValue(text: string, path?: string): JsonValue {
    return JsonDepth.read(JsonDepth.parseText(text, path), path);
  }

  private static parseText(text: string, path?: string): JsonValue {
    try {
      return JSON.parse(text) as JsonValue;
    }
    catch {
      return JsonReader.parseValue(text, path);
    }
  }

  private static limitAt(value: JsonValue, left: number, levels: number): JsonValue {
    if (!Object.isObject(value))
      return value;
    if (left === 0)
      return Resources.formatNestedTooDeep(levels);
    if (Array.isArray(value)) {
      const items = value.map(t => JsonDepth.limitAt(t, left - 1, levels));
      return items.some((t, index) => t !== value[index]) ? items : value;
    }
    const members: JsonObject = value as JsonObject;
    const changed = new Map<string, JsonValue>();
    for (const key of Object.keys(members)) {
      const member = members[key] as JsonValue;
      const limited = JsonDepth.limitAt(member, left - 1, levels);
      if (limited !== member)
        changed.set(key, limited);
    }
    return changed.size === 0 ? value : Object.fromEntries(Object.entries(members).map(([key, member]) => [key, changed.get(key) ?? member]));
  }
}
