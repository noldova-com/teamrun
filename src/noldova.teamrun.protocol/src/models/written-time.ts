/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class WrittenTime {
  public readonly start: number;
  public readonly text: string;
  public readonly at: string;

  public constructor(start: number, text: string, at: string) {
    if (!Number.isInteger(start) || start < 0)
      throw new ArgumentOutOfRangeException(Resources.startField, start);
    ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);
    if (Number.isNaN(Date.parse(at)))
      throw new ArgumentException(Resources.invalidWrittenTime, Resources.atField);

    this.start = start;
    this.text = text;
    this.at = at;
  }

  public static ofPayload(payload: JsonValue): readonly WrittenTime[] {
    const times = WrittenTime.isJsonObject(payload) ? payload[Resources.timesField] : null;
    return Array.isArray(times) ? times.flatMap(t => WrittenTime.read(t)) : [];
  }

  public static rewrite(text: string, times: readonly WrittenTime[], write: (time: WrittenTime) => string): string {
    return times.toSorted((a, b) => b.start - a.start)
      .reduce((written, t) => t.isIn(written) ? `${written.slice(0, t.start)}${write(t)}${written.slice(t.start + t.text.length)}` : written, text);
  }

  public isIn(text: string): boolean {
    return text.startsWith(this.text, this.start);
  }

  public isOn(day: string): boolean {
    return new Date(this.at).toDateString() === new Date(day).toDateString();
  }

  public movedBy(characters: number): WrittenTime {
    return new WrittenTime(this.start + characters, this.text, this.at);
  }

  public toJson(): JsonObject {
    return { [Resources.startField]: this.start, [Resources.textField]: this.text, [Resources.atField]: this.at };
  }

  private static read(value: JsonValue): WrittenTime[] {
    if (!WrittenTime.isJsonObject(value))
      return [];
    const start = value[Resources.startField];
    const text = value[Resources.textField];
    const at = value[Resources.atField];
    return Object.isNumber(start) && Number.isInteger(start) && start >= 0 && Object.isString(text) && !String.isNullOrWhitespace(text)
      && Object.isString(at) && !Number.isNaN(Date.parse(at)) ? [new WrittenTime(start, text, at)] : [];
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
