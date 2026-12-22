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

  public constructor(chatId: string, size: number | null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.chatId = chatId;
    this.size = size;
  }

  public static fromJson(value: unknown, path?: string): ChatScratchSize {
    const reader = JsonReader.fromValue(value, path);
    return new ChatScratchSize(reader.readNonBlankString(Resources.chatIdField), reader.readNullableInteger(Resources.sizeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.sizeField]: this.size
    };
  }
}
