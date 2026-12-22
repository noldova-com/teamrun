/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalResources } from "./local-resources.js";

export class LocalSavedValues {
  public static readonly none: LocalSavedValues = new LocalSavedValues(new Map());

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

  public isInBytes(encoded: string): boolean {
    const bytes = Buffer.from(encoded, LocalResources.base64Encoding);
    return [...this.names.keys()].some(t => t.length < LocalResources.searchedValueLength ? encoded === t || bytes.equals(Buffer.from(t))
      : encoded.includes(t) || bytes.includes(t));
  }

  private static formsOf(value: string): readonly string[] {
    const bytes = Buffer.from(value.trim());
    const plain = bytes.toString();
    return [value, plain, JSON.stringify(plain).slice(1, -1), encodeURIComponent(plain), bytes.toString(LocalResources.base64Encoding)]
      .filter(t => t.trim().length > 0);
  }
}
