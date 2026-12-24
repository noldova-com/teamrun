/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ChatReminder {
  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly kind: string;
  public readonly text: string;
  public readonly dueAt: string;
  public readonly schedule: string;
  public readonly repeats: boolean;

  public constructor(id: string, chatId: string, teammateId: string | null, kind: string, text: string, dueAt: string, schedule: string,
    repeats: boolean) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);
    ArgumentException.throwIfNullOrWhitespace(dueAt, Resources.dueAtField);
    ArgumentException.throwIfNullOrWhitespace(schedule, Resources.scheduleField);

    this.id = id;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.kind = kind;
    this.text = text;
    this.dueAt = dueAt;
    this.schedule = schedule;
    this.repeats = repeats;
  }

  public static fromReader(reader: JsonReader): ChatReminder {
    return new ChatReminder(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.chatIdField),
      reader.readNullableString(Resources.teammateIdField), reader.readNonBlankString(Resources.kindField), reader.readNonBlankString(Resources.textField),
      reader.readNonBlankString(Resources.dueAtField), reader.readNonBlankString(Resources.scheduleField), reader.readBoolean(Resources.repeatsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.kindField]: this.kind,
      [Resources.textField]: this.text,
      [Resources.dueAtField]: this.dueAt,
      [Resources.scheduleField]: this.schedule,
      [Resources.repeatsField]: this.repeats
    };
  }
}
