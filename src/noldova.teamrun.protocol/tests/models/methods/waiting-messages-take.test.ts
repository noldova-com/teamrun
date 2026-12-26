/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { LeftMessage, WaitingMessagesTaken, WaitingMessagesTakeParams } from "@noldova/teamrun.protocol";

@TestClass
export class WaitingMessagesTakeTests {
  @TestMethod
  public readsWhatItWrites(): void {
    const taken = new WaitingMessagesTaken(1, 2, [new LeftMessage(null, "It names two teammates."), new LeftMessage("C1", "It needs permission.")]);

    Assert.areEqual("token-1", WaitingMessagesTakeParams.fromJson(new WaitingMessagesTakeParams("token-1").toJson()).senderToken);
    Assert.areEqual(JSON.stringify(taken.toJson()), JSON.stringify(WaitingMessagesTaken.fromJson(taken.toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankTokenOrReasonAndAMalformedResult(): void {
    Assert.throws(() => new WaitingMessagesTakeParams(" "), ArgumentException);
    Assert.throws(() => new LeftMessage(null, " "), ArgumentException);
    Assert.areEqual("$.senderToken", Assert.throws(() => WaitingMessagesTakeParams.fromJson({}), JsonException).path);
    Assert.areEqual("$.left.0.reason",
      Assert.throws(() => WaitingMessagesTaken.fromJson({ fromPerson: 0, fromOthers: 0, left: [{ from: null }] }), JsonException).path);
  }
}
