/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { LocalMcpNames } from "./local-mcp-names.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSavedValues } from "./local-saved-values.js";

export class LocalMcpParameters {
  public readonly schema: JsonValue;
  private readonly saved: LocalSavedValues;
  private readonly names: LocalMcpNames;
  private readonly aliases: Map<string, string> = new Map<string, string>();
  private readonly natives: Map<string, string> = new Map<string, string>();

  public constructor(listed: JsonValue, saved: LocalSavedValues) {
    this.saved = saved;
    this.names = new LocalMcpNames(LocalMcpParameters.fieldsOf(listed));
    this.schema = this.schemaOf(listed);
  }

  public nativeInputOf(input: JsonObject): JsonObject {
    return Object.fromEntries(Object.entries(input).map(([name, value]) => [this.natives.get(name) ?? name, this.nativeValueOf(value)]));
  }

  private nativeValueOf(value: JsonValue): JsonValue {
    if (Array.isArray(value))
      return value.map(t => this.nativeValueOf(t));
    return LocalMcpParameters.isObject(value) ? this.nativeInputOf(value) : value;
  }

  private schemaOf(value: JsonValue): JsonValue {
    if (Array.isArray(value))
      return value.map(t => this.schemaOf(t));
    if (!LocalMcpParameters.isObject(value))
      return this.dataOf(value);
    return Object.fromEntries(Object.entries(value).filter(([word, held]) => !this.isBrokenRule(word, held))
      .map(([word, held]) => LocalResources.schemaWords.has(word) ? [word, this.heldBy(word, held)] : [this.aliasOf(word), this.dataOf(held)]));
  }

  private heldBy(word: string, held: JsonValue): JsonValue {
    if (LocalResources.schemaNamedWords.has(word))
      return this.namedOf(held);
    if (LocalResources.schemaNestedWords.has(word))
      return this.schemaOf(held);
    switch (word) {
      case LocalResources.requiredField:
        return this.namesOf(held);
      case LocalResources.typeField:
        return this.typesOf(held);
      case LocalResources.referenceField:
        return this.referenceOf(held);
      default:
        return LocalResources.schemaLimitWords.has(word) && Object.isNumber(held) ? held : this.dataOf(held);
    }
  }

  private isBrokenRule(word: string, held: JsonValue): boolean {
    return LocalResources.schemaRuleWords.has(word) && Object.isString(held) && this.saved.hide(held) !== held;
  }

  private namedOf(held: JsonValue): JsonValue {
    return LocalMcpParameters.isObject(held)
      ? Object.fromEntries(Object.entries(held).map(([name, value]) => [this.aliasOf(name), Array.isArray(value) ? this.namesOf(value) : this.schemaOf(value)]))
      : this.dataOf(held);
  }

  private namesOf(held: JsonValue): JsonValue {
    return Array.isArray(held) ? held.map(t => Object.isString(t) ? this.aliasOf(t) : this.dataOf(t)) : this.dataOf(held);
  }

  private typesOf(held: JsonValue): JsonValue {
    if (Array.isArray(held))
      return held.map(t => this.typesOf(t));
    return Object.isString(held) && LocalResources.schemaTypes.has(held) ? held : this.dataOf(held);
  }

  private referenceOf(held: JsonValue): JsonValue {
    if (!Object.isString(held) || !held.startsWith(LocalResources.referenceStart))
      return this.dataOf(held);
    return held.split("/").map(t => t === LocalResources.referenceStart || LocalResources.schemaWords.has(t) ? t : this.referencePartOf(t)).join("/");
  }

  private referencePartOf(part: string): string {
    const name = part.replaceAll("~1", "/").replaceAll("~0", "~");
    const alias = this.aliasOf(name);
    return alias === name ? part : alias;
  }

  private dataOf(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.saved.hide(value);
    if (Object.isNumber(value)) {
      const text = String(value);
      const hidden = this.saved.hide(text);
      return hidden === text ? value : hidden;
    }
    if (Array.isArray(value))
      return value.map(t => this.dataOf(t));
    return LocalMcpParameters.isObject(value) ? Object.fromEntries(Object.entries(value).map(([name, held]) => [this.aliasOf(name), this.dataOf(held)])) : value;
  }

  private aliasOf(name: string): string {
    const hidden = this.saved.hide(name);
    if (hidden === name)
      return name;
    const alias = this.aliases.get(name) ?? this.names.take(hidden);
    this.aliases.set(name, alias);
    this.natives.set(alias, name);
    return alias;
  }

  private static fieldsOf(value: JsonValue): readonly string[] {
    if (Array.isArray(value))
      return value.flatMap(t => LocalMcpParameters.fieldsOf(t));
    return LocalMcpParameters.isObject(value) ? Object.entries(value).flatMap(([name, held]) => [name, ...LocalMcpParameters.fieldsOf(held)]) : [];
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
