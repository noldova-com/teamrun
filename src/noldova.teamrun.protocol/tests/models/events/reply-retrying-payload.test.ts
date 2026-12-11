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
import { ReplyRetryingPayload } from "@noldova/teamrun.protocol";

@TestClass
export class ReplyRetryingPayloadTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { messageId: "m1", attempt: 2, maximum: 10, reason: "HTTP 429: rate limit" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ReplyRetryingPayload.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsABlankMessageOrReasonAndAnAttemptOrMaximumBelowOne(): void {
    Assert.throws(() => new ReplyRetryingPayload(" ", 1, 10, "overloaded"), ArgumentException);
    Assert.throws(() => new ReplyRetryingPayload("m1", 1, 10, " "), ArgumentException);
    Assert.throws(() => new ReplyRetryingPayload("m1", 0, 10, "overloaded"), ArgumentOutOfRangeException);
    Assert.throws(() => new ReplyRetryingPayload("m1", 1, 1.5, "overloaded"), ArgumentOutOfRangeException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const exception = Assert.throws(() => ReplyRetryingPayload.fromJson({ messageId: "m1", attempt: "2", maximum: 10, reason: "r" }), JsonException);

    Assert.areEqual("$.attempt", exception.path);
  }
}
