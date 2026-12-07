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
import { ContentClip } from "./content-clip.js";

export class CutRange {
  public readonly value: JsonObject | readonly JsonValue[];
  public readonly next: number;
  public readonly isEnd: boolean;
  public readonly clips: readonly ContentClip[];

  public constructor(value: JsonValue, next: number, isEnd: boolean, clips: readonly ContentClip[] = []) {
    if (!Object.isObject(value))
      throw new ArgumentException(Resources.invalidCutRangeValue, Resources.valueField);
    if (!Number.isInteger(next) || next < 0)
      throw new ArgumentOutOfRangeException(Resources.nextField, next);

    this.value = value;
    this.next = next;
    this.isEnd = isEnd;
    this.clips = [...clips];
  }

  public static fromJson(value: unknown, path?: string): CutRange {
    const reader = JsonReader.fromValue(value, path);
    return new CutRange(reader.readValue(Resources.valueField), reader.readInteger(Resources.nextField), reader.readBoolean(Resources.isEndField),
      reader.hasField(Resources.clipsField) ? reader.readObjectArray(Resources.clipsField).map(t => ContentClip.fromJson(t.toJson(), t.path)) : []);
  }

  public toJson(): JsonObject {
    return {
      [Resources.valueField]: this.value,
      [Resources.nextField]: this.next,
      [Resources.isEndField]: this.isEnd,
      ...(this.clips.length === 0 ? {} : { [Resources.clipsField]: this.clips.map(t => t.toJson()) })
    };
  }
}
