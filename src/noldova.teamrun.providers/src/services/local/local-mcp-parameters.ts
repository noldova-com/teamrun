/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { LocalResources } from "./local-resources.js";
import type { LocalSavedValues } from "./local-saved-values.js";

export class LocalMcpParameters {
  public readonly schema: JsonValue;
  private readonly saved: LocalSavedValues;

  public constructor(listed: JsonValue, saved: LocalSavedValues) {
    this.saved = saved;
    this.schema = this.schemaOf(listed);
  }

  private schemaOf(value: JsonValue): JsonValue {
    if (Array.isArray(value))
      return value.map(t => this.schemaOf(t));
    if (!LocalMcpParameters.isObject(value))
      return value;
    return Object.fromEntries(Object.entries(value).filter(([word, held]) => !this.isDropped(word, held))
      .map(([word, held]) => [word, this.heldBy(word, held)]));
  }

  private heldBy(word: string, held: JsonValue): JsonValue {
    if (LocalResources.schemaDataWords.has(word))
      return held;
    if (word === LocalResources.examplesField)
      return Array.isArray(held) ? held.filter(t => !this.isIn(t)) : held;
    if (LocalResources.schemaTextWords.has(word) && Object.isString(held))
      return this.saved.hide(held);
    return LocalResources.schemaNamedWords.has(word) && LocalMcpParameters.isObject(held)
      ? Object.fromEntries(Object.entries(held).map(([name, schema]) => [name, this.schemaOf(schema)]))
      : this.schemaOf(held);
  }

  private isDropped(word: string, held: JsonValue): boolean {
    return (word === LocalResources.defaultField || word === LocalResources.examplesField && !Array.isArray(held)) && this.isIn(held);
  }

  private isIn(value: JsonValue): boolean {
    const text = JSON.stringify(value);
    return this.saved.hide(text) !== text;
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
