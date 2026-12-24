/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { ScratchItemKind } from "../enums/scratch-item-kind.js";
import { Resources } from "../resources.js";

export class UnusedItem {
  public readonly name: string;
  public readonly kind: ScratchItemKind;
  public readonly size: number;
  public readonly files: number;
  public readonly changedAt: string;

  public constructor(name: string, kind: ScratchItemKind, size: number, files: number, changedAt: string) {
    ArgumentException.throwIfNullOrEmpty(name, Resources.nameField);
    ArgumentException.throwIfNullOrWhitespace(changedAt, Resources.changedAtField);

    this.name = name;
    this.kind = kind;
    this.size = size;
    this.files = files;
    this.changedAt = changedAt;
  }

  public static fromJson(value: unknown, path?: string): UnusedItem {
    return UnusedItem.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): UnusedItem {
    return new UnusedItem(reader.readString(Resources.nameField), reader.readOneOf(Resources.kindField, Object.values(ScratchItemKind)),
      reader.readInteger(Resources.sizeField), reader.readInteger(Resources.filesField), reader.readNonBlankString(Resources.changedAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.nameField]: this.name,
      [Resources.kindField]: this.kind,
      [Resources.sizeField]: this.size,
      [Resources.filesField]: this.files,
      [Resources.changedAtField]: this.changedAt
    };
  }
}
