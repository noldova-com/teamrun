/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ProviderContextWindows {
  public readonly presets: readonly number[];
  public readonly minimum: number | null;
  public readonly maximum: number | null;
  public readonly reported: boolean;

  public constructor(presets: readonly number[], minimum: number | null, maximum: number | null, reported: boolean) {
    const bounds = [minimum, maximum].filter((t): t is number => !Object.isNull(t));
    const isOrdered = Object.isNull(minimum) || ProviderContextWindows.within(minimum, null, maximum);
    if (![...bounds, ...presets].every(t => ProviderContextWindows.isSize(t)) || !isOrdered || new Set(presets).size !== presets.length
      || presets.some(t => !ProviderContextWindows.within(t, minimum, maximum)))
      throw new ArgumentException(Resources.contextWindowsInvalid, Resources.contextWindowsField);

    this.presets = [...presets];
    this.minimum = minimum;
    this.maximum = maximum;
    this.reported = reported;
  }

  public static fromJson(value: unknown, path?: string): ProviderContextWindows {
    return ProviderContextWindows.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ProviderContextWindows {
    const presets = reader.readValue(Resources.presetsField);
    if (!Array.isArray(presets) || !presets.every(t => typeof t === "number"))
      throw new JsonException(Resources.contextWindowsInvalid, `${reader.path}.${Resources.presetsField}`);
    return new ProviderContextWindows(presets as number[], reader.readNullableInteger(Resources.minimumField),
      reader.readNullableInteger(Resources.maximumField), reader.readBoolean(Resources.reportedField));
  }

  public static isSize(tokens: number): boolean {
    return Number.isSafeInteger(tokens) && tokens > 0;
  }

  public static nameOf(tokens: number): string {
    return tokens % Resources.millionTokens === 0 ? Resources.formatMillionTokens(tokens / Resources.millionTokens)
      : Resources.formatThousandTokens(tokens / Resources.thousandTokens);
  }

  public static parse(text: string): number | null {
    const match = Resources.contextWindowSizePattern.exec(text.trim());
    if (Object.isNull(match))
      return null;
    const unit = match[2]!.toUpperCase();
    const scale = unit === Resources.millionUnit ? Resources.millionTokens : unit === Resources.thousandUnit ? Resources.thousandTokens : 1;
    const tokens = Math.round(Number(match[1]) * scale);
    return ProviderContextWindows.isSize(tokens) ? tokens : null;
  }

  public allows(tokens: number): boolean {
    return ProviderContextWindows.isSize(tokens) && ProviderContextWindows.within(tokens, this.minimum, this.maximum);
  }

  public largestUpTo(tokens: number): number | null {
    const size = Object.isNull(this.maximum) ? tokens : Math.min(tokens, this.maximum);
    return this.allows(size) ? size : null;
  }

  private static within(tokens: number, minimum: number | null, maximum: number | null): boolean {
    return (Object.isNull(minimum) || tokens >= minimum) && (Object.isNull(maximum) || tokens <= maximum);
  }

  public toJson(): JsonObject {
    return {
      [Resources.presetsField]: [...this.presets],
      [Resources.minimumField]: this.minimum,
      [Resources.maximumField]: this.maximum,
      [Resources.reportedField]: this.reported
    };
  }
}
