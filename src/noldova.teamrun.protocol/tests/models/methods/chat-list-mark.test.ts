/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatListMark } from "@noldova/teamrun.protocol";

@TestClass
export class ChatListMarkTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { updatedAt: "2026-12-27T06:00:00.000Z", id: "chat-1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ChatListMark.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsABlankTimeOrId(): void {
    Assert.throws(() => new ChatListMark(" ", "chat-1"), ArgumentException);
    Assert.throws(() => new ChatListMark("2026-12-27T06:00:00.000Z", " "), ArgumentException);
    Assert.areEqual("$.updatedAt", Assert.throws(() => ChatListMark.fromJson({ id: "chat-1" }), JsonException).path);
    Assert.areEqual("$.id", Assert.throws(() => ChatListMark.fromJson({ updatedAt: "2026-12-27T06:00:00.000Z", id: String.empty }), JsonException).path);
  }
}
