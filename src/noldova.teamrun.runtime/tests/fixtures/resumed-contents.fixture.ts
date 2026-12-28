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
  private static readonly OWN_SETTINGS: JsonObject = { kind: "codex", model: "sample-large", effort: "high", speed: null, mode: null };

  public static of(saved: JsonObject): JsonObject {
    const chats = JsonReader.fromValue(saved).readObjectArray("chats");
    return {
      ...Object.fromEntries(Object.entries(saved).filter(([t]) => !ResumedContents.REMOVED.includes(t))),
      chats: chats.map(t => t.readString("title") === ResumedContents.WAITING_CHAT ? ResumedContents.resume(t) : t.toJson())
    };
  }

  private static resume(chat: JsonReader): JsonObject {
    const saved = chat.readObjectArray("messages");
    const messages: JsonObject[] = saved
      .map(t => t.readString("status") === "Running" ? { ...t.toJson(), status: "Cancelled" } : t.toJson());
    const members = chat.readObjectArray("members");
    const member = members[0] ?? JsonReader.fromValue({ teammateId: ResumedContents.HEIR, mode: SampleAdapter.mode });
    const notes = saved.at(-1)?.readObjectArray("details").filter(t => t.readString("kind") === "Note").map(t => t.toJson()) ?? [];
    for (const [index, waiting] of chat.readObjectArray("waiting").entries())
      messages.push(...ResumedContents.deliver(waiting, messages.length, index + 1, member, notes));
    return { ...chat.toJson(), members: (members.length > 0 ? members : [member]).map(t => t.toJson()), messages, waiting: [] };
  }

  private static deliver(waiting: JsonReader, sequence: number, turn: number, member: JsonReader, notes: readonly JsonObject[]): readonly JsonObject[] {
    const teammate = member.readString("teammateId");
    const requested = waiting.readNullableObject("requested") ?? JsonReader.fromValue(ResumedContents.OWN_SETTINGS);
    const kind = requested.readString("kind");
    const trigger = `${ResumedContents.WAITING_CHAT} message ${sequence}`;
    return [
      ResumedContents.message(sequence, "User", null, waiting.readString("text"), null, null, []),
      ResumedContents.message(sequence + 1, "Provider", trigger, "Done.", teammate, {
        providerId: waiting.readNullableString("providerId") ?? ResumedContents.PROVIDER, nativeSessionId: `${kind}-session-${turn}`, resumedNativeSession: false,
        requested: { ...requested.toJson(), mode: requested.readNullableString("mode") ?? member.readNullableString("mode") },
        observed: { kind, model: requested.readString("model"), effort: requested.readString("effort") }
      }, notes)
    ];
  }

  private static message(sequence: number, author: string, inReplyTo: string | null, text: string, teammate: string | null, provenance: JsonValue,
    notes: readonly JsonObject[]): JsonObject {
    return { sequence, author, status: "Completed", inReplyTo, teammateId: teammate, teammateName: teammate, sender: null, mentions: [], provenance,
      details: [...notes, { kind: "Text", text, payload: null }], attachments: [] };
  }
}
