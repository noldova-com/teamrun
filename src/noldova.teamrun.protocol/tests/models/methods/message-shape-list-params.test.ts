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
import { MessageShapeListParams } from "@noldova/teamrun.protocol";

@TestClass
export class MessageShapeListParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { chatId: "c1", beforeSequence: 40, limit: 100 };

    const value = MessageShapeListParams.fromJson(json);

    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual("c1 40 100", `${value.chatId} ${value.beforeSequence} ${value.limit}`);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new MessageShapeListParams(String.empty, 0, 1), ArgumentException);
    for (const sequence of [-1, 0.5])
      Assert.throws(() => new MessageShapeListParams("c1", sequence, 1), ArgumentOutOfRangeException);
    for (const limit of [0, 1.5, 501])
      Assert.throws(() => new MessageShapeListParams("c1", 0, limit), ArgumentOutOfRangeException);
    Assert.areEqual("$.beforeSequence", Assert.throws(() => MessageShapeListParams.fromJson({ chatId: "c1", beforeSequence: null, limit: 1 }), JsonException).path);
  }
}
