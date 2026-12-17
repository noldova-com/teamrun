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

export class DraftReadParams {
  public readonly chatId: string;
  public readonly windowKey: string;
  public readonly unansweredId: string | null;

  public constructor(chatId: string, windowKey: string, unansweredId: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(windowKey, Resources.windowKeyField);
    if (!Object.isNull(unansweredId))
      ArgumentException.throwIfNullOrWhitespace(unansweredId, Resources.unansweredIdField);

    this.chatId = chatId;
    this.windowKey = windowKey;
    this.unansweredId = unansweredId;
  }

  public static fromJson(value: unknown, path?: string): DraftReadParams {
    const reader = JsonReader.fromValue(value, path);
    return new DraftReadParams(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.windowKeyField),
      reader.readNullableString(Resources.unansweredIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.windowKeyField]: this.windowKey,
      [Resources.unansweredIdField]: this.unansweredId
    };
  }
}
