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
  public roundTripsASequenceAndTheEnd(): void {
    const before = { messageId: "m1", beforeSequence: 4 };
    const end = { messageId: "m1", beforeSequence: null };

    Assert.areEqual(JSON.stringify(before), JSON.stringify(MessageDetailsPageParams.fromJson(before).toJson()));
    Assert.areEqual(JSON.stringify(end), JSON.stringify(MessageDetailsPageParams.fromJson(end).toJson()));
    Assert.isNull(new MessageDetailsPageParams("m1", null).beforeSequence);
  }

  @TestMethod
  public asksForShortenedStepsOnlyWhenSetAndSaysSoOnlyThen(): void {
    const asked = new MessageDetailsPageParams("m1", 4, true).toJson();

    Assert.areEqual(JSON.stringify({ messageId: "m1", beforeSequence: 4, shortensSteps: true }), JSON.stringify(asked));
    Assert.isTrue(MessageDetailsPageParams.fromJson(asked).shortensSteps);
    Assert.isFalse(MessageDetailsPageParams.fromJson({ messageId: "m1", beforeSequence: 4 }).shortensSteps);
  }

  @TestMethod
  public refusesABlankIdAndASequenceOutOfRange(): void {
    Assert.throws(() => new MessageDetailsPageParams(String.empty, null), ArgumentException);
    Assert.throws(() => new MessageDetailsPageParams("m1", -1), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageDetailsPageParams("m1", 1.5), ArgumentOutOfRangeException);
    Assert.throws(() => MessageDetailsPageParams.fromJson({ messageId: "m1" }), JsonException);
  }
}
