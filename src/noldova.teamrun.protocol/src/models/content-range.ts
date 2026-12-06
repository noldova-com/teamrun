/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ContentRange {
  public readonly text: string;
  public readonly next: number;
  public readonly isEnd: boolean;

  public constructor(text: string, next: number, isEnd: boolean) {
    if (!Number.isInteger(next) || next < 0)
      throw new ArgumentOutOfRangeException(Resources.nextField, next);

    this.text = text;
    this.next = next;
    this.isEnd = isEnd;
  }

  public static fromJson(value: unknown, path?: string): ContentRange {
    const reader = JsonReader.fromValue(value, path);
    return new ContentRange(reader.readString(Resources.textField), reader.readInteger(Resources.nextField), reader.readBoolean(Resources.isEndField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.textField]: this.text,
      [Resources.nextField]: this.next,
      [Resources.isEndField]: this.isEnd
    };
  }
}
