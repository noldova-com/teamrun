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

export class PlansClearedPayload {
  public readonly chatId: string;
  public readonly clearedAt: string;
  public readonly messageIds: readonly string[];

  public constructor(chatId: string, clearedAt: string, messageIds: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(clearedAt, Resources.clearedAtField);
    for (const id of messageIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.messageIdsField);

    this.chatId = chatId;
    this.clearedAt = clearedAt;
    this.messageIds = [...messageIds];
  }

  public static fromJson(value: unknown, path?: string): PlansClearedPayload {
    const reader = JsonReader.fromValue(value, path);
    return new PlansClearedPayload(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.clearedAtField),
      reader.readStringArray(Resources.messageIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.clearedAtField]: this.clearedAt,
      [Resources.messageIdsField]: [...this.messageIds]
    };
  }
}
