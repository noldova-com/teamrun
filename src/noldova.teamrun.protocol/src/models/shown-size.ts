/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";
import type { ImageHeader } from "./image-header.js";

export class ShownSize {
  public readonly width: number;
  public readonly height: number;

  public constructor(width: number, height: number) {
    if (!ShownSize.isLength(width))
      throw new ArgumentOutOfRangeException(Resources.shownWidthField, width);
    if (!ShownSize.isLength(height))
      throw new ArgumentOutOfRangeException(Resources.shownHeightField, height);

    this.width = width;
    this.height = height;
  }

  public static ofHeader(header: ImageHeader | null): ShownSize | null {
    return Object.isNull(header) ? null : ShownSize.read(header.shownWidth, header.shownHeight);
  }

  public static ofPayload(payload: JsonValue): ShownSize | null {
    return ShownSize.isJsonObject(payload)
      ? ShownSize.read(payload[Resources.shownWidthField] ?? null, payload[Resources.shownHeightField] ?? null) : null;
  }

  public static read(width: JsonValue, height: JsonValue): ShownSize | null {
    return ShownSize.isLength(width) && ShownSize.isLength(height) ? new ShownSize(width, height) : null;
  }

  public toJson(): JsonObject {
    return { [Resources.shownWidthField]: this.width, [Resources.shownHeightField]: this.height };
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isLength(value: JsonValue): value is number {
    return Object.isNumber(value) && value > 0 && value <= Resources.shownLengthLimit;
  }
}
