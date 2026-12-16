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
import { MessageIdsParams } from "@noldova/teamrun.protocol";

@TestClass
export class MessageIdsParamsTests {
  private static readonly json: object = { messageIds: ["msg-2", "msg-3"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = MessageIdsParams.fromJson(MessageIdsParamsTests.json);

    Assert.areEqual(JSON.stringify(MessageIdsParamsTests.json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new MessageIdsParams(["msg-2", String.empty]), ArgumentException);
  }

  @TestMethod
  public keepsItsIdsWhenTheGivenListChanges(): void {
    const ids = ["msg-2"];
    const value = new MessageIdsParams(ids);
    ids.push("msg-3");

    Assert.areEqual("msg-2", value.messageIds.join(","));
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const exception = Assert.throws(() => MessageIdsParams.fromJson({ ...MessageIdsParamsTests.json, messageIds: ["msg-2", 3] }), JsonException);

    Assert.areEqual("$.messageIds.1", exception.path);
  }
}
