/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class TypedInput {
  private static readonly KEPT_FIELDS: readonly string[] = [ProtocolResources.toolField, ProtocolResources.servedToolField, ProtocolResources.statusField,
    ...Resources.typedInputKeptFields];

  public readonly secrets: readonly string[];

  public constructor(typed: readonly string[]) {
    const parts = typed.flatMap(t => t.split(Resources.typedControlCharacters)).map(t => t.trim()).filter(t => t.length > 0);
    this.secrets = [...new Set(parts.flatMap(t => [t, JSON.stringify(t).slice(1, -1)]))].toSorted((a, b) => b.length - a.length);
  }

  public static of(payload: JsonObject): TypedInput | null {
    const served = payload[ProtocolResources.servedInputField];
    const text = TypedInput.isJsonObject(served) ? served[Resources.browserTextField] : undefined;
    const typed = [
      ...payload[ProtocolResources.servedToolField] === Resources.browserTypeTool && Object.isString(text) ? [text] : [],
      ...TypedInput.typedIn(payload)
    ];
    return typed.length === 0 ? null : new TypedInput(typed);
  }

  public text(value: string): string {
    const masked = this.secrets.reduce((text, secret) => secret.length < Resources.typedWordLength
      ? text.replace(new RegExp(Resources.formatWholeWordPattern(RegExp.escape(secret)), "gu"), Resources.maskedSecret)
      : text.replaceAll(secret, Resources.maskedSecret), value);
    return this.withoutCutSecret(masked);
  }

  public object(value: JsonObject): JsonObject {
    const field = TypedInput.typedFieldOf(value);
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, key === field ? Resources.maskedSecret
      : TypedInput.KEPT_FIELDS.includes(key) && Object.isString(entry) ? entry : this.value(entry)]));
  }

  public value(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.text(value);
    if (TypedInput.isJsonObject(value))
      return this.object(value);
    return Array.isArray(value) ? value.map(t => this.value(t)) : value;
  }

  private withoutCutSecret(value: string): string {
    const end = value.replace(Resources.typedCutMark, String.empty);
    for (const secret of this.secrets)
      for (let length = Math.min(secret.length - 1, end.length); length >= Resources.typedWordLength; length--)
        if (end.endsWith(secret.slice(0, length)))
          return `${end.slice(0, -length)}${Resources.maskedSecret}${value.slice(end.length)}`;
    return value;
  }

  private static typedIn(value: JsonValue): readonly string[] {
    if (Object.isString(value))
      return TypedInput.typedInJson(value);
    if (Array.isArray(value))
      return value.flatMap(t => TypedInput.typedIn(t));
    if (!TypedInput.isJsonObject(value))
      return [];
    const typed = value[TypedInput.typedFieldOf(value) ?? String.empty];
    return [...Object.isString(typed) ? [typed] : [], ...Object.values(value).flatMap(t => TypedInput.typedIn(t))];
  }

  private static typedInJson(text: string): readonly string[] {
    if (!text.trimStart().startsWith(Resources.jsonObjectStart) || !Resources.typedInputFields.some(t => text.includes(t.typed) && text.includes(t.target)))
      return [];
    try {
      const value: JsonValue = JSON.parse(text);
      return TypedInput.typedIn(value);
    }
    catch {
      return [];
    }
  }

  private static typedFieldOf(value: JsonObject): string | null {
    return Resources.typedInputFields.find(t => Object.isString(value[t.target]) && Object.isString(value[t.typed]))?.typed ?? null;
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && !Object.isNull(value) && !Array.isArray(value);
  }
}
