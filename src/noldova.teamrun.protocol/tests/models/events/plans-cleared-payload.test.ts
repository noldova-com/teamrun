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
import { PlansClearedPayload } from "@noldova/teamrun.protocol";

@TestClass
export class PlansClearedPayloadTests {
  private static readonly json: object = { chatId: "conv-1", clearedAt: "2026-12-05T09:00:00.000Z", messageIds: ["msg-1", "msg-4"] };

  @TestMethod
  public roundTripsThroughJsonWithTheChatTheTimeAndTheClearedReplies(): void {
    const ids = ["msg-1", "msg-4"];
    const value = new PlansClearedPayload("conv-1", "2026-12-05T09:00:00.000Z", ids);
    ids.push("msg-9");

    Assert.areEqual(JSON.stringify(PlansClearedPayloadTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual(JSON.stringify(value.toJson()), JSON.stringify(PlansClearedPayload.fromJson(PlansClearedPayloadTests.json).toJson()));
    Assert.areEqual(0, new PlansClearedPayload("conv-1", "2026-12-05T09:00:00.000Z", []).messageIds.length);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new PlansClearedPayload(String.empty, "2026-12-05T09:00:00.000Z", []), ArgumentException);
    Assert.throws(() => new PlansClearedPayload("conv-1", " ", []), ArgumentException);
    Assert.throws(() => new PlansClearedPayload("conv-1", "2026-12-05T09:00:00.000Z", ["msg-1", " "]), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const time = Assert.throws(() => PlansClearedPayload.fromJson({ ...PlansClearedPayloadTests.json, clearedAt: 7 }), JsonException);
    const ids = Assert.throws(() => PlansClearedPayload.fromJson({ ...PlansClearedPayloadTests.json, messageIds: "msg-1" }), JsonException);

    Assert.areEqual("$.clearedAt,$.messageIds", [time.path, ids.path].join(","));
  }
}
