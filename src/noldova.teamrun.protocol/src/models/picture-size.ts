/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ShownSize } from "./shown-size.js";

export class PictureSize {
  public readonly path: string;
  public readonly size: ShownSize;

  public constructor(path: string, size: ShownSize) {
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.path = path;
    this.size = size;
  }

  public static readAll(value: JsonValue): readonly PictureSize[] {
    return Array.isArray(value) ? value.flatMap(t => PictureSize.read(t)) : [];
  }

  public toJson(): JsonObject {
    return { [Resources.pathField]: this.path, ...this.size.toJson() };
  }

  private static read(value: JsonValue): PictureSize[] {
    const path = PictureSize.isJsonObject(value) ? value[Resources.pathField] : null;
    const size = ShownSize.ofPayload(value);
    return Object.isString(path) && !String.isNullOrWhitespace(path) && !Object.isNull(size) ? [new PictureSize(path, size)] : [];
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
