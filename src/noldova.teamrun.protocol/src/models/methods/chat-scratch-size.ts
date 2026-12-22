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

export class ChatScratchSize {
  public readonly chatId: string;
  public readonly size: number | null;
  public readonly usedAt: string;

  public constructor(chatId: string, size: number | null, usedAt: string) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(usedAt, Resources.usedAtField);

    this.chatId = chatId;
    this.size = size;
    this.usedAt = usedAt;
  }

  public static fromJson(value: unknown, path?: string): ChatScratchSize {
    return ChatScratchSize.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatScratchSize {
    return new ChatScratchSize(reader.readNonBlankString(Resources.chatIdField), reader.readNullableInteger(Resources.sizeField),
      reader.readNonBlankString(Resources.usedAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.sizeField]: this.size,
      [Resources.usedAtField]: this.usedAt
    };
  }
}
