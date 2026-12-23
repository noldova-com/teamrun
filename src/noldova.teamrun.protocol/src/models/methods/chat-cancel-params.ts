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

export class ChatCancelParams {
  public readonly chatId: string;
  public readonly unsentOnly: boolean;

  public constructor(chatId: string, unsentOnly: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.chatId = chatId;
    this.unsentOnly = unsentOnly;
  }

  public static fromJson(value: unknown, path?: string): ChatCancelParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatCancelParams(reader.readNonBlankString(Resources.chatIdField),
      reader.hasField(Resources.unsentOnlyField) && reader.readBoolean(Resources.unsentOnlyField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      ...(this.unsentOnly ? { [Resources.unsentOnlyField]: true } : {})
    };
  }
}
