/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import type { ITypedTool } from "../interfaces/i-typed-tool.js";
import { TypedCall } from "../models/typed-call.js";
import type { TypedDispatcher } from "../models/typed-dispatcher.js";
import { Resources } from "../resources.js";

export class TypedCallReader {
  public static read(input: JsonValue, tool: string | null = null, via: string | null = tool): TypedCall {
    const value = Object.isString(input) ? TypedCallReader.parse(input) : input;
    const name = Object.isNull(tool) ? null : TypedCallReader.nameIn(tool);
    if (Object.isString(input) && Object.isString(value)) {
      const call = TypedCallReader.read(value, tool, via);
      return call.isTyped ? TypedCallReader.written(call) : new TypedCall(null, input, null);
    }
    const dispatcher = Resources.typedDispatchers.find(t => t.tool === via);
    const call = !Object.isUndefined(value) && TypedCallReader.isJsonObject(value) ? TypedCallReader.readObject(value, name, dispatcher)
      : new TypedCall(name, null, null);
    if (!call.isTyped)
      return new TypedCall(null, input, null);
    return Object.isString(input) ? TypedCallReader.written(call) : call;
  }

  public static nameIn(text: string): string | null {
    return Resources.typedToolNamePattern.exec(text)?.[0] ?? null;
  }

  public static nameFitting(input: JsonValue): string | null {
    const value = TypedCallReader.parsed(input);
    if (!TypedCallReader.isJsonObject(value))
      return null;
    return [...Resources.typedWordedTools, Resources.typedPageTool].find(t => t.isFitting(value))?.name ?? null;
  }

  public static isWhole(name: string, input: JsonObject): boolean {
    return TypedCallReader.toolOf(name).isWhole(input);
  }

  public static mayCarry(name: string, input: JsonObject): boolean {
    return TypedCallReader.toolOf(name).mayCarry(input);
  }

  public static parsed(input: JsonValue): JsonValue {
    return Object.isString(input) ? TypedCallReader.parse(input) ?? input : input;
  }

  public static outputOf(call: TypedCall, text: string, isError: boolean, isDenied: boolean): string {
    if (Object.isNull(call.name))
      return text;
    const words = TypedCallReader.toolOf(call.name).words;
    if (!Object.isNull(words))
      return isError ? words.failureOf(text, isDenied) : String.isNullOrWhitespace(text) ? text : words.done;
    if (isError)
      return Resources.typedCallFailed;
    if (Object.isNull(call.text))
      return String.isNullOrWhitespace(text) ? text : Resources.typedCallDone;
    return text;
  }

  public static keepsOutput(call: TypedCall): boolean {
    return Object.isNull(call.name) || !Object.isNull(call.text);
  }

  public static isUnreadPage(call: TypedCall): boolean {
    return !Object.isNull(call.name) && Object.isNull(call.text) && Object.isNull(TypedCallReader.toolOf(call.name).words);
  }

  public static withoutCopies(value: JsonValue, name: string): JsonValue {
    if (Array.isArray(value))
      return value.map(t => TypedCallReader.withoutCopies(t, name));
    if (!TypedCallReader.isJsonObject(value))
      return value;
    const copies = TypedCallReader.toolOf(name).copies;
    return Object.fromEntries(Object.entries(value).filter(([field]) => !copies.includes(field) && !Resources.typedInputFields.includes(field))
      .map(([field, entry]) => [field, TypedCallReader.withoutCopies(entry, name)]));
  }

  public static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static written(call: TypedCall): TypedCall {
    return Object.isNull(call.input) ? call : new TypedCall(call.name, JSON.stringify(call.input), call.text, JSON.stringify(call.endedInput));
  }

  private static readObject(value: JsonObject, name: string | null, dispatcher: TypedDispatcher | undefined): TypedCall {
    const routed = Object.isUndefined(dispatcher) ? null : TypedCallReader.routedNameOf(value, dispatcher);
    if (!Object.isUndefined(dispatcher) && !Object.isNull(routed))
      return TypedCallReader.readRouted(value, routed, dispatcher);
    if (Object.isNull(name))
      return new TypedCall(null, value, null);
    const tool = TypedCallReader.toolOf(name);
    if (!tool.isWhole(value))
      return new TypedCall(name, null, null);
    return tool.isTyping(value) ? new TypedCall(name, tool.hide(value), tool.textOf(value)) : new TypedCall(null, value, null);
  }

  private static readRouted(value: JsonObject, name: string, dispatcher: TypedDispatcher): TypedCall {
    const call = TypedCallReader.read(value[dispatcher.input] ?? null, name);
    if (!call.isTyped)
      return new TypedCall(null, value, null);
    const kept = Object.fromEntries(Object.entries(value).filter(([field]) => field === dispatcher.server || field === dispatcher.name));
    return new TypedCall(name, { ...kept, ...Object.isNull(call.input) ? {} : { [dispatcher.input]: call.input } }, call.text,
      { ...kept, [dispatcher.input]: call.endedInput });
  }

  private static routedNameOf(value: JsonObject, dispatcher: TypedDispatcher): string | null {
    const name = value[dispatcher.name];
    const server = Object.isNull(dispatcher.server) ? undefined : value[dispatcher.server];
    if (!Object.isString(name) || TypedCallReader.nameIn(name) !== name)
      return null;
    const isServed = Object.isUndefined(server) ? name.includes(Resources.typedServer) : server === Resources.typedServer;
    return isServed ? name : null;
  }

  private static toolOf(name: string): ITypedTool {
    return Resources.typedWordedTools.find(t => name.endsWith(t.name)) ?? Resources.typedPageTool;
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
