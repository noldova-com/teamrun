/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageDetailsPageParams } from "@noldova/teamrun.protocol";

@TestClass
export class MessageDetailsPageParamsTests {
  @TestMethod
  public roundTripsASequenceAndTheStart(): void {
    const after = { messageId: "m1", afterSequence: 4 };
    const start = { messageId: "m1", afterSequence: null };

    Assert.areEqual(JSON.stringify(after), JSON.stringify(MessageDetailsPageParams.fromJson(after).toJson()));
    Assert.areEqual(JSON.stringify(start), JSON.stringify(MessageDetailsPageParams.fromJson(start).toJson()));
    Assert.isNull(new MessageDetailsPageParams("m1", null).afterSequence);
  }

  @TestMethod
  public refusesABlankIdAndASequenceOutOfRange(): void {
    Assert.throws(() => new MessageDetailsPageParams(String.empty, null), ArgumentException);
    Assert.throws(() => new MessageDetailsPageParams("m1", -1), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageDetailsPageParams("m1", 1.5), ArgumentOutOfRangeException);
    Assert.throws(() => MessageDetailsPageParams.fromJson({ messageId: "m1" }), JsonException);
  }
}
