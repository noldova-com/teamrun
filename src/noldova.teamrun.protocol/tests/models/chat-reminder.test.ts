/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatReminder } from "@noldova/teamrun.protocol";

@TestClass
export class ChatReminderTests {
  private static readonly json: object = { id: "r-1", chatId: "c-1", teammateId: null, kind: "claude", text: "Check the runs", dueAt: "2026-12-24T17:00:00.000Z",
    schedule: "0 9 * * *", repeats: true };

  @TestMethod
  public roundTripsThroughJson(): void {
    const { json } = ChatReminderTests;
    const own = { ...json, teammateId: "t-1", repeats: false };

    Assert.areEqual(JSON.stringify([json, own]), JSON.stringify([json, own].map(t => ChatReminder.fromReader(JsonReader.fromValue(t)).toJson())));
  }

  @TestMethod
  public rejectsBlankTextsWithTheirPath(): void {
    Assert.throws(() => new ChatReminder(" ", "c-1", null, "claude", "Check", "2026", "* * * * *", false), ArgumentException);
    Assert.throws(() => new ChatReminder("r-1", "c-1", null, " ", "Check", "2026", "* * * * *", false), ArgumentException);
    Assert.throws(() => new ChatReminder("r-1", "c-1", null, "claude", "Check", "2026", " ", false), ArgumentException);

    Assert.areEqual("$.text", Assert.throws(() => ChatReminder.fromReader(JsonReader.fromValue({ ...ChatReminderTests.json, text: " " })), JsonException).path);
  }
}
