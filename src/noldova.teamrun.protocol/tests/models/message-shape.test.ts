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
import { MessageShape } from "@noldova/teamrun.protocol";

@TestClass
export class MessageShapeTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const person = { createdAt: "2026-12-25T10:00:00.000Z", length: 40, personLineLength: 25 };
    const reply = { createdAt: null, length: 0, personLineLength: null };

    Assert.areEqual(JSON.stringify([person, reply]), JSON.stringify([person, reply].map(t => MessageShape.fromJson(t).toJson())));
    Assert.isTrue(MessageShape.fromJson(person).isPerson);
    Assert.isFalse(MessageShape.fromJson(reply).isPerson);
  }

  @TestMethod
  public rejectsInvalidLengths(): void {
    for (const length of [-1, 1.5]) {
      Assert.throws(() => new MessageShape(null, length, null), ArgumentOutOfRangeException);
      Assert.throws(() => new MessageShape(null, 1, length), ArgumentOutOfRangeException);
    }
    Assert.areEqual("$.length", Assert.throws(() => MessageShape.fromJson({ createdAt: null, length: "4", personLineLength: null }), JsonException).path);
  }
}
