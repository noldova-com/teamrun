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

export class LocalSavedValues {
  private readonly names: ReadonlyMap<string, string>;
  private readonly pattern: RegExp | null;

  public constructor(values: ReadonlyMap<string, string>) {
    this.names = new Map([...values].flatMap(([name, value]) => LocalSavedValues.formsOf(value).map(form => [form, name] as const)));
    const forms = [...this.names.keys()].sort((one, other) => other.length - one.length);
    this.pattern = forms.length === 0 ? null : new RegExp(forms.map(t => t.replace(LocalResources.patternCharacters, "\\$&")).join("|"), "gu");
  }

  public hide(text: string): string {
    return Object.isNull(this.pattern) ? text : text.replace(this.pattern, form => LocalResources.formatHiddenValue(String(this.names.get(form))));
  }

  public hideIn(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.hide(value);
    if (Array.isArray(value))
      return value.map(t => this.hideIn(t));
    return LocalSavedValues.isObject(value) ? Object.fromEntries(Object.entries(value).map(([name, held]) => [this.hide(name), this.hideIn(held)])) : value;
  }

  private static formsOf(value: string): readonly string[] {
    const bytes = Buffer.from(value.trim());
    const plain = bytes.toString();
    return [value, plain, JSON.stringify(plain).slice(1, -1), encodeURIComponent(plain), bytes.toString(LocalResources.base64Encoding)]
      .filter(t => t.trim().length > 0);
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
