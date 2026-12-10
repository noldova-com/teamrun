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

export class ChatSessionResetParams {
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly senderToken: string | null;

  public constructor(chatId: string, teammateId: string | null, senderToken: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    if (!Object.isNull(senderToken))
      ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);

    this.chatId = chatId;
    this.teammateId = teammateId;
    this.senderToken = senderToken;
  }

  public static fromJson(value: unknown, path?: string): ChatSessionResetParams {
    const reader = JsonReader.fromValue(value, path);
    const teammateId = reader.readNullableString(Resources.teammateIdField);
    return new ChatSessionResetParams(reader.readNonBlankString(Resources.chatIdField), Object.isNull(teammateId) ? null : reader.readNonBlankString(Resources.teammateIdField),
      reader.hasField(Resources.senderTokenField) ? reader.readNonBlankString(Resources.senderTokenField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      ...(Object.isNull(this.senderToken) ? {} : { [Resources.senderTokenField]: this.senderToken })
    };
  }
}
