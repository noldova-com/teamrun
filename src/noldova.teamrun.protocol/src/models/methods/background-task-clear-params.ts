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

export class BackgroundTaskClearParams {
  public readonly chatId: string;
  public readonly endedAt: string;

  public constructor(chatId: string, endedAt: string) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(endedAt, Resources.endedAtField);

    this.chatId = chatId;
    this.endedAt = endedAt;
  }

  public static fromJson(value: unknown, path?: string): BackgroundTaskClearParams {
    const reader = JsonReader.fromValue(value, path);
    return new BackgroundTaskClearParams(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.endedAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.endedAtField]: this.endedAt
    };
  }
}
