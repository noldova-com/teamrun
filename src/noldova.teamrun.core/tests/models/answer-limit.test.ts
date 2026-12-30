/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AnswerLimit } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageStatus, SenderAutomation } from "@noldova/teamrun.protocol";

@TestClass
export class AnswerLimitTests {
  @TestMethod
  public limitsWhatComesFromOutsideOrFromAnAutomationAndNothingElse(): void {
    const automation = new SenderAutomation("a1", "fake", "ask", 1);
    const limits = [null, new MessageSender("c1", "t1", "Ada"), new MessageSender("c1", null, "Codex", true), MessageSender.fromCommandLine("c1"),
      new MessageSender("c1", "t1", "Ada", false, false, automation)].map(t => AnswerLimit.of(t));

    Assert.areEqual("false,false,true,false,false", limits.map(t => t.isOutside).join());
    Assert.areEqual("null,null,null,null,a1", limits.map(t => String(t.automation?.automationId ?? null)).join());
  }

  @TestMethod
  public equalsOnlyALimitThatAllowsTheSame(): void {
    const limitOf = (id: string, level: number): AnswerLimit => new AnswerLimit(false, new SenderAutomation(id, "fake", `m${String(level)}`, level));
    const limits = [AnswerLimit.none, AnswerLimit.outside, limitOf("a1", 1), limitOf("a1", 2), limitOf("a2", 1)];
    const same = [new AnswerLimit(false, null), new AnswerLimit(true, null), limitOf("a1", 1), limitOf("a1", 2), limitOf("a2", 1)];

    Assert.areEqual("0,1,2,3,4", limits.map(t => same.flatMap((u, index) => t.equals(u) ? [index] : []).join("+")).join());
  }

  @TestMethod
  public takesTheLowestOfSeveralAndOneLevelLessWhereItCannotTellWhichIsLower(): void {
    const of = (modeId: string, level: number | null): AnswerLimit => new AnswerLimit(false, new SenderAutomation("a1", "fake", modeId, level));
    const pairs = [[of("ask", 1), of("edit", 2)], [of("edit", 2), of("ask", 1)], [of("edit", 2), of("edit", 2)], [of("edit", 2), of("auto", 2)], [of("all", 3), of("free", 3)],
      [of("read", 0), of("plain", null)], [of("plain", null), of("ask", 1)], [AnswerLimit.none, of("ask", 1)], [AnswerLimit.outside, of("ask", 1)], [AnswerLimit.none]];

    const lowest = pairs.map(t => AnswerLimit.lowestOf(t)).map(t => `${String(t.isOutside)} ${String(t.automation?.modeId)} ${String(t.automation?.modeLevel)}`);

    Assert.areEqual(["false ask 1", "false ask 1", "false edit 2", "false null 1", "false all 3", "false read 0", "false null 0", "false ask 1", "true ask 1",
      "false undefined undefined"].join("|"), lowest.join("|"));
  }

  @TestMethod
  public staysInAMessageThatOutlivesTheRepliesItFollowsFromAndIsTheOutsideOneForAWakeThatKeptNone(): void {
    const limit = new AnswerLimit(false, new SenderAutomation("a1", "fake", "ask", 1));
    const messageOf = (payload: JsonObject): Message => new Message("m1", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Ended.", payload, "t")], null, "t", null, "t");

    const read = [limit.kept, AnswerLimit.outside.kept, { source: "chatWake" }, {}].map(t => messageOf(t));

    Assert.areEqual("true,true,true,true", [limit, AnswerLimit.outside, AnswerLimit.outside, AnswerLimit.none]
      .map((t, index) => read.slice(index, index + 1).every(u => AnswerLimit.ofMessage(u).equals(t))).join());
    Assert.areEqual("true,true,false,false", read.map(t => AnswerLimit.isKeptBy(t)).join());
    Assert.isTrue(AnswerLimit.isKeptBy(messageOf(AnswerLimit.none.kept)) && AnswerLimit.ofMessage(messageOf(AnswerLimit.none.kept)).equals(AnswerLimit.none));
  }
}
