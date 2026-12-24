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
import { ChatReminder } from "../chat-reminder.js";

export class ChatRemindersPayload {
  public readonly chatId: string;
  public readonly reminders: readonly ChatReminder[];

  public constructor(chatId: string, reminders: readonly ChatReminder[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (reminders.some(t => t.chatId !== chatId))
      throw new ArgumentException(Resources.reminderOfAnotherChat, Resources.remindersField);

    this.chatId = chatId;
    this.reminders = [...reminders];
  }

  public static fromJson(value: unknown, path?: string): ChatRemindersPayload {
    const reader = JsonReader.fromValue(value, path);
    return new ChatRemindersPayload(reader.readNonBlankString(Resources.chatIdField),
      reader.readObjectArray(Resources.remindersField).map(t => ChatReminder.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { [Resources.chatIdField]: this.chatId, [Resources.remindersField]: this.reminders.map(t => t.toJson()) };
  }
}
