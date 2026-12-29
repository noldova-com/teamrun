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

export class ChatArchiveParams {
  public readonly chatId: string;
  public readonly anyway: boolean;

  public constructor(chatId: string, anyway: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.chatId = chatId;
    this.anyway = anyway;
  }

  public static fromJson(value: unknown, path?: string): ChatArchiveParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatArchiveParams(reader.readNonBlankString(Resources.chatIdField),
      reader.hasField(Resources.anywayField) && reader.readBoolean(Resources.anywayField));
  }

  public toJson(): JsonObject {
    return { [Resources.chatIdField]: this.chatId, [Resources.anywayField]: this.anyway };
  }
}
