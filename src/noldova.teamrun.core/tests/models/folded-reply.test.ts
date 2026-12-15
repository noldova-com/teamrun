/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FoldedReply, Resources } from "@noldova/teamrun.core";
import { DetailKind, FileChangeSummary, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { PlanReplies } from "../fixtures/plan-replies.fixture.js";

@TestClass
export class FoldedReplyTests {
  @TestMethod
  public keepsTheTextsTheNewestStepsAndTheLastDetailAndGivesTheFilesTheWholeReplyChanged(): void {
    const long = "x".repeat(Resources.foldedStepsLength);
    const reply = PlanReplies.reply("c1", 1, MessageStatus.Completed, [
      FoldedReplyTests.detail(0, DetailKind.Text, long),
      FoldedReplyTests.detail(1, DetailKind.FileChange, "a.txt", { changes: [{ path: "a.txt", kind: "add", diff: "one\ntwo\n" }] }),
      FoldedReplyTests.detail(2, DetailKind.Reasoning, "Thinking"), FoldedReplyTests.detail(3, DetailKind.Note, "Read", { tool: "Read" }),
      FoldedReplyTests.detail(4, DetailKind.Note, "Result", { toolUseId: "u1" }), new MessageDetail(5, DetailKind.Note, "Nested", null, "t", 2),
      FoldedReplyTests.detail(6, DetailKind.Note, "Waited", { source: "wake" }), FoldedReplyTests.detail(7, DetailKind.Command, long),
      FoldedReplyTests.detail(8, DetailKind.Command, "short"), FoldedReplyTests.detail(9, DetailKind.Command, long)]);

    const { message } = new FoldedReply(reply);

    Assert.areEqual("0,6,8,9", message.details.map(t => t.sequence).join(","));
    Assert.isTrue(message.hasEarlierDetails);
    Assert.areEqual("a.txt add +2 -0", message.files?.map(t => `${t.path} ${t.kind} +${String(t.additions)} -${String(t.deletions)}`).join());
  }

  @TestMethod
  public leavesAReplyOfShortStepsAsItIsAndKeepsTheFilesOneCameWith(): void {
    const short = PlanReplies.reply("c1", 1, MessageStatus.Completed,
      [FoldedReplyTests.detail(0, DetailKind.Command, "ls"), FoldedReplyTests.detail(1, DetailKind.Text, "Done.")]);
    const long = PlanReplies.reply("c1", 2, MessageStatus.Completed,
      [FoldedReplyTests.detail(0, DetailKind.Command, "x".repeat(Resources.foldedStepsLength)), FoldedReplyTests.detail(1, DetailKind.Text, "Done.")])
      .withFiles([new FileChangeSummary("b.txt", "update", 1, 1, true)]);

    Assert.areEqual(short, new FoldedReply(short).message);
    Assert.areEqual("b.txt 1", new FoldedReply(long).message.files?.map(t => `${t.path} ${String(new FoldedReply(long).message.details.length)}`).join());
  }

  private static detail(sequence: number, kind: DetailKind, text: string, payload: JsonValue = null): MessageDetail {
    return new MessageDetail(sequence, kind, text, payload, "t");
  }
}
