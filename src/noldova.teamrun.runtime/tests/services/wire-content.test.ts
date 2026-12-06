/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageListParams,
  MessagePage,
  MessagePageParams,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Provenance,
  RequestedSettings,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

@TestClass
export class WireContentTests {
  @TestMethod
  public leavesAMessageWithinTheLimitsUnchanged(): void {
    const message = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { output: "o".repeat(200_000) }, "t")]);

    const reply = WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson());

    Assert.areEqual(JSON.stringify(message.toJson()), JSON.stringify(reply));
  }

  @TestMethod
  public clipsAValueOverTheClipLengthToAPreviewAndNamesItsPath(): void {
    const output = "o".repeat(ProtocolResources.contentClipLength + 1);
    const message = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { output: ["first", output] }, "t")]);

    const clipped = Message.fromJson(WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson()));
    const detail = clipped.details[0];

    Assert.isDefined(detail);
    Assert.areEqual(JSON.stringify([{ path: "$.\"payload\".\"output\"[1]", length: output.length }]), JSON.stringify(detail.clips.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify({ output: ["first", "o".repeat(ProtocolResources.contentPreviewLength)] }), JSON.stringify(detail.payload));
    Assert.areEqual(JSON.stringify(message.details[0]?.payload), JSON.stringify(MessageDetail.fromJson(detail.clips[0]?.filled(detail.toJson(), output)).payload));
  }

  @TestMethod
  public clipsTheLargestValuesUntilAMessageFitsThePageLength(): void {
    const details = [0, 1, 2, 3, 4, 5, 6].map(t => new MessageDetail(t, DetailKind.Command, "$ run", { output: String(t).repeat(200_000 + t) }, "t"));
    const message = WireContentTests.message(1, details);

    const reply = WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson());
    const clipped = Message.fromJson(reply);

    Assert.isTrue(WireContent.lengthOf(message.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.areEqual("[5,6]", JSON.stringify(clipped.details.filter(t => t.clips.length > 0).map(t => t.sequence)));
  }

  @TestMethod
  public clipsTheDetailOfAnEventAndEveryMessageInAList(): void {
    const text = "t".repeat(ProtocolResources.contentClipLength + 1);
    const detail = new MessageDetail(0, DetailKind.Text, text, null, "t");

    const event = WireContent.eventOf({ messageId: "m1", detail: detail.toJson() });
    const list = WireContent.replyOf(MethodName.MessageList, null, [WireContentTests.message(1, [detail]).toJson(), WireContentTests.message(2, []).toJson()]);

    Assert.isTrue(WireContent.lengthOf(event) < ProtocolResources.contentPreviewLength * 2);
    Assert.isTrue(WireContent.lengthOf(list) < ProtocolResources.contentPreviewLength * 3);
    Assert.isTrue(JSON.stringify(event).includes("\"clips\":[{\"path\":\"$.\\\"text\\\"\""));
  }

  @TestMethod
  public clipsAValueUnderAKeyWithAQuoteByAnEscapedPath(): void {
    const payload = { ["a\"b"]: "q".repeat(ProtocolResources.contentClipLength + 1) };
    const message = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", payload, "t")]);

    const clipped = Message.fromJson(WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson()));
    const clip = clipped.details[0]?.clips[0];

    Assert.isDefined(clip);
    Assert.areEqual(JSON.stringify(["payload", "a\"b"]), JSON.stringify(clip.segments()));
    Assert.areEqual(JSON.stringify({ ["a\"b"]: "q".repeat(ProtocolResources.contentPreviewLength) }), JSON.stringify(clipped.details[0]?.payload));
  }

  @TestMethod
  public keepsAPreviewWholeAtASurrogatePair(): void {
    const text = `${"a".repeat(ProtocolResources.contentPreviewLength - 1)}😀${"b".repeat(ProtocolResources.contentClipLength)}`;
    const message = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Text, text, null, "t")]);

    const clipped = Message.fromJson(WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson()));

    Assert.areEqual("a".repeat(ProtocolResources.contentPreviewLength - 1), clipped.details[0]?.text);
  }

  @TestMethod
  public cutsABackwardPageAtThePageLengthFromTheNewestEnd(): void {
    const page = WireContentTests.page();

    const cut = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, null, 50).toJson(), page.toJson()));

    Assert.areEqual("[3,4]", JSON.stringify(cut.messages.map(t => t.sequence)));
    Assert.isTrue(cut.hasEarlier);
    Assert.isFalse(cut.hasLater);
    Assert.areEqual(page.count, cut.count);
  }

  @TestMethod
  public cutsAForwardPageAtThePageLengthFromTheOldestEnd(): void {
    const page = WireContentTests.page();

    const cut = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, 0, 50).toJson(), page.toJson()));

    Assert.areEqual("[1,2]", JSON.stringify(cut.messages.map(t => t.sequence)));
    Assert.isFalse(cut.hasEarlier);
    Assert.isTrue(cut.hasLater);
  }

  @TestMethod
  public cutsAListAtThePageLengthFromTheOldestEndKeepingAtLeastOneMessage(): void {
    const messages = [1, 2, 3, 4].map(t => WireContentTests.large(t).toJson());
    const big = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { lines: Array.from({ length: 300 }, () => "q".repeat(ProtocolResources.contentPreviewLength)) }, "t")]);
    const small = [1, 2, 3].map(t => WireContentTests.message(t, []).toJson());

    const cut = WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), messages);
    const one = WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), [big.toJson(), WireContentTests.message(2, []).toJson()]);

    Assert.areEqual(JSON.stringify(messages.slice(0, 2)), JSON.stringify(cut));
    Assert.areEqual(JSON.stringify([big.toJson()]), JSON.stringify(one));
    Assert.areEqual(JSON.stringify(small), JSON.stringify(WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), small)));
    Assert.isNull(WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), null));
  }

  @TestMethod
  public keepsAtLeastOneMessageAndAPageThatFits(): void {
    const big = WireContentTests.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { lines: Array.from({ length: 300 }, () => "q".repeat(ProtocolResources.contentPreviewLength)) }, "t")]);
    const first = new MessagePage([big, WireContentTests.message(2, [])], false, false, 2);
    const small = new MessagePage([1, 2, 3].map(t => WireContentTests.message(t, [])), false, false, 3);
    const forward = new MessagePageParams("c1", null, 0, 50).toJson();

    const cut = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, forward, first.toJson()));

    Assert.areEqual("[1]", JSON.stringify(cut.messages.map(t => t.sequence)));
    Assert.isTrue(cut.hasLater);
    Assert.areEqual(JSON.stringify(small.toJson()), JSON.stringify(WireContent.replyOf(MethodName.MessagePage, forward, small.toJson())));
  }

  @TestMethod
  public leavesAPageWithoutMessagesAndADetailThatIsNoObjectAsTheyAre(): void {
    const long = new MessageDetail(1, DetailKind.Text, "t".repeat(ProtocolResources.contentClipLength + 1), null, "t");
    const message = { ...WireContentTests.message(1, [long]).toJson(), details: [7, long.toJson()] };
    const params = new MessagePageParams("c1", null, null, 50).toJson();

    const reply = WireContent.replyOf(MethodName.MessageDetails, null, message);

    Assert.areEqual(JSON.stringify({ count: 0 }), JSON.stringify(WireContent.replyOf(MethodName.MessagePage, params, { count: 0 })));
    Assert.isTrue(JSON.stringify(reply).includes("\"details\":[7,{"));
    Assert.isTrue(WireContent.lengthOf(reply) < ProtocolResources.contentPreviewLength * 2);
  }

  @TestMethod
  public addsClipsToAnEventDetailThatHasNoneOrKeepsThoseItHolds(): void {
    const detail = { sequence: 0, kind: DetailKind.Text, text: "t".repeat(ProtocolResources.contentClipLength + 1) };
    const held = { path: "$.\"payload\".\"a\"", length: 300_000 };
    const clip = { path: "$.\"text\"", length: detail.text.length };

    const event = WireContent.eventOf({ messageId: "m1", detail });
    const again = WireContent.eventOf({ messageId: "m1", detail: { ...detail, clips: [held] } });

    Assert.areEqual(JSON.stringify({ messageId: "m1", detail: { ...detail, text: "t".repeat(ProtocolResources.contentPreviewLength), clips: [clip] } }),
      JSON.stringify(event));
    Assert.areEqual(JSON.stringify({ messageId: "m1", detail: { ...detail, text: "t".repeat(ProtocolResources.contentPreviewLength), clips: [held, clip] } }),
      JSON.stringify(again));
  }

  private static page(): MessagePage {
    return new MessagePage([1, 2, 3, 4].map(t => WireContentTests.large(t)), false, false, 4);
  }

  private static large(sequence: number): Message {
    return WireContentTests.message(sequence, [0, 1].map(t => new MessageDetail(t, DetailKind.Command, "$ run", { output: "o".repeat(200_000) }, "t")));
  }

  private static message(sequence: number, details: readonly MessageDetail[]): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed, details, provenance, "t", "t", "t");
  }
}
