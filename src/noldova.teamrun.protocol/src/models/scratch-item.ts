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

export class ScratchItem {
  public readonly name: string;
  public readonly kind: ScratchItemKind;
  public readonly size: number | null;
  public readonly changedAt: string;

  public constructor(name: string, kind: ScratchItemKind, size: number | null, changedAt: string) {
    ArgumentException.throwIfNullOrEmpty(name, Resources.nameField);
    ArgumentException.throwIfNullOrWhitespace(changedAt, Resources.changedAtField);

    this.name = name;
    this.kind = kind;
    this.size = size;
    this.changedAt = changedAt;
  }

  public static fromJson(value: unknown, path?: string): ScratchItem {
    return ScratchItem.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ScratchItem {
    return new ScratchItem(reader.readString(Resources.nameField), reader.readOneOf(Resources.kindField, Object.values(ScratchItemKind)),
      reader.readNullableInteger(Resources.sizeField), reader.readNonBlankString(Resources.changedAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.nameField]: this.name,
      [Resources.kindField]: this.kind,
      [Resources.sizeField]: this.size,
      [Resources.changedAtField]: this.changedAt
    };
  }
}
