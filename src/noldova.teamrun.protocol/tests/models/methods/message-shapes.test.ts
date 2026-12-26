/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageShape, MessageShapes } from "@noldova/teamrun.protocol";

@TestClass
export class MessageShapesTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { start: 7, messages: [{ createdAt: null, length: 3, personLineLength: null }] };

    const value = MessageShapes.fromJson(json);

    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual(7, value.start);
    Assert.areEqual(3, value.messages[0]?.length);
  }

  @TestMethod
  public keepsItsOwnCopyOfTheMessages(): void {
    const messages = [new MessageShape(null, 1, null)];
    const value = new MessageShapes(0, messages);

    messages.pop();

    Assert.areEqual(1, value.messages.length);
  }

  @TestMethod
  public rejectsInvalidValues(): void {
    Assert.throws(() => new MessageShapes(-1, []), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageShapes(0.5, []), ArgumentOutOfRangeException);
    Assert.areEqual("$.start", Assert.throws(() => MessageShapes.fromJson({ start: null, messages: [] }), JsonException).path);
  }
}
