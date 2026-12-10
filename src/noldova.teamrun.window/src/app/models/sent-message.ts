/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { MessageSendResult, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ActivityEntry } from "./activity-entry";

export class SentMessage {
  public readonly sequence: number;
  public readonly chatId: string | null;
  public readonly teammateId: string | null;
  public readonly names: readonly string[];
  public readonly text: string;

  public constructor(sequence: number, chatId: string | null, teammateId: string | null, names: readonly string[], text: string) {
    this.sequence = sequence;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.names = names;
    this.text = text;
  }

  public static of(entry: ActivityEntry): SentMessage | null {
    const fields = SentMessage.objectOf(entry.detail.payload);
    const input = SentMessage.objectOf(fields[ProtocolResources.servedInputField]);
    const tool = fields[ProtocolResources.servedToolField];
    const text = input[Resources.sentTextField];
    if ((tool !== Resources.sentSendTool && tool !== Resources.sentReportTool) || !Object.isString(text))
      return null;
    const result = SentMessage.resultOf(SentMessage.resultTextOf(entry));
    const chatId = input[Resources.sentChatIdField];
    const teammateId = input[Resources.sentTeammateIdField];
    return new SentMessage(entry.detail.sequence, result?.sent.chatId ?? (Object.isString(chatId) ? chatId : null),
      Object.isString(teammateId) ? teammateId : null, Object.isNull(result) ? [] : SentMessage.namesOf(result), text);
  }

  private static namesOf(result: MessageSendResult): readonly string[] {
    const replied = result.replies.flatMap(t => Object.isNull(t.teammateName) ? [] : [t.teammateName]);
    return [...new Set([...result.sent.mentions.map(t => t.name), ...replied])];
  }

  private static resultTextOf(entry: ActivityEntry): string {
    if (!Object.isNull(entry.result))
      return entry.result.text;
    const text = entry.detail.text;
    return text.slice(text.indexOf(Resources.lineSeparator) + 1);
  }

  private static resultOf(text: string): MessageSendResult | null {
    try {
      const outer = JsonReader.parse(text);
      const inner = outer.readObject(Resources.sentResultField);
      return MessageSendResult.fromJson(inner.hasField(Resources.sentResultField) ? inner.toJson() : outer.toJson());
    }
    catch {
      return null;
    }
  }

  private static objectOf(value: JsonValue | undefined): JsonObject {
    return !Object.isUndefined(value) && SentMessage.isJsonObject(value) ? value : {};
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
