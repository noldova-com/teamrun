/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

export class ResumedContents {
  private static readonly WAITING_CHAT: string = "Release notes";

  public static of(saved: JsonObject): JsonObject {
    const chats = JsonReader.fromValue(saved).readObjectArray("chats");
    return {
      ...Object.fromEntries(Object.entries(saved).filter(([t]) => !["root", "settings"].includes(t))),
      chats: chats.map(t => t.readString("title") === ResumedContents.WAITING_CHAT ? ResumedContents.resume(t) : t.toJson())
    };
  }

  private static resume(chat: JsonReader): JsonObject {
    const messages: JsonObject[] = chat.readObjectArray("messages")
      .map(t => t.readString("status") === "Running" ? { ...t.toJson(), status: "Cancelled" } : t.toJson());
    for (const [index, waiting] of chat.readObjectArray("waiting").entries())
      messages.push(...ResumedContents.deliver(waiting, messages.length, index + 1));
    return { ...chat.toJson(), messages, waiting: [] };
  }

  private static deliver(waiting: JsonReader, sequence: number, turn: number): readonly JsonObject[] {
    const requested = waiting.readObject("requested");
    const kind = requested.readString("kind");
    const trigger = `${ResumedContents.WAITING_CHAT} message ${sequence}`;
    return [
      ResumedContents.message(sequence, "User", null, waiting.readString("text"), null),
      ResumedContents.message(sequence + 1, "Provider", trigger, "Done.", {
        providerId: waiting.readString("providerId"), nativeSessionId: `${kind}-session-${turn}`, resumedNativeSession: false, requested: requested.toJson(),
        observed: { kind, model: requested.readString("model"), effort: requested.readString("effort") }
      })
    ];
  }

  private static message(sequence: number, author: string, inReplyTo: string | null, text: string, provenance: JsonValue): JsonObject {
    return { sequence, author, status: "Completed", inReplyTo, teammateId: null, teammateName: null, sender: null, mentions: [], provenance,
      details: [{ kind: "Text", text, payload: null }], attachments: [] };
  }
}
