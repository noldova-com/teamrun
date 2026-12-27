/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatListMark {
  public readonly updatedAt: string;
  public readonly id: string;

  public constructor(updatedAt: string, id: string) {
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.updatedAt = updatedAt;
    this.id = id;
  }

  public static fromJson(value: unknown, path?: string): ChatListMark {
    return ChatListMark.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatListMark {
    return new ChatListMark(reader.readNonBlankString(Resources.updatedAtField), reader.readNonBlankString(Resources.idField));
  }

  public toJson(): JsonObject {
    return { [Resources.updatedAtField]: this.updatedAt, [Resources.idField]: this.id };
  }
}
