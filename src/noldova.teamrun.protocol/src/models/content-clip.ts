/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ContentPathReader } from "../services/content-path.reader.js";

export class ContentClip {
  private readonly keys: readonly (string | number)[];

  public readonly path: string;
  public readonly length: number;

  public constructor(path: string, length: number) {
    const keys = ContentPathReader.read(path);
    if (Object.isNull(keys))
      throw new ArgumentException(Resources.invalidContentPath, Resources.pathField);
    if (!Number.isInteger(length) || length < 0)
      throw new ArgumentOutOfRangeException(Resources.lengthField, length);

    this.keys = keys;
    this.path = path;
    this.length = length;
  }

  public static fromJson(value: unknown, path?: string): ContentClip {
    return ContentClip.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ContentClip {
    return new ContentClip(reader.readString(Resources.pathField), reader.readInteger(Resources.lengthField));
  }

  public static pathOf(segments: readonly (string | number)[]): string {
    return `${Resources.contentPathRoot}${segments.map(t => Object.isString(t) ? Resources.formatContentPathKey(t) : Resources.formatContentPathIndex(t)).join(String.empty)}`;
  }

  public static isPath(path: string): boolean {
    return !Object.isNull(ContentPathReader.read(path));
  }

  public segments(): readonly (string | number)[] {
    return this.keys;
  }

  public valueIn(item: JsonValue): JsonValue | undefined {
    let current: JsonValue | undefined = item;
    for (const segment of this.segments())
      current = Array.isArray(current) ? Object.isNumber(segment) ? current[segment] : undefined
        : Object.isObject(current) && Object.isString(segment) ? Object.entries(current).find(([key]) => key === segment)?.[1] : undefined;
    return current;
  }

  public filled(item: JsonValue, value: JsonValue): JsonValue {
    return ContentClip.replaced(item, this.segments(), value);
  }

  public filledIn(item: JsonObject, value: JsonValue): JsonObject {
    const [first, ...rest] = this.segments();
    const entry = Object.isString(first) ? item[first] : undefined;
    return !Object.isString(first) || Object.isUndefined(entry) ? item : { ...item, [first]: ContentClip.replaced(entry, rest, value) };
  }

  public toJson(): JsonObject {
    return {
      [Resources.pathField]: this.path,
      [Resources.lengthField]: this.length
    };
  }

  private static replaced(item: JsonValue, segments: readonly (string | number)[], value: JsonValue): JsonValue {
    const [first, ...rest] = segments;
    if (Object.isUndefined(first))
      return value;
    if (ContentClip.isArray(item))
      return item.map((t, index) => index === first ? ContentClip.replaced(t, rest, value) : t);
    if (!ContentClip.isObject(item) || !Object.isString(first))
      return item;
    const entry = item[first];
    return Object.isUndefined(entry) ? item : { ...item, [first]: ContentClip.replaced(entry, rest, value) };
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isArray(value: JsonValue): value is readonly JsonValue[] {
    return Array.isArray(value);
  }
}
