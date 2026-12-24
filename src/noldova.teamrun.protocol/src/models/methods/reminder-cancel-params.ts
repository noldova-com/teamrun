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

export class ReminderCancelParams {
  public readonly chatId: string;
  public readonly reminderId: string;

  public constructor(chatId: string, reminderId: string) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(reminderId, Resources.reminderIdField);

    this.chatId = chatId;
    this.reminderId = reminderId;
  }

  public static fromJson(value: unknown, path?: string): ReminderCancelParams {
    const reader = JsonReader.fromValue(value, path);
    return new ReminderCancelParams(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.reminderIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.chatIdField]: this.chatId, [Resources.reminderIdField]: this.reminderId };
  }
}
