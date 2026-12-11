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

export class SessionCompactedNote {
  public constructor(public readonly chatId: string, public readonly messageId: string, public readonly teammateName: string | null,
    public readonly summary: string | null, public readonly text: string, public readonly createdAt: string, public readonly throughAt: string | null,
    public readonly newSession: boolean = false) {
  }

  public static of(message: Message): SessionCompactedNote | null {
    if (message.author === MessageAuthor.User)
      return null;
    for (const detail of message.details) {
      const payload = SessionCompactedNote.objectOf(detail.payload);
      if (detail.kind === DetailKind.Note && !Object.isNull(payload) && payload[ProtocolResources.sourceField] === ProtocolResources.sessionCompactedSource)
        return new SessionCompactedNote(message.chatId, message.id, SessionCompactedNote.textOf(payload[ProtocolResources.teammateNameField]),
          SessionCompactedNote.textOf(payload[ProtocolResources.summaryField]), detail.text, message.createdAt,
          SessionCompactedNote.textOf(payload[ProtocolResources.throughAtField]), payload[ProtocolResources.newSessionField] === true);
    }
    return null;
  }

  private static objectOf(value: JsonValue): JsonObject | null {
    return SessionCompactedNote.isJsonObject(value) ? value : null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static textOf(value: JsonValue | undefined): string | null {
    return Object.isString(value) ? value : null;
  }
}
