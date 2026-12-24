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
import { ReminderCancelParams } from "@noldova/teamrun.protocol";

@TestClass
export class ReminderCancelParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { chatId: "chat-1", reminderId: "reminder-1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ReminderCancelParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsBlankIdsWithTheirPath(): void {
    Assert.throws(() => new ReminderCancelParams(" ", "reminder-1"), ArgumentException);
    Assert.throws(() => new ReminderCancelParams("chat-1", " "), ArgumentException);

    Assert.areEqual("$.reminderId", Assert.throws(() => ReminderCancelParams.fromJson({ chatId: "chat-1", reminderId: " " }), JsonException).path);
  }
}
