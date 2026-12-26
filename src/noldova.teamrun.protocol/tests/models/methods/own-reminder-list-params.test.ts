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
import { OwnReminderListParams } from "@noldova/teamrun.protocol";

@TestClass
export class OwnReminderListParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { senderToken: "token-1" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(OwnReminderListParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsABlankTokenWithItsPath(): void {
    Assert.throws(() => new OwnReminderListParams(" "), ArgumentException);

    Assert.areEqual("$.senderToken", Assert.throws(() => OwnReminderListParams.fromJson({ senderToken: " " }), JsonException).path);
  }
}
