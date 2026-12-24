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
import { ChatReminder, ChatRemindersPayload } from "@noldova/teamrun.protocol";

@TestClass
export class ChatRemindersPayloadTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const reminder = new ChatReminder("r-1", "c-1", null, "claude", "Check the runs", "2026-12-24T17:00:00.000Z", "0 9 * * *", true);
    const payload = new ChatRemindersPayload("c-1", [reminder]);

    Assert.areEqual(JSON.stringify({ chatId: "c-1", reminders: [reminder.toJson()] }), JSON.stringify(ChatRemindersPayload.fromJson(payload.toJson()).toJson()));
  }

  @TestMethod
  public rejectsABlankChatAReminderOfAnotherChatAndInvalidValuesWithTheirPath(): void {
    const other = new ChatReminder("r-1", "c-2", null, "claude", "Check", "2026", "* * * * *", false);

    Assert.throws(() => new ChatRemindersPayload(" ", []), ArgumentException);
    Assert.areEqual("reminders", Assert.throws(() => new ChatRemindersPayload("c-1", [other]), ArgumentException).parameterName);
    Assert.areEqual("$.reminders.0.id",
      Assert.throws(() => ChatRemindersPayload.fromJson({ chatId: "c-2", reminders: [{ ...other.toJson(), id: " " }] }), JsonException).path);
  }
}
