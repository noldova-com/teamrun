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
import { ChatListMark } from "./chat-list-mark.js";

export class ChatListPart {
  public readonly chats: readonly Chat[];
  public readonly next: ChatListMark | null;

  public constructor(chats: readonly Chat[], next: ChatListMark | null) {
    this.chats = [...chats];
    this.next = next;
  }

  public static fromJson(value: unknown, path?: string): ChatListPart {
    const reader = JsonReader.fromValue(value, path);
    const next = reader.readNullableObject(Resources.nextField);
    return new ChatListPart(reader.readObjectArray(Resources.chatsField).map(t => Chat.fromReader(t)), Object.isNull(next) ? null : ChatListMark.fromReader(next));
  }

  public toJson(): JsonObject {
    return { [Resources.chatsField]: this.chats.map(t => t.toJson()), [Resources.nextField]: this.next?.toJson() ?? null };
  }
}
