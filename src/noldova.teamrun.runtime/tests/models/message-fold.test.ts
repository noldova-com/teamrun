/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, MessageDetail, MessagePage, MessagePageParams, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

import { WireItems } from "../fixtures/wire-items.fixture.js";

@TestClass
export class MessageFoldTests {
  @TestMethod
  public keepsEveryMessageOfAPageWhoseShortStepsDontFitWithItsTextsAndNewestStepsAndSaysEarlierOnesAreLeft(): void {
    const steps = (count: number): MessageDetail[] => [new MessageDetail(0, DetailKind.Text, "First I look.", null, "t"),
      new MessageDetail(1, DetailKind.Reasoning, "h".repeat(9_000), null, "t"),
      new MessageDetail(2, DetailKind.FileChange, "a.txt", { diff: "d".repeat(9_000) }, "t"),
      new MessageDetail(3, DetailKind.Note, "n".repeat(9_000), null, "t", 2),
      ...Array.from({ length: count }, (_, index) => new MessageDetail(4 + index, DetailKind.Command, "npm test", { output: "o".repeat(250) }, "t")),
      new MessageDetail(4 + count, DetailKind.Text, "Done.", null, "t")];
    const page = new MessagePage(Array.from({ length: 50 }, (_, index) => WireItems.message(index,
      index % 2 === 1 && index > 1 ? steps(160) : [new MessageDetail(0, DetailKind.Text, "Question?", null, "t")])), false, false, 50);
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const reply = WireContent.replyOf(MethodName.MessagePage, asked, page.toJson());
    const folded = MessagePage.fromJson(reply);
    const large = folded.messages.filter(t => t.sequence % 2 === 1 && t.sequence > 1);
    const kept = MessageFoldTests.at(large, 0).details;

    Assert.areEqual("50 false", `${String(folded.messages.length)} ${String(folded.hasEarlier)}`);
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.isTrue(large.length === 24 && large.every(t => t.hasEarlierDetails && t.details.length > 50 && t.details.length < 164));
    Assert.isTrue(folded.messages.filter(t => !large.includes(t)).every(t => !t.hasEarlierDetails && t.details.length === 1));
    Assert.areEqual("First I look.,Done.", kept.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(","));
    Assert.areEqual(Array.from({ length: kept.length - 1 }, (_, index) => 166 - kept.length + index).join(","),
      kept.slice(1).map(t => t.sequence).join(","));
  }

  @TestMethod
  public passesWhatIsNoMessageOrNoWholeStepThroughAPageItFolds(): void {
    const large = WireItems.message(0, Array.from({ length: 14_000 }, (_, index) =>
      new MessageDetail(index, DetailKind.Command, "npm test", null, "t"))).toJson();
    const odd = { ...large, details: ["no step", { kind: DetailKind.Command }] };
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const reply = WireContent.replyOf(MethodName.MessagePage, asked, { messages: [7, { details: 7 }, odd, large], hasEarlier: false });
    const messages = WireItems.fieldOf(reply, "messages");

    Assert.areEqual(JSON.stringify([7, { details: 7 }, odd]), JSON.stringify(Array.isArray(messages) ? messages.slice(0, 3) : null));
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength && Array.isArray(messages) && messages.length === 4);
  }

  @TestMethod
  public bringsAWholePageOfLargeFileChangesWithTheirTextsAndEachReplysCounts(): void {
    const diff = `@@ -1,900 +1,900 @@\n${"+a changed line of a file that a reply edited\n".repeat(900)}`;
    const page = new MessagePage(Array.from({ length: 50 }, (_, index) => WireItems.message(index, index % 2 === 0
      ? [new MessageDetail(0, DetailKind.Text, "Question?", null, "t")]
      : [new MessageDetail(0, DetailKind.FileChange, "a.txt", { changes: [{ path: "a.txt", kind: "update", diff }] }, "t"),
        new MessageDetail(1, DetailKind.Text, "Done.", null, "t")])), false, false, 50);

    const reply = WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, null, 50, true).toJson(), page.toJson());
    const folded = MessagePage.fromJson(reply);

    Assert.isTrue(WireContent.lengthOf(page.toJson()) > ProtocolResources.messagePageLength
      && WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.areEqual("50 false", `${String(folded.messages.length)} ${String(folded.hasEarlier)}`);
    Assert.isTrue(folded.messages.every(t => !t.hasEarlierDetails && t.details.some(u => u.kind === DetailKind.Text)));
    Assert.areEqual(Array.from({ length: 25 }, () => "a.txt +900").join(","),
      folded.messages.flatMap(t => (t.files ?? []).map(u => `${u.path} +${String(u.additions)}`)).join(","));
  }

  private static at<T>(items: readonly T[], index: number): T {
    const item = items[index];
    Assert.isDefined(item);
    return item;
  }
}
