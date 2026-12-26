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

export class OwnReminderCancelParams {
  public readonly senderToken: string;
  public readonly reminderId: string;

  public constructor(senderToken: string, reminderId: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    ArgumentException.throwIfNullOrWhitespace(reminderId, Resources.reminderIdField);

    this.senderToken = senderToken;
    this.reminderId = reminderId;
  }

  public static fromJson(value: unknown, path?: string): OwnReminderCancelParams {
    const reader = JsonReader.fromValue(value, path);
    return new OwnReminderCancelParams(reader.readNonBlankString(Resources.senderTokenField), reader.readNonBlankString(Resources.reminderIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.senderTokenField]: this.senderToken, [Resources.reminderIdField]: this.reminderId };
  }
}
