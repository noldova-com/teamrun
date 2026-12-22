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

export class ChatScratchCleanParams {
  public readonly chatId: string;
  public readonly names: readonly string[];

  public constructor(chatId: string, names: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    for (const name of names)
      ArgumentException.throwIfNullOrEmpty(name, Resources.namesField);

    this.chatId = chatId;
    this.names = [...names];
  }

  public static fromJson(value: unknown, path?: string): ChatScratchCleanParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatScratchCleanParams(reader.readNonBlankString(Resources.chatIdField), reader.readStringArray(Resources.namesField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.namesField]: [...this.names]
    };
  }
}
