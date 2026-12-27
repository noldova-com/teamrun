/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Chat, ChatListMark, ChatListPart } from "@noldova/teamrun.protocol";

@TestClass
export class ChatListPartTests {
  @TestMethod
  public roundTripsItsChatsAndTheNextPlaceThroughJson(): void {
    const chat = new Chat("chat-1", null, "Plan", "2026-12-26T06:00:00.000Z", "2026-12-27T06:00:00.000Z");
    const part = new ChatListPart([chat], new ChatListMark(chat.updatedAt, chat.id));
    const last = new ChatListPart([], null);

    Assert.areEqual(JSON.stringify(part.toJson()), JSON.stringify(ChatListPart.fromJson(part.toJson()).toJson()));
    Assert.areEqual("chat-1 chat-1", `${part.chats[0]?.id} ${part.next?.id}`);
    Assert.areEqual(JSON.stringify({ chats: [], next: null }), JSON.stringify(ChatListPart.fromJson(last.toJson()).toJson()));
  }

  @TestMethod
  public namesTheDamagedField(): void {
    Assert.areEqual("$.chats.0.id", Assert.throws(() => ChatListPart.fromJson({ chats: [{}], next: null }), JsonException).path);
    Assert.areEqual("$.next.updatedAt", Assert.throws(() => ChatListPart.fromJson({ chats: [], next: {} }), JsonException).path);
  }
}
