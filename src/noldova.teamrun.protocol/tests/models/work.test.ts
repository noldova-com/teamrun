/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { MessageStatus, Work, WorkClearParams, WorkList } from "@noldova/teamrun.protocol";

@TestClass
export class WorkTests {
  @TestMethod
  public keepsItsValuesOverTheWire(): void {
    const working = new Work("m1", "Check the build", true, "2026-12-30T09:00:00.000Z", null, "c1", "r2", MessageStatus.Running, null, ["t1"], ["r2"]);
    const finished = new Work("m2", "", false, "2026-12-30T08:00:00.000Z", "2026-12-30T08:05:00.000Z", "c2", "r4", MessageStatus.Failed, "t2", ["t1", "t2"], []);
    const list = new WorkList([working], [finished]);
    const params = new WorkClearParams(["r4", "r5"]);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(WorkList.fromJson(list.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({
      working: [{
        id: "m1", text: "Check the build", isFromPerson: true, startedAt: "2026-12-30T09:00:00.000Z", endedAt: null, chatId: "c1", replyId: "r2",
        status: "Running", teammateId: null, teammateIds: ["t1"], openReplyIds: ["r2"]
      }],
      finished: [{
        id: "m2", text: "", isFromPerson: false, startedAt: "2026-12-30T08:00:00.000Z", endedAt: "2026-12-30T08:05:00.000Z", chatId: "c2", replyId: "r4",
        status: "Failed", teammateId: "t2", teammateIds: ["t1", "t2"], openReplyIds: []
      }]
    }), JSON.stringify(list.toJson()));
    Assert.areEqual(JSON.stringify({ replyIds: ["r4", "r5"] }), JSON.stringify(WorkClearParams.fromJson(params.toJson()).toJson()));
  }

  @TestMethod
  @TestData(" ", "s", "c", "r")
  @TestData("w", " ", "c", "r")
  @TestData("w", "s", " ", "r")
  @TestData("w", "s", "c", " ")
  public refusesABlankIdStartChatOrReply(id: string, startedAt: string, chatId: string, replyId: string): void {
    Assert.throws(() => new Work(id, "", true, startedAt, null, chatId, replyId, MessageStatus.Running, null, [], []), ArgumentException);
  }

  @TestMethod
  public refusesAnUnknownStatusAndParametersWithoutTheirReplies(): void {
    const work = new Work("m1", "", true, "s", null, "c1", "r1", MessageStatus.Running, null, [], []).toJson();

    Assert.throws(() => WorkList.fromJson({ working: [{ ...work, status: "Busy" }], finished: [] }), JsonException);
    Assert.throws(() => WorkClearParams.fromJson({}), JsonException);
  }
}
