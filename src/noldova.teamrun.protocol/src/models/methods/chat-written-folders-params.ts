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

export class ChatWrittenFoldersParams {
  public readonly chatId: string;
  public readonly messageId: string | null;
  public readonly isShown: boolean;

  public constructor(chatId: string, messageId: string | null, isShown: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(messageId))
      ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.chatId = chatId;
    this.messageId = messageId;
    this.isShown = isShown;
  }

  public static fromJson(value: unknown, path?: string): ChatWrittenFoldersParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatWrittenFoldersParams(reader.readNonBlankString(Resources.chatIdField), reader.readNullableString(Resources.messageIdField),
      reader.hasField(Resources.isShownField) && reader.readBoolean(Resources.isShownField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.messageIdField]: this.messageId,
      ...(this.isShown ? { [Resources.isShownField]: true } : {})
    };
  }
}
