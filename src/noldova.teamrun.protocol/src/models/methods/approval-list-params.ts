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

export class ApprovalListParams {
  public readonly chatId: string;
  public readonly afterId: string | null;
  public readonly messageId: string | null;

  public constructor(chatId: string, afterId: string | null = null, messageId: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(afterId))
      ArgumentException.throwIfNullOrWhitespace(afterId, Resources.afterIdField);
    if (!Object.isNull(messageId))
      ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.chatId = chatId;
    this.afterId = afterId;
    this.messageId = messageId;
  }

  public static fromJson(value: unknown, path?: string): ApprovalListParams {
    const reader = JsonReader.fromValue(value, path);
    return new ApprovalListParams(reader.readNonBlankString(Resources.chatIdField),
      reader.hasField(Resources.afterIdField) ? reader.readNullableString(Resources.afterIdField) : null,
      reader.hasField(Resources.messageIdField) ? reader.readNullableString(Resources.messageIdField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.afterIdField]: this.afterId,
      [Resources.messageIdField]: this.messageId
    };
  }
}
