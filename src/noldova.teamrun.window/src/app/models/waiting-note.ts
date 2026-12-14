/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, type Message, MessageAuthor, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class WaitingNote {
  public constructor(public readonly chatId: string, public readonly messageId: string | null, public readonly teammateName: string | null,
    public readonly createdAt: string) {
  }

  public static of(message: Message): WaitingNote | null {
    if (message.author !== MessageAuthor.TeamRun)
      return null;
    for (const detail of message.details) {
      const payload: JsonValue = detail.payload;
      if (detail.kind !== DetailKind.Note || !WaitingNote.isJsonObject(payload) || payload[ProtocolResources.sourceField] !== ProtocolResources.wentAheadSource)
        continue;
      const chatId = WaitingNote.textOf(payload[ProtocolResources.chatIdField]);
      if (!Object.isNull(chatId))
        return new WaitingNote(chatId, WaitingNote.textOf(payload[ProtocolResources.messageIdField]),
          WaitingNote.textOf(payload[ProtocolResources.teammateNameField]), message.createdAt);
    }
    return null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static textOf(value: JsonValue | undefined): string | null {
    return Object.isString(value) ? value : null;
  }
}
