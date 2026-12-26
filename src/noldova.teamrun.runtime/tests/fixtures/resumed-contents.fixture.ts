/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { SampleAdapter } from "./updates/sample-adapter.fixture.js";

export class ResumedContents {
  private static readonly WAITING_CHAT: string = "Release notes";
  private static readonly REMOVED: readonly string[] = ["root", "settings", "composerDefault", "defaultTeammate"];
  private static readonly PROVIDER: string = "Spare";
  private static readonly HEIR: string = "Alice";
  private static readonly OWN_SETTINGS: JsonObject = { kind: "codex", model: "sample-large", effort: "high", speed: null, mode: SampleAdapter.mode };

  public static of(saved: JsonObject): JsonObject {
    const chats = JsonReader.fromValue(saved).readObjectArray("chats");
    return {
      ...Object.fromEntries(Object.entries(saved).filter(([t]) => !ResumedContents.REMOVED.includes(t))),
      chats: chats.map(t => t.readString("title") === ResumedContents.WAITING_CHAT ? ResumedContents.resume(t) : t.toJson())
    };
  }

  private static resume(chat: JsonReader): JsonObject {
    const messages: JsonObject[] = chat.readObjectArray("messages")
      .map(t => t.readString("status") === "Running" ? { ...t.toJson(), status: "Cancelled" } : t.toJson());
    const members = chat.readObjectArray("members").map(t => t.toJson());
    const teammate = chat.readObjectArray("members")[0]?.readString("teammateId") ?? ResumedContents.HEIR;
    for (const [index, waiting] of chat.readObjectArray("waiting").entries())
      messages.push(...ResumedContents.deliver(waiting, messages.length, index + 1, teammate));
    return { ...chat.toJson(), members: members.length > 0 ? members : [{ teammateId: teammate, mode: SampleAdapter.mode }], messages, waiting: [] };
  }

  private static deliver(waiting: JsonReader, sequence: number, turn: number, teammate: string): readonly JsonObject[] {
    const requested = waiting.readNullableObject("requested") ?? JsonReader.fromValue(ResumedContents.OWN_SETTINGS);
    const kind = requested.readString("kind");
    const trigger = `${ResumedContents.WAITING_CHAT} message ${sequence}`;
    return [
      ResumedContents.message(sequence, "User", null, waiting.readString("text"), null, null),
      ResumedContents.message(sequence + 1, "Provider", trigger, "Done.", teammate, {
        providerId: waiting.readNullableString("providerId") ?? ResumedContents.PROVIDER, nativeSessionId: `${kind}-session-${turn}`, resumedNativeSession: false,
        requested: { ...requested.toJson(), mode: requested.readNullableString("mode") ?? SampleAdapter.mode },
        observed: { kind, model: requested.readString("model"), effort: requested.readString("effort") }
      })
    ];
  }

  private static message(sequence: number, author: string, inReplyTo: string | null, text: string, teammate: string | null, provenance: JsonValue): JsonObject {
    return { sequence, author, status: "Completed", inReplyTo, teammateId: teammate, teammateName: teammate, sender: null, mentions: [], provenance,
      details: [{ kind: "Text", text, payload: null }], attachments: [] };
  }
}
