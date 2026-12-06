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
import { MessageContentReadParams } from "@noldova/teamrun.protocol";

@TestClass
export class MessageContentReadParamsTests {
  @TestMethod
  public namesAClippedValueAndWhereToReadFrom(): void {
    const params = new MessageContentReadParams("m1", 2, "$.\"payload\".\"output\"", 1_048_576);

    Assert.areEqual("m1", params.messageId);
    Assert.areEqual(2, params.sequence);
    Assert.areEqual("$.\"payload\".\"output\"", params.path);
    Assert.areEqual(1_048_576, params.offset);
  }

  @TestMethod
  public rejectsInvalidValues(): void {
    Assert.throws(() => new MessageContentReadParams(" ", 0, "$.\"text\"", 0), ArgumentException);
    Assert.throws(() => new MessageContentReadParams("m1", -1, "$.\"text\"", 0), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageContentReadParams("m1", 0, "$.text", 0), ArgumentException);
    Assert.throws(() => new MessageContentReadParams("m1", 0, "$.\"text\"", -1), ArgumentOutOfRangeException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { messageId: "m1", sequence: 2, path: "$.\"payload\".\"output\"", offset: 0 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(MessageContentReadParams.fromJson(json).toJson()));
    Assert.throws(() => MessageContentReadParams.fromJson({ messageId: "m1", sequence: 2, path: "$.\"text\"" }), JsonException);
  }
}
