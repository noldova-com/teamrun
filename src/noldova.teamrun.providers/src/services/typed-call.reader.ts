/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { TypedCall } from "../models/typed-call.js";
import { Resources } from "../resources.js";

export class TypedCallReader {
  public static read(input: JsonValue, tool: string | null = null): TypedCall {
    const name = Object.isNull(tool) ? null : TypedCallReader.nameIn(tool);
    return Object.isString(input) ? TypedCallReader.readText(input, name) : TypedCallReader.readValue(input, name);
  }

  public static nameIn(text: string): string | null {
    return Resources.typedToolNamePattern.exec(text)?.[0] ?? null;
  }

  public static failureOf(text: string): string {
    return Resources.typedToolRefusalPattern.exec(text)?.[0] ?? Resources.typedCallFailed;
  }

  private static readText(text: string, name: string | null): TypedCall {
    const value = TypedCallReader.parse(text);
    if (Object.isUndefined(value)) {
      const tool = name ?? Resources.typedTools.find(t => t.isNamedIn(text))?.name ?? null;
      return new TypedCall(tool, Object.isNull(tool) ? text : null, null);
    }
    const call = Object.isString(value) ? TypedCallReader.readText(value, name) : TypedCallReader.readValue(value, name);
    return call.isTyped ? new TypedCall(call.name, Object.isNull(call.input) ? null : JSON.stringify(call.input), call.text) : new TypedCall(null, text, null);
  }

  private static readValue(value: JsonValue, name: string | null): TypedCall {
    if (Array.isArray(value) && Object.isNull(name)) {
      const items = value.map(t => TypedCallReader.readValue(t, null));
      return new TypedCall(items.find(t => t.isTyped)?.name ?? null, items.map(t => t.input), null);
    }
    if (!TypedCallReader.isJsonObject(value))
      return new TypedCall(name, Object.isNull(name) ? value : null, null);
    const own = TypedCallReader.ownNameOf(value);
    return Object.isNull(own) ? TypedCallReader.readInput(value, name) : TypedCallReader.readWrapper(value, own);
  }

  private static readWrapper(wrapper: JsonObject, name: string): TypedCall {
    const field = Object.keys(wrapper).find(t => Resources.typedInputFields.includes(t));
    const call = Object.isUndefined(field) ? new TypedCall(name, null, null) : TypedCallReader.read(wrapper[field] ?? null, name);
    const kept = Object.entries(wrapper).flatMap(([key, value]) => key === field ? Object.isNull(call.input) ? [] : [{ key, value: call.input }]
      : TypedCallReader.namesCall(key, value) ? [{ key, value }] : []);
    return new TypedCall(name, Object.fromEntries(kept.map(t => [t.key, t.value])), call.text);
  }

  private static readInput(input: JsonObject, name: string | null): TypedCall {
    const tool = Resources.typedTools.find(t => Object.isNull(name) ? t.isIn(input) : name.endsWith(t.name));
    if (Object.isUndefined(tool))
      return TypedCallReader.readFields(input);
    const isKept = Object.isNull(name) ? tool.isReadable(input) : tool.isWhole(input);
    return isKept ? new TypedCall(name ?? tool.name, tool.hide(input), tool.textOf(input)) : new TypedCall(name ?? tool.name, null, null);
  }

  private static readFields(input: JsonObject): TypedCall {
    const fields = Object.entries(input).map(([key, value]) => ({ key, call: Object.isString(value) && !Resources.typedInputFields.includes(key)
      ? new TypedCall(null, value, null) : Object.isString(value) ? TypedCallReader.readText(value, null) : TypedCallReader.readValue(value, null) }));
    const typed = fields.find(t => t.call.isTyped)?.call;
    return Object.isUndefined(typed) ? new TypedCall(null, input, null)
      : new TypedCall(typed.name, Object.fromEntries(fields.map(t => [t.key, t.call.input])), typed.text);
  }

  private static ownNameOf(wrapper: JsonObject): string | null {
    if (Resources.typedServerFields.some(t => Object.isString(wrapper[t]) && !TypedCallReader.namesCall(t, wrapper[t])))
      return null;
    for (const field of Resources.typedNameFields) {
      const value = wrapper[field];
      const name = Object.isString(value) ? TypedCallReader.nameIn(value) : null;
      if (!Object.isNull(name))
        return name;
    }
    return null;
  }

  private static namesCall(field: string, value: JsonValue | undefined): boolean {
    return Object.isString(value) && (Resources.typedServerFields.includes(field) ? value === Resources.typedServer
      : Resources.typedNameFields.includes(field) && TypedCallReader.nameIn(value) === value);
  }

  private static parse(text: string): JsonValue | undefined {
    try {
      const value: JsonValue = JSON.parse(text);
      return value;
    }
    catch {
      return undefined;
    }
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
