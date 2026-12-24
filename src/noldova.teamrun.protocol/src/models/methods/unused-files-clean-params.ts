/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { UnusedFilesKind } from "../../enums/unused-files-kind.js";
import { Resources } from "../../resources.js";

export class UnusedFilesCleanParams {
  public readonly kind: UnusedFilesKind;
  public readonly names: readonly string[];

  public constructor(kind: UnusedFilesKind, names: readonly string[]) {
    for (const name of names)
      ArgumentException.throwIfNullOrEmpty(name, Resources.namesField);

    this.kind = kind;
    this.names = [...names];
  }

  public static fromJson(value: unknown, path?: string): UnusedFilesCleanParams {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedFilesCleanParams(reader.readOneOf(Resources.kindField, Object.values(UnusedFilesKind)), reader.readStringArray(Resources.namesField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.namesField]: [...this.names]
    };
  }
}
