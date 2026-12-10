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
  public constructor(public readonly teammateName: string | null, public readonly summary: string, public readonly createdAt: string) {
  }

  public static of(message: Message): SessionCompactedNote | null {
    if (message.author !== MessageAuthor.TeamRun)
      return null;
    for (const detail of message.details) {
      const payload = SessionCompactedNote.objectOf(detail.payload);
      if (detail.kind !== DetailKind.Note || Object.isNull(payload) || payload[ProtocolResources.sourceField] !== ProtocolResources.sessionCompactedSource)
        continue;
      const summary = SessionCompactedNote.textOf(payload[ProtocolResources.summaryField]);
      if (!Object.isNull(summary))
        return new SessionCompactedNote(SessionCompactedNote.textOf(payload[ProtocolResources.teammateNameField]), summary, message.createdAt);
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
