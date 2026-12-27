/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { Chat } from "../chat.js";
import { Message } from "../message.js";

export class ChatRewindResult {
  public readonly chat: Chat;
  public readonly removedMessageIds: readonly string[];
  public readonly restoredFiles: number | null;
  public readonly sessionKept: boolean;
  public readonly restoreRefusal: string | null;
  public readonly draft: Message | null;

  public constructor(chat: Chat, removedMessageIds: readonly string[], restoredFiles: number | null, sessionKept: boolean = false,
    restoreRefusal: string | null = null, draft: Message | null = null) {
    this.chat = chat;
    this.removedMessageIds = [...removedMessageIds];
    this.restoredFiles = restoredFiles;
    this.sessionKept = sessionKept;
    this.restoreRefusal = restoreRefusal;
    this.draft = draft;
  }

  public static fromJson(value: unknown, path?: string): ChatRewindResult {
    const reader = JsonReader.fromValue(value, path);
    const chat = reader.readObject(Resources.chatField);
    return new ChatRewindResult(
      Chat.fromReader(chat),
      reader.readStringArray(Resources.removedMessageIdsField),
      reader.readNullableInteger(Resources.restoredFilesField),
      reader.hasField(Resources.sessionKeptField) ? reader.readBoolean(Resources.sessionKeptField) : false,
      reader.hasField(Resources.restoreRefusalField) ? reader.readNullableString(Resources.restoreRefusalField) : null,
      Object.isNullOrUndefined(reader.toJson()[Resources.rewoundDraftField]) ? null : Message.fromReader(reader.readObject(Resources.rewoundDraftField)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatField]: this.chat.toJson(),
      [Resources.removedMessageIdsField]: [...this.removedMessageIds],
      [Resources.restoredFilesField]: this.restoredFiles,
      [Resources.sessionKeptField]: this.sessionKept,
      [Resources.restoreRefusalField]: this.restoreRefusal,
      [Resources.rewoundDraftField]: this.draft?.toJson() ?? null
    };
  }
}
