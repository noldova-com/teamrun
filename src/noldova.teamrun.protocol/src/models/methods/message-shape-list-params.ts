/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class MessageShapeListParams {
  public readonly chatId: string;
  public readonly beforeSequence: number;
  public readonly limit: number;

  public constructor(chatId: string, beforeSequence: number, limit: number) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Number.isInteger(beforeSequence) || beforeSequence < 0)
      throw new ArgumentOutOfRangeException(Resources.beforeSequenceField, beforeSequence);
    if (!Number.isInteger(limit) || limit < 1 || limit > Resources.maximumPageSize)
      throw new ArgumentOutOfRangeException(Resources.limitField, limit);

    this.chatId = chatId;
    this.beforeSequence = beforeSequence;
    this.limit = limit;
  }

  public static fromJson(value: unknown, path?: string): MessageShapeListParams {
    const reader = JsonReader.fromValue(value, path);
    return new MessageShapeListParams(reader.readNonBlankString(Resources.chatIdField), reader.readInteger(Resources.beforeSequenceField),
      reader.readInteger(Resources.limitField));
  }

  public toJson(): JsonObject {
    return { [Resources.chatIdField]: this.chatId, [Resources.beforeSequenceField]: this.beforeSequence, [Resources.limitField]: this.limit };
  }
}
