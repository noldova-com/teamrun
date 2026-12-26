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
import { OwnReminderCancelParams } from "@noldova/teamrun.protocol";

@TestClass
export class OwnReminderCancelParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { senderToken: "token-1", reminderId: "reminder-1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(OwnReminderCancelParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsBlankValuesWithTheirPath(): void {
    Assert.throws(() => new OwnReminderCancelParams(" ", "reminder-1"), ArgumentException);
    Assert.throws(() => new OwnReminderCancelParams("token-1", " "), ArgumentException);

    Assert.areEqual("$.reminderId", Assert.throws(() => OwnReminderCancelParams.fromJson({ senderToken: "token-1", reminderId: " " }), JsonException).path);
  }
}
