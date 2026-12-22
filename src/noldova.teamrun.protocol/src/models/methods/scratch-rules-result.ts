/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ScratchRulesResult {
  public readonly cleaned: number;
  public readonly kept: number;
  public readonly size: number;

  public constructor(cleaned: number, kept: number, size: number) {
    ArgumentOutOfRangeException.throwIfNegative(cleaned, Resources.cleanedField);
    ArgumentOutOfRangeException.throwIfNegative(kept, Resources.keptField);
    ArgumentOutOfRangeException.throwIfNegative(size, Resources.sizeField);

    this.cleaned = cleaned;
    this.kept = kept;
    this.size = size;
  }

  public static fromJson(value: unknown, path?: string): ScratchRulesResult {
    const reader = JsonReader.fromValue(value, path);
    return new ScratchRulesResult(reader.readInteger(Resources.cleanedField), reader.readInteger(Resources.keptField), reader.readInteger(Resources.sizeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.cleanedField]: this.cleaned,
      [Resources.keptField]: this.kept,
      [Resources.sizeField]: this.size
    };
  }
}
