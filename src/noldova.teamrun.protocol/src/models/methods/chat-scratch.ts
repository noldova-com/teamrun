/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { ScratchItem } from "../scratch-item.js";

export class ChatScratch {
  public readonly path: string;
  public readonly exists: boolean;
  public readonly items: readonly ScratchItem[];
  public readonly size: number | null;

  public constructor(path: string, exists: boolean, items: readonly ScratchItem[], size: number | null) {
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.path = path;
    this.exists = exists;
    this.items = [...items];
    this.size = size;
  }

  public static fromJson(value: unknown, path?: string): ChatScratch {
    const reader = JsonReader.fromValue(value, path);
    return new ChatScratch(reader.readNonBlankString(Resources.pathField), reader.readBoolean(Resources.existsField),
      reader.readObjectArray(Resources.itemsField).map(t => ScratchItem.fromReader(t)), reader.readNullableInteger(Resources.sizeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.pathField]: this.path,
      [Resources.existsField]: this.exists,
      [Resources.itemsField]: this.items.map(t => t.toJson()),
      [Resources.sizeField]: this.size
    };
  }
}
