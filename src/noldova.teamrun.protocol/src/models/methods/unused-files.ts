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
import { UnusedItem } from "../unused-item.js";

export class UnusedFiles {
  public readonly kind: UnusedFilesKind;
  public readonly path: string;
  public readonly items: readonly UnusedItem[];

  public constructor(kind: UnusedFilesKind, path: string, items: readonly UnusedItem[]) {
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.kind = kind;
    this.path = path;
    this.items = [...items];
  }

  public static fromJson(value: unknown, path?: string): UnusedFiles {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedFiles(reader.readOneOf(Resources.kindField, Object.values(UnusedFilesKind)), reader.readNonBlankString(Resources.pathField),
      reader.readObjectArray(Resources.itemsField).map(t => UnusedItem.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.pathField]: this.path,
      [Resources.itemsField]: this.items.map(t => t.toJson())
    };
  }
}
