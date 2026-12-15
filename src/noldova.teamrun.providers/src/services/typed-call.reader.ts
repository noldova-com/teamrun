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
import type { TypedTool } from "../models/typed-tool.js";
import { Resources } from "../resources.js";
import { TerminalToolReader } from "./terminal-tool.reader.js";

export class TypedCallReader {
  public static read(input: JsonValue, tool: string | null = null): TypedCall {
    const name = Object.isNull(tool) ? null : TypedCallReader.nameIn(tool);
    return Object.isString(input) ? TypedCallReader.readText(input, name) : TypedCallReader.readValue(input, name);
  }

  public static nameIn(text: string): string | null {
    return Resources.typedToolNamePattern.exec(text)?.[0] ?? null;
  }

  public static outputOf(call: TypedCall, text: string, isError: boolean): string {
    if (Object.isNull(call.name))
      return text;
    if (TerminalToolReader.isWrite(call.name))
      return isError ? TerminalToolReader.writeFailureOf(text) : String.isNullOrWhitespace(text) ? text : Resources.terminalKeysSent;
    if (isError)
      return Resources.typedCallFailed;
    return Object.isNull(call.text) && !String.isNullOrWhitespace(text) ? Resources.typedCallDone : text;
  }

  public static withoutCopies(value: JsonValue, name: string): JsonValue {
    if (Array.isArray(value))
      return value.map(t => TypedCallReader.withoutCopies(t, name));
    if (!TypedCallReader.isJsonObject(value))
      return value;
    const typed = TypedCallReader.toolOf(name).typed;
    return Object.fromEntries(Object.entries(value).filter(([field]) => field !== typed && !Resources.typedInputFields.includes(field))
      .map(([field, entry]) => [field, TypedCallReader.withoutCopies(entry, name)]));
  }

  public static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static readText(text: string, name: string | null): TypedCall {
    const value = TypedCallReader.parse(text);
    if (Object.isUndefined(value))
      return new TypedCall(name, Object.isNull(name) ? text : null, null);
    const call = Object.isString(value) ? TypedCallReader.readText(value, name) : TypedCallReader.readValue(value, name);
    return call.isTyped ? new TypedCall(call.name, Object.isNull(call.input) ? null : JSON.stringify(call.input), call.text) : new TypedCall(null, text, null);
  }

  private static readValue(value: JsonValue, name: string | null): TypedCall {
    if (!TypedCallReader.isJsonObject(value))
      return new TypedCall(name, Object.isNull(name) ? value : null, null);
    const own = TypedCallReader.ownNameOf(value);
    if (!Object.isNull(own))
      return TypedCallReader.readWrapper(value, own);
    return Object.isNull(name) ? new TypedCall(null, value, null) : TypedCallReader.readInput(value, name);
  }

  private static readWrapper(wrapper: JsonObject, name: string): TypedCall {
    const entries = Object.entries(wrapper);
    const given = entries.find(([key]) => Resources.typedInputFields.includes(key));
    const call = Object.isUndefined(given) ? new TypedCall(name, null, null) : TypedCallReader.read(given[1], name);
    const kept = entries.flatMap(([key, value]) => key === given?.[0] ? Object.isNull(call.input) ? [] : [{ key, value: call.input }]
      : TypedCallReader.namesCall(key, value) ? [{ key, value }] : []);
    return new TypedCall(name, Object.fromEntries(kept.map(t => [t.key, t.value])), call.text);
  }

  private static readInput(input: JsonObject, name: string): TypedCall {
    const tool = TypedCallReader.toolOf(name);
    return new TypedCall(name, tool.isWhole(input) ? tool.hide(input) : null, tool.textOf(input));
  }

  private static toolOf(name: string): TypedTool {
    return TerminalToolReader.isWrite(name) ? Resources.typedTerminalTool : Resources.typedPageTool;
  }

  private static ownNameOf(wrapper: JsonObject): string | null {
    if (Resources.typedServerFields.some(t => Object.isString(wrapper[t]) && !TypedCallReader.namesCall(t, wrapper[t])))
      return null;
    const isServed = Resources.typedServerFields.some(t => Object.isString(wrapper[t]));
    for (const field of Resources.typedNameFields) {
      const value = wrapper[field];
      const name = Object.isString(value) ? TypedCallReader.nameIn(value) : null;
      if (!Object.isNull(name) && (isServed || name.includes(Resources.typedServer)))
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
}
