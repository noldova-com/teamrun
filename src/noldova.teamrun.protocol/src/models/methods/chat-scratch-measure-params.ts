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

export class ChatScratchMeasureParams {
  public readonly chatId: string;
  public readonly name: string | null;

  public constructor(chatId: string, name: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(name))
      ArgumentException.throwIfNullOrEmpty(name, Resources.nameField);

    this.chatId = chatId;
    this.name = name;
  }

  public static fromJson(value: unknown, path?: string): ChatScratchMeasureParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatScratchMeasureParams(reader.readNonBlankString(Resources.chatIdField), reader.readNullableString(Resources.nameField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.nameField]: this.name
    };
  }
}
