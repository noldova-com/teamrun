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

export class SessionResetNote {
  public constructor(public readonly teammateName: string | null, public readonly byName: string | null, public readonly createdAt: string,
    public readonly chatId: string = String.empty, public readonly teammateId: string | null = null, public readonly sequence: number = 0) {
  }

  public static of(message: Message): SessionResetNote | null {
    if (message.author !== MessageAuthor.TeamRun)
      return null;
    for (const detail of message.details) {
      const payload = SessionResetNote.objectOf(detail.payload);
      if (detail.kind === DetailKind.Note && !Object.isNull(payload) && payload[ProtocolResources.sourceField] === ProtocolResources.sessionResetSource)
        return new SessionResetNote(SessionResetNote.textOf(payload[ProtocolResources.teammateNameField]),
          SessionResetNote.textOf(payload[ProtocolResources.byNameField]), message.createdAt, message.chatId,
          SessionResetNote.textOf(payload[ProtocolResources.teammateIdField]), message.sequence);
    }
    return null;
  }

  public static merge(all: readonly SessionResetNote[], next: SessionResetNote): readonly SessionResetNote[] {
    const same = all.find(t => t.chatId === next.chatId && t.teammateId === next.teammateId);
    return !Object.isUndefined(same) && same.sequence >= next.sequence ? all : [...all.filter(t => t !== same), next];
  }

  private static objectOf(value: JsonValue): JsonObject | null {
    return SessionResetNote.isJsonObject(value) ? value : null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static textOf(value: JsonValue | undefined): string | null {
    return Object.isString(value) ? value : null;
  }
}
