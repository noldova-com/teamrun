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

import { Resources } from "../resources.js";

export class ChatMissingFolders {
  public readonly chatId: string;
  public readonly missing: readonly string[];

  public constructor(chatId: string, missing: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    for (const folder of missing)
      ArgumentException.throwIfNullOrWhitespace(folder, Resources.missingField);

    this.chatId = chatId;
    this.missing = [...missing];
  }

  public static fromJson(value: unknown, path?: string): ChatMissingFolders {
    const reader = JsonReader.fromValue(value, path);
    return new ChatMissingFolders(reader.readNonBlankString(Resources.chatIdField), reader.readStringArray(Resources.missingField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.missingField]: [...this.missing]
    };
  }
}
