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
import { MessageStatus, Work, WorkClearParams, WorkingReply, WorkList, WorkOutcome, WorkResult } from "@noldova/teamrun.protocol";

@TestClass
export class WorkTests {
  @TestMethod
  public keepsItsValuesOverTheWire(): void {
    const reply = new WorkingReply("r2", "Check the build", "It's red.", "Release it");
    const finished = new Work("m2", "", "No access", false, "2026-12-30T08:00:00.000Z", "2026-12-30T08:05:00.000Z", "c2", "r4", MessageStatus.Failed, "t2",
      ["t1", "t2"]);
    const result = new WorkResult("r4 2026", WorkOutcome.Checked, 2, "The map is drawn.", "c2", "r4", null, "2026-12-30T08:06:00.000Z", true);
    const list = new WorkList([reply], [finished], [result]);
    const params = new WorkClearParams(["r4", "r5"], ["r4 2026"]);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(WorkList.fromJson(list.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({
      replies: [{ id: "r2", asked: "Check the build", said: "It's red.", startedWith: "Release it" }],
      finished: [{
        id: "m2", text: "", answer: "No access", isFromPerson: false, startedAt: "2026-12-30T08:00:00.000Z", endedAt: "2026-12-30T08:05:00.000Z",
        chatId: "c2", replyId: "r4", status: "Failed", teammateId: "t2", teammateIds: ["t1", "t2"]
      }],
      results: [{
        id: "r4 2026", outcome: "Checked", points: 2, text: "The map is drawn.", chatId: "c2", messageId: "r4", teammateId: null,
        endedAt: "2026-12-30T08:06:00.000Z", isCommandFailed: true
      }]
    }), JSON.stringify(list.toJson()));
    Assert.areEqual(JSON.stringify({ replyIds: ["r4", "r5"], resultIds: ["r4 2026"] }), JSON.stringify(WorkClearParams.fromJson(params.toJson()).toJson()));
  }

  @TestMethod
  @TestData(" ", "s", "e", "c", "r")
  @TestData("w", " ", "e", "c", "r")
  @TestData("w", "s", " ", "c", "r")
  @TestData("w", "s", "e", " ", "r")
  @TestData("w", "s", "e", "c", " ")
  public refusesABlankIdStartEndChatOrReply(id: string, startedAt: string, endedAt: string, chatId: string, replyId: string): void {
    Assert.throws(() => new Work(id, "", "", true, startedAt, endedAt, chatId, replyId, MessageStatus.Completed, null, []), ArgumentException);
  }

  @TestMethod
  @TestData(" ", 0, "c", "e")
  @TestData("i", -1, "c", "e")
  @TestData("i", 0.5, "c", "e")
  @TestData("i", 0, " ", "e")
  @TestData("i", 0, "c", " ")
  public refusesAResultWithoutItsIdChatOrEndAndCountsItsPoints(id: string, points: number, chatId: string, endedAt: string): void {
    Assert.throws(() => new WorkResult(id, WorkOutcome.Merged, points, "", chatId, null, null, endedAt), ArgumentException);
  }

  @TestMethod
  public refusesAReplyWithoutItsId(): void {
    Assert.throws(() => new WorkingReply(" ", "Check the build", "", ""), ArgumentException);
  }

  @TestMethod
  public refusesAnUnknownStatusAndParametersWithoutTheirReplies(): void {
    const work = new Work("m1", "", "", true, "s", "e", "c1", "r1", MessageStatus.Completed, null, []).toJson();

    Assert.throws(() => WorkList.fromJson({ replies: [], finished: [{ ...work, status: "Busy" }], results: [] }), JsonException);
    Assert.throws(() => WorkList.fromJson({ replies: [], finished: [] }), JsonException);
    Assert.throws(() => WorkClearParams.fromJson({}), JsonException);
  }
}
