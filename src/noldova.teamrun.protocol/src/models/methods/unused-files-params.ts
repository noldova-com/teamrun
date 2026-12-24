/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { UnusedFilesKind } from "../../enums/unused-files-kind.js";
import { Resources } from "../../resources.js";

export class UnusedFilesParams {
  public readonly kind: UnusedFilesKind;

  public constructor(kind: UnusedFilesKind) {
    this.kind = kind;
  }

  public static fromJson(value: unknown, path?: string): UnusedFilesParams {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedFilesParams(reader.readOneOf(Resources.kindField, Object.values(UnusedFilesKind)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind
    };
  }
}
