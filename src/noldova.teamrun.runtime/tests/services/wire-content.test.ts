/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  ContentClip,
  DetailKind,
  FileChangeReader,
  MessageDelivery,
  MessageSendParams,
  WaitingMessage,
  Message,
  MessageDetail,
  MessageContentReadParams,
  MessageDetailsPageParams,
  MessageListParams,
  MessagePage,
  MessagePageParams,
  MethodName,
  ReplyPage,
  ReplySummary,
  RequestedSettings,
  Resources as ProtocolResources,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

import { WireItems } from "../fixtures/wire-items.fixture.js";

@TestClass
export class WireContentTests {
  @TestMethod
  public leavesAMessageWithinTheLimitsUnchanged(): void {
    const message = WireItems.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { output: "o".repeat(200_000) }, "t")]);

    const reply = WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson());

    Assert.areEqual(JSON.stringify(message.toJson()), JSON.stringify(reply));
  }

  @TestMethod
  public clipsAValueOverTheClipLengthToAPreviewAndNamesItsPath(): void {
    const output = "o".repeat(ProtocolResources.contentClipLength + 1);
    const message = WireItems.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", { output: ["first", output] }, "t")]);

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
    const message = WireItems.message(1, details);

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
    const list = WireContent.replyOf(MethodName.MessageList, null, [WireItems.message(1, [detail]).toJson(), WireItems.message(2, []).toJson()]);

    Assert.isTrue(WireContent.lengthOf(event) < ProtocolResources.contentPreviewLength * 2);
    Assert.isTrue(WireContent.lengthOf(list) < ProtocolResources.contentPreviewLength * 3);
    Assert.isTrue(JSON.stringify(event).includes("\"clips\":[{\"path\":\"$.\\\"text\\\"\""));
  }

  @TestMethod
  public clipsAValueUnderAKeyWithAQuoteByAnEscapedPath(): void {
    const payload = { ["a\"b"]: "q".repeat(ProtocolResources.contentClipLength + 1) };
    const message = WireItems.message(1, [new MessageDetail(0, DetailKind.Command, "$ run", payload, "t")]);

    const clipped = Message.fromJson(WireContent.replyOf(MethodName.MessageDetails, { messageId: message.id }, message.toJson()));
    const clip = clipped.details[0]?.clips[0];

    Assert.isDefined(clip);
    Assert.areEqual(JSON.stringify(["payload", "a\"b"]), JSON.stringify(clip.segments()));
    Assert.areEqual(JSON.stringify({ ["a\"b"]: "q".repeat(ProtocolResources.contentPreviewLength) }), JSON.stringify(clipped.details[0]?.payload));
  }

  @TestMethod
  public keepsAPreviewWholeAtASurrogatePair(): void {
    const text = `${"a".repeat(ProtocolResources.contentPreviewLength - 1)}😀${"b".repeat(ProtocolResources.contentClipLength)}`;
    const message = WireItems.message(1, [new MessageDetail(0, DetailKind.Text, text, null, "t")]);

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
    const big = WireItems.message(1, [new MessageDetail(0, DetailKind.Command, "$ run",
      { lines: Array.from({ length: 300 }, () => "q".repeat(ProtocolResources.contentPreviewLength)) }, "t")]);
    const small = [1, 2, 3].map(t => WireItems.message(t, []).toJson());

    const cut = WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), messages);
    const one = WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), [big.toJson(), WireItems.message(2, []).toJson()]);

    Assert.areEqual(JSON.stringify(messages.slice(0, 2)), JSON.stringify(cut));
    Assert.isTrue(Array.isArray(one) && one.length === 1 && WireContent.lengthOf(one) <= ProtocolResources.messagePageLength);
    Assert.areEqual(big.id, Message.fromJson(Array.isArray(one) ? one[0] : null).id);
    Assert.areEqual(JSON.stringify(small), JSON.stringify(WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), small)));
    Assert.isNull(WireContent.replyOf(MethodName.MessageList, new MessageListParams("c1", null).toJson(), null));
  }

  @TestMethod
  public keepsAtLeastOneMessageAndAPageThatFits(): void {
    const big = WireItems.message(1, [new MessageDetail(0, DetailKind.Command, "$ run",
      { lines: Array.from({ length: 300 }, () => "q".repeat(ProtocolResources.contentPreviewLength)) }, "t")]);
    const first = new MessagePage([big, WireItems.message(2, [])], false, false, 2);
    const small = new MessagePage([1, 2, 3].map(t => WireItems.message(t, [])), false, false, 3);
    const forward = new MessagePageParams("c1", null, 0, 50).toJson();

    const cut = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, forward, first.toJson()));

    Assert.areEqual("[1]", JSON.stringify(cut.messages.map(t => t.sequence)));
    Assert.isTrue(cut.hasLater);
    Assert.areEqual(JSON.stringify(small.toJson()), JSON.stringify(WireContent.replyOf(MethodName.MessagePage, forward, small.toJson())));
  }

  @TestMethod
  public shortensTheLongStringsOfAPagesStepsUntilItFitsWhenAskedAndLeavesTextsTitlesCommandsAndTeamRunsOwnToolsWhole(): void {
    const page = new MessagePage(Array.from({ length: 20 }, (_, index) => WireContentTests.stepped(index)), false, false, 20);
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const shortened = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, asked, page.toJson()));
    const plain = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, null, 50).toJson(), page.toJson()));
    const [before, after] = [WireContentTests.at(page.messages, 0).details, WireContentTests.at(shortened.messages, 0).details];
    const payloadOf = (detail: MessageDetail, field: string): string => String(WireItems.fieldOf(WireItems.fieldOf(detail.toJson(), "payload"), field));
    const clipsOf = (detail: MessageDetail): string => detail.clips.map(t => `${t.path}:${String(t.length)}`).join(" ");

    Assert.isTrue(WireContent.lengthOf(page.toJson()) > ProtocolResources.messagePageLength);
    Assert.areEqual("20 false", `${String(shortened.messages.length)} ${String(shortened.hasEarlier)}`);
    Assert.isTrue(plain.messages.length < 20 && plain.hasEarlier);
    const [text, output] = [ContentClip.pathOf(["text"]), ContentClip.pathOf(["payload", "output"])];
    const expected = [`${text}:6009 ${output}:6000`, "", `${text}:6000 ${output}:5000`, "", "", "", "", `${text}:4501`];
    Assert.areEqual(expected.join("|"), after.map(t => clipsOf(t)).join("|"));
    const [first, read, ownCommand] = [WireContentTests.at(after, 0), WireContentTests.at(after, 2), WireContentTests.at(after, 7)];
    Assert.areEqual("1024 1024 5000 5000 1024 1500", [first.text.length, payloadOf(first, "output").length, payloadOf(first, "command").length,
      payloadOf(first, "title").length, read.text.length, ownCommand.text.length].join(" "));
    Assert.areEqual(JSON.stringify([1, 3, 4, 5, 6].map(t => WireContentTests.at(before, t).toJson())),
      JSON.stringify([1, 3, 4, 5, 6].map(t => WireContentTests.at(after, t).toJson())));
    const whole = WireContentTests.at(before, 0).text;
    Assert.areEqual(whole, MessageDetail.fromJson(WireContentTests.at(first.clips, 0).filled(first.toJson(), whole)).text);
  }

  @TestMethod
  public letsThePageThatFillsAViewHoldMoreTextsAndShortensItsSteps(): void {
    const texts = Array.from({ length: 10 }, (_, index) => new MessageDetail(index, DetailKind.Text, "w".repeat(4_000), null, "t"));
    const steps = Array.from({ length: 10 }, (_, index) => new MessageDetail(index + 10, DetailKind.Command, "npm test", { output: "o".repeat(4_000) }, "t"));
    const pageOf = (length: number): MessagePage => new MessagePage(Array.from({ length }, (_, index) => WireItems.message(index, [...texts, ...steps])), false, false, length);
    const read = (page: MessagePage, params: MessagePageParams): MessagePage =>
      MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, params.toJson(), page.toJson()));
    const asked = new MessagePageParams("c1", null, null, 950, false, true);

    const [filled, cut] = [read(pageOf(40), asked), read(pageOf(150), asked)];
    const plain = read(pageOf(40), new MessagePageParams("c1", null, null, 50, true));

    Assert.areEqual("40 false", `${String(filled.messages.length)} ${String(filled.hasEarlier)}`);
    Assert.isTrue(filled.messages.some(t => t.details.some(u => u.isPartial) || t.hasEarlierDetails));
    Assert.isTrue(filled.messages.every(t => t.details.filter(u => u.kind === DetailKind.Text).length === texts.length));
    Assert.isTrue(plain.messages.length < 40 && plain.hasEarlier);
    Assert.isTrue(cut.messages.length > 40 && cut.messages.length < 150 && cut.hasEarlier);
  }

  @TestMethod
  public shortensStepsNoFurtherThanAPageNeedsAndLeavesAPageThatFitsAsItIs(): void {
    const small = new MessagePage([WireContentTests.stepped(0)], false, false, 1);
    const many = new MessagePage(Array.from({ length: 10 }, (_, index) => WireItems.message(index, Array.from({ length: 200 }, (_, step) =>
      new MessageDetail(step, DetailKind.Command, "$ run", { output: "o".repeat(1_000) }, "t")))), false, false, 10);
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const kept = WireContent.replyOf(MethodName.MessagePage, asked, small.toJson());
    const shortened = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, asked, many.toJson()));
    const outputs = new Set(shortened.messages.flatMap(t => t.details.map(u =>
      String(WireItems.fieldOf(WireItems.fieldOf(u.toJson(), "payload"), "output")).length)));

    Assert.areEqual(JSON.stringify(small.toJson()), JSON.stringify(kept));
    Assert.areEqual(`10 ${String(ProtocolResources.contentShortPreviewLength)}`, `${String(shortened.messages.length)} ${[...outputs].join(",")}`);
  }

  @TestMethod
  public cutsAReplyPanelPageFromTheEndItReadsAndSaysMoreFollow(): void {
    const page = new ReplyPage(Array.from({ length: 50 }, (_, index) => new ReplySummary(WireContentTests.large(50 - index), [])), false, false);
    const small = new ReplyPage([new ReplySummary(WireItems.message(1, []), [])], false, false);
    const backward = new MessagePageParams("c1", null, null, 50).toJson();
    const forward = new MessagePageParams("c1", null, 0, 50).toJson();

    const earlier = WireContent.replyOf(MethodName.MessageActivityPage, backward, page.toJson());
    const later = WireContent.replyOf(MethodName.MessageSubAgentsPage, forward, page.toJson());
    const newest = ReplyPage.fromJson(earlier);
    const oldest = ReplyPage.fromJson(later);

    Assert.isTrue(WireContent.lengthOf(page.toJson()) > ProtocolResources.frameLength);
    Assert.isTrue(WireContent.lengthOf(earlier) <= ProtocolResources.messagePageLength);
    Assert.areEqual("[50,49] true false", `${JSON.stringify(newest.replies.map(t => t.preview.sequence))} ${String(newest.hasEarlier)} ${String(newest.hasLater)}`);
    Assert.areEqual("[2,1] false true", `${JSON.stringify(oldest.replies.map(t => t.preview.sequence))} ${String(oldest.hasEarlier)} ${String(oldest.hasLater)}`);
    Assert.areEqual(JSON.stringify(earlier), JSON.stringify(WireContent.replyOf(MethodName.MessageChangesPage, backward, page.toJson())));
    Assert.areEqual(JSON.stringify(earlier), JSON.stringify(WireContent.replyOf(MethodName.MessagePlanPage, backward, page.toJson())));
    Assert.areEqual(JSON.stringify(small.toJson()), JSON.stringify(WireContent.replyOf(MethodName.MessageActivityPage, backward, small.toJson())));
  }

  @TestMethod
  public cutsAWaitingListOfManyShortMessagesAtThePageLengthAndSaysMoreFollow(): void {
    const listed = new WaitingMessagesPayload("c1", Array.from({ length: 5_000 }, (_, index) => WireContentTests.waiting(`w${String(index)}`,
      "s".repeat(ProtocolResources.contentPreviewLength))));

    const event = WireContent.eventOf(listed.toJson());
    const reply = WireContent.replyOf(MethodName.WaitingMessageList, null, listed.toJson());
    const cut = WaitingMessagesPayload.fromJson(event);

    Assert.isTrue(WireContent.lengthOf(listed.toJson()) > ProtocolResources.frameLength);
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(cut.hasLater && cut.messages.length > 0);
    Assert.areEqual(JSON.stringify(listed.messages.slice(0, cut.messages.length).map(t => t.toJson())), JSON.stringify(cut.messages.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify(event), JSON.stringify(reply));
  }

  @TestMethod
  public leavesAPageWithoutMessagesAndADetailThatIsNoObjectAsTheyAre(): void {
    const long = new MessageDetail(1, DetailKind.Text, "t".repeat(ProtocolResources.contentClipLength + 1), null, "t");
    const message = { ...WireItems.message(1, [long]).toJson(), details: [7, long.toJson()] };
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

  @TestMethod
  public cutsAMessageOfManySmallStringsByItsDetailsToItsLatestSoItsEarlierStepsReadBack(): void {
    const details = Array.from({ length: 5_000 }, (_, index) => new MessageDetail(index, DetailKind.Command, "$ run", { output: "s".repeat(3_500) }, "t"));
    const message = WireItems.message(1, details);

    const reply = WireContent.replyOf(MethodName.MessageDetailsPage, { messageId: message.id, beforeSequence: null }, message.toJson());
    const cut = Message.fromJson(reply);

    Assert.isTrue(WireContent.lengthOf(message.toJson()) > ProtocolResources.frameLength);
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    const first = details.length - cut.details.length;
    Assert.isTrue(cut.hasEarlierDetails);
    Assert.isTrue(cut.details.length > 200);
    Assert.areEqual(JSON.stringify(cut.details.map((_, index) => first + index)), JSON.stringify(cut.details.map(t => t.sequence)));
    Assert.areEqual(JSON.stringify(details.slice(first).map(t => t.toJson())), JSON.stringify(cut.details.map(t => t.toJson())));
  }

  @TestMethod
  public cutsEveryOpenReplyToItsShareOfThePageLengthKeepingThemAll(): void {
    const open = Array.from({ length: 20 }, (_, index) => WireItems.message(index, Array.from({ length: 300 }, (__, detail) =>
      new MessageDetail(detail, DetailKind.Command, "$ run", { output: "o".repeat(3_500) }, "t"))));
    const small = [WireItems.message(1, [])];

    const reply = WireContent.replyOf(MethodName.MessageListOpen, null, open.map(t => t.toJson()));
    const cut = Array.isArray(reply) ? reply.map(t => Message.fromJson(t)) : [];

    Assert.isTrue(WireContent.lengthOf(open.map(t => t.toJson())) > ProtocolResources.frameLength);
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify(open.map(t => t.id)), JSON.stringify(cut.map(t => t.id)));
    Assert.isTrue(cut.every(t => t.hasEarlierDetails && t.details.length > 0 && t.details.length < 300));
    Assert.isTrue(cut.every(t => t.details.at(-1)?.sequence === 299));
    Assert.areEqual(JSON.stringify(small.map(t => t.toJson())), JSON.stringify(WireContent.replyOf(MethodName.MessageListOpen, null, small.map(t => t.toJson()))));
    Assert.areEqual("[7,{\"details\":7}]", JSON.stringify(WireContent.replyOf(MethodName.MessageListOpen, null, [7, { details: 7 }])));
  }

  @TestMethod
  public clipsEveryLongStringOfAnApprovalToItsPreviewAndNamesItsPath(): void {
    const content = "w".repeat(ProtocolResources.frameLength + 1);
    const approval = WireItems.approval({ file_path: "a.txt", content, edits: ["e".repeat(ProtocolResources.contentPreviewLength + 1), "short"] });
    const small = WireItems.approval({ file_path: "a.txt", content: "c".repeat(ProtocolResources.contentPreviewLength) });

    const event = WireContent.eventOf(approval.toJson());
    const listed = WireContent.replyOf(MethodName.ApprovalListPending, null, [approval.toJson(), small.toJson()]);

    Assert.isTrue(WireContent.lengthOf(event) < ProtocolResources.contentPreviewLength * 4);
    Assert.areEqual(JSON.stringify({ file_path: "a.txt", content: "w".repeat(ProtocolResources.contentPreviewLength),
      edits: ["e".repeat(ProtocolResources.contentPreviewLength), "short"] }), JSON.stringify(Approval.fromJson(event).payload));
    const clips = JSON.stringify([{ path: "$.\"payload\".\"content\"", length: content.length },
      { path: "$.\"payload\".\"edits\"[0]", length: ProtocolResources.contentPreviewLength + 1 }]);
    Assert.isTrue(JSON.stringify(event).includes(`"clips":${clips}`));
    Assert.areEqual(JSON.stringify([event, small.toJson()]), JSON.stringify(listed));
  }

  @TestMethod
  public clipsAWaitingMessagesTextLikeADetailsAndItsListToThePageLength(): void {
    const huge = WireContentTests.waiting("w1", "h".repeat(ProtocolResources.frameLength + 1));
    const listed = new WaitingMessagesPayload("c1", Array.from({ length: 8 }, (_, index) => WireContentTests.waiting(`w${index}`, String(index).repeat(200_000 + index))));
    const small = new WaitingMessagesPayload("c1", [WireContentTests.waiting("w1", "hello")]);

    const one = WaitingMessage.fromJson(WireContent.replyOf(MethodName.WaitingMessageAdd, null, huge.toJson()));
    const event = WireContent.eventOf(listed.toJson());
    const clipped = WaitingMessagesPayload.fromJson(event).messages;

    Assert.areEqual("h".repeat(ProtocolResources.contentPreviewLength), one.message.text);
    Assert.areEqual(JSON.stringify([{ path: "$.\"message\".\"text\"", length: ProtocolResources.frameLength + 1 }]), JSON.stringify(one.clips.map(t => t.toJson())));
    Assert.isTrue(WireContent.lengthOf(listed.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual("[5,6,7]", JSON.stringify(clipped.flatMap((t, index) => t.clips.length > 0 ? [index] : [])));
    Assert.areEqual(JSON.stringify(small.toJson()), JSON.stringify(WireContent.eventOf(small.toJson())));
  }

  @TestMethod
  public previewsTheLargestSmallStringsOfOneDetailShorterUntilItFitsAndNamesEachOnce(): void {
    const lines = Array.from({ length: 400 }, (_, index) => `${String(index).padStart(3, "0")}${"l".repeat(3_497)}`);
    const big = "b".repeat(5_000);
    const detail = new MessageDetail(0, DetailKind.Command, "$ run", { big, lines }, "t");
    const message = WireItems.message(1, [detail]);

    const reply = WireContent.replyOf(MethodName.MessageDetailsPage, { messageId: message.id, beforeSequence: null }, message.toJson());
    const event = WireContent.eventOf({ messageId: message.id, detail: detail.toJson() });
    const clipped = Message.fromJson(reply).details[0];
    const evented = MessageDetail.fromJson(WireItems.fieldOf(event, "detail"));

    Assert.isTrue(WireContent.lengthOf(message.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.isFalse(Message.fromJson(reply).hasEarlierDetails);
    Assert.isDefined(clipped);
    Assert.areEqual(1, clipped.clips.filter(t => t.path === "$.\"payload\".\"big\"").length);
    Assert.areEqual(5_000, clipped.clips.find(t => t.path === "$.\"payload\".\"big\"")?.length);
    Assert.isTrue(JSON.stringify(clipped.payload).includes(`"big":"${"b".repeat(ProtocolResources.contentShortPreviewLength)}"`));
    const shortened = clipped.clips.filter(t => t.path.startsWith("$.\"payload\".\"lines\""));
    Assert.isTrue(shortened.length > 0 && shortened.length < 400);
    Assert.isTrue(shortened.every(t => t.length === 3_500));
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(evented.clips.length > 1);
  }

  @TestMethod
  public cutsTheArraysOfAPayloadOfTinyFieldsFromTheEndAndNamesThem(): void {
    const tiny = { cells: Array.from({ length: 200_000 }, (_, index) => index), labels: ["a", "b"] };
    const approval = WireItems.approval(tiny);

    const event = WireContent.eventOf(approval.toJson());
    const payload = Approval.fromJson(event).payload;

    Assert.isTrue(WireContent.lengthOf(approval.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: "$.\"payload\".\"cells\"", length: 200_000 }]),
      JSON.stringify(WireItems.fieldOf(event, "cuts")));
    const cells = WireItems.fieldOf(payload, "cells");
    Assert.isTrue(Array.isArray(cells) && cells.length < 200_000 && JSON.stringify(WireItems.fieldOf(payload, "labels")) === "[\"a\",\"b\"]");
  }

  @TestMethod
  public cutsTheFieldsOfAPayloadOfTinyFieldsWithNoArraysFromTheEndAndNamesThem(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const approval = WireItems.approval(keys);

    const event = WireContent.eventOf(approval.toJson());
    const payload = Approval.fromJson(event).payload;
    const kept = WireItems.isObject(payload) ? Object.keys(payload) : [];

    Assert.isTrue(WireContent.lengthOf(approval.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: "$.\"payload\"", length: 100_000 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.isTrue(kept.length > 0 && kept.length < 100_000);
    Assert.areEqual(JSON.stringify(Object.keys(keys).slice(0, kept.length)), JSON.stringify(kept));
  }

  @TestMethod
  public cutsAPayloadsArraysBeforeItsFieldsWhenBothAreTooLong(): void {
    const both = { cells: Array.from({ length: 200_000 }, (_, index) => index),
      ...Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index])) };

    const event = WireContent.eventOf(WireItems.approval(both).toJson());

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: "$.\"payload\".\"cells\"", length: 200_000 }, { path: "$.\"payload\"", length: 100_001 }]),
      JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.areEqual("[]", JSON.stringify(WireItems.fieldOf(Approval.fromJson(event).payload, "cells")));
  }

  @TestMethod
  public clipsTheLongStringsOfACutRangeAndNamesThemByTheirPathInTheDetail(): void {
    const long = "x".repeat(300_000);
    const params = new MessageContentReadParams("m1", 2, "$.\"payload\".\"cells\"", 10).toJson();
    const fields = new MessageContentReadParams("m1", 2, "$.\"payload\"", 0).toJson();
    const many = Object.fromEntries(Array.from({ length: 6 }, (_, index) => [`k${String(index)}`, String(index).repeat(200_000)]));

    const range = WireContent.replyOf(MethodName.MessageCutRead, params, { value: [1, long, { output: long }], next: 13, isEnd: true });
    const object = WireContent.replyOf(MethodName.MessageCutRead, fields, { value: many, next: 6, isEnd: false });
    const small = { value: { a: "short" }, next: 1, isEnd: true };

    Assert.areEqual(JSON.stringify([{ path: "$.\"payload\".\"cells\"[11]", length: 300_000 }, { path: "$.\"payload\".\"cells\"[12].\"output\"", length: 300_000 }]),
      JSON.stringify(WireItems.fieldOf(range, "clips")));
    Assert.areEqual(JSON.stringify([1, long.slice(0, ProtocolResources.contentPreviewLength), { output: long.slice(0, ProtocolResources.contentPreviewLength) }]),
      JSON.stringify(WireItems.fieldOf(range, "value")));
    Assert.isTrue(WireContent.lengthOf(object) <= ProtocolResources.messagePageLength);
    Assert.isTrue(JSON.stringify(WireItems.fieldOf(object, "clips")).startsWith("[{\"path\":\"$.\\\"payload\\\".\\\"k"));
    Assert.areEqual(JSON.stringify(small), JSON.stringify(WireContent.replyOf(MethodName.MessageCutRead, fields, small)));
    Assert.areEqual(JSON.stringify({ value: "x", next: 1, isEnd: true }), JSON.stringify(WireContent.replyOf(MethodName.MessageCutRead, fields, { value: "x", next: 1, isEnd: true })));
    Assert.isNull(WireContent.replyOf(MethodName.MessageCutRead, fields, null));
  }

  @TestMethod
  public cutsTheFieldsOfTheObjectInsideAPayloadThatHoldsTheExcess(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));

    const event = WireContent.eventOf(WireItems.approval({ input: keys, note: "n" }).toJson());
    const payload = Approval.fromJson(event).payload;
    const input = WireItems.fieldOf(payload, "input");
    const kept = !Object.isUndefined(input) && WireItems.isObject(input) ? Object.keys(input).length : 0;

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "input"]), length: 100_000 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.isTrue(kept > 0 && kept < 100_000);
    Assert.areEqual("\"n\"", JSON.stringify(WireItems.fieldOf(payload, "note")));
  }

  @TestMethod
  public cutsTheArrayInsideAnArrayThatHoldsTheExcess(): void {
    const rows = [Array.from({ length: 200_000 }, (_, index) => index), [1, 2]];

    const event = WireContent.eventOf(WireItems.approval({ rows }).toJson());
    const kept = WireItems.fieldOf(Approval.fromJson(event).payload, "rows");
    const first = Array.isArray(kept) ? kept[0] : null;

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "rows", 0]), length: 200_000 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.isTrue(Array.isArray(kept) && kept.length === 2 && Array.isArray(first) && first.length > 0 && first.length < 200_000);
    Assert.areEqual("[1,2]", JSON.stringify(Array.isArray(kept) ? kept[1] : null));
  }

  @TestMethod
  public cutsTheShortestArrayThatHoldsTheExcessAndLeavesTheLongerWhole(): void {
    const long = Array.from({ length: 150_000 }, (_, index) => index);
    const short = Array.from({ length: 40_000 }, (_, index) => index);

    const event = WireContent.eventOf(WireItems.approval({ long, short }).toJson());
    const payload = Approval.fromJson(event).payload;
    const kept = WireItems.fieldOf(payload, "short");

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "short"]), length: 40_000 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.areEqual(JSON.stringify(long), JSON.stringify(WireItems.fieldOf(payload, "long")));
    Assert.isTrue(Array.isArray(kept) && kept.length > 0 && kept.length < 40_000);
  }

  @TestMethod
  public cutsTheLongestArraysFirstWhileNoneHoldsTheExcess(): void {
    const numbers = (count: number): number[] => Array.from({ length: count }, (_, index) => index);
    const payload = { a: numbers(90_000), b: numbers(120_000), c: numbers(100_000), d: numbers(100_000) };

    const event = WireContent.eventOf(WireItems.approval(payload).toJson());
    const cut = Approval.fromJson(event).payload;
    const kept = WireItems.fieldOf(cut, "a");

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "b"]), length: 120_000 }, { path: ContentClip.pathOf(["payload", "c"]), length: 100_000 },
      { path: ContentClip.pathOf(["payload", "a"]), length: 90_000 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.areEqual("[[],[]]", JSON.stringify([WireItems.fieldOf(cut, "b"), WireItems.fieldOf(cut, "c")]));
    Assert.areEqual(JSON.stringify(payload.d), JSON.stringify(WireItems.fieldOf(cut, "d")));
    Assert.isTrue(Array.isArray(kept) && kept.length > 0 && kept.length < 90_000);
  }

  @TestMethod
  public cutsTheContainerAboveAnArrayWhoseCutWouldAddMoreThanItFrees(): void {
    const key = "k".repeat(ProtocolResources.messagePageLength);
    const approval = WireItems.approval({ [key]: [1, 2] });

    const event = WireContent.eventOf(approval.toJson());

    Assert.isTrue(WireContent.lengthOf(approval.toJson()) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 1 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.areEqual("{}", JSON.stringify(Approval.fromJson(event).payload));
  }

  @TestMethod
  public dropsTheCutsInsideWhatALaterCutRemovesSoAPathLongerThanThePageFits(): void {
    const approval = WireItems.approval({ ["k".repeat(1_100_000)]: Array.from({ length: 300_000 }, (_, index) => index) });

    const event = WireContent.eventOf(approval.toJson());

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 1 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.areEqual("{}", JSON.stringify(Approval.fromJson(event).payload));
  }

  @TestMethod
  public fitsNestedAndSiblingLongKeysAndNamesOnlyCutsThatAreStillThere(): void {
    const numbers = Array.from({ length: 300_000 }, (_, index) => index);
    const nested = { ["a".repeat(550_000)]: { ["b".repeat(550_000)]: numbers } };
    const siblings = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`${String(index)}${"k".repeat(500_000)}`, numbers.slice(0, 1_000)]));

    for (const payload of [nested, siblings]) {
      const event = WireContent.eventOf(WireItems.approval(payload).toJson());
      const cuts = WireItems.fieldOf(event, "cuts");

      Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
      Assert.isTrue(Array.isArray(cuts) && cuts.length > 0 && cuts.every(t => WireItems.isAt(event, ContentClip.fromJson(t).segments())));
    }
  }

  @TestMethod
  public dropsTheClipsInsideWhatACutRemoves(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const approval = WireItems.approval({ ...keys, last: { first: "x".repeat(10_000), second: "y".repeat(10_000) } });

    const event = WireContent.eventOf(approval.toJson());
    const payload = Approval.fromJson(event).payload;

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 100_001 }]), JSON.stringify(WireItems.fieldOf(event, "cuts")));
    Assert.isTrue(Object.isUndefined(WireItems.fieldOf(payload, "last")));
    Assert.areEqual("[]", JSON.stringify(WireItems.fieldOf(event, "clips")));
  }

  @TestMethod
  public cutsThePayloadWholeWhenTheFinerCutsLeaveTheItemOverThePage(): void {
    const options = Array.from({ length: 20_000 }, (_, index) => new ApprovalOption(`o${String(index)}`, "Allow", ApprovalOutcome.Approved, ApprovalScope.Once));
    const of = (payload: JsonValue): JsonObject => new Approval("a1", "m1", ApprovalKind.FileChange, "Write", "Write a.txt", payload, options,
      ApprovalStatus.Pending, null, "t", null).toJson();
    const cells = Array.from({ length: 10_000 }, (_, index) => index);

    const clipped = WireContent.eventOf(of({ big: "x".repeat(300_000), cells }));
    const plain = WireContent.eventOf(of([cells, cells]));

    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 2 }]), JSON.stringify(WireItems.fieldOf(clipped, "cuts")));
    Assert.areEqual("{} []", `${JSON.stringify(Approval.fromJson(clipped).payload)} ${JSON.stringify(Approval.fromJson(plain).payload)}`);
    Assert.areEqual("[]", JSON.stringify(WireItems.fieldOf(clipped, "clips")));
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 2 }]), JSON.stringify(WireItems.fieldOf(plain, "cuts")));
    Assert.isTrue(Object.isUndefined(WireItems.fieldOf(plain, "clips")));
  }

  @TestMethod
  public leavesAnApprovalOverThePageLengthWithNothingUnderItsPayloadToCutAsItIs(): void {
    const options = Array.from({ length: 20_000 }, (_, index) => new ApprovalOption(`o${String(index)}`, "Allow", ApprovalOutcome.Approved, ApprovalScope.Once));
    const approval = new Approval("a1", "m1", ApprovalKind.FileChange, "Write", "Write a.txt", null, options, ApprovalStatus.Pending, null, "t", null).toJson();

    Assert.isTrue(WireContent.lengthOf(approval) > ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify(approval), JSON.stringify(WireContent.eventOf(approval)));
  }

  @TestMethod
  public leavesAMessageOverThePageLengthWithOneDetailThatIsNoObjectAsItIs(): void {
    const message = { ...WireItems.message(1, []).toJson(), details: ["x".repeat(ProtocolResources.messagePageLength)] };

    Assert.areEqual(JSON.stringify(message),
      JSON.stringify(WireContent.replyOf(MethodName.MessageDetailsPage, new MessageDetailsPageParams("m1", null).toJson(), message)));
  }

  @TestMethod
  public cutsTheApprovalListsAtThePageLengthFromTheOldestEnd(): void {
    const approvals = Array.from({ length: 400 }, (_, index) => WireItems.approval({ lines: Array.from({ length: 2 }, () => "q".repeat(3_000)) }, `a${String(index).padStart(3, "0")}`).toJson());

    const listed = WireContent.replyOf(MethodName.ApprovalList, null, approvals);
    const pending = WireContent.replyOf(MethodName.ApprovalListPending, null, approvals);

    Assert.isTrue(WireContent.lengthOf(approvals) > ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(listed) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify(listed), JSON.stringify(pending));
    Assert.areEqual(JSON.stringify(approvals.slice(0, Array.isArray(listed) ? listed.length : 0)), JSON.stringify(listed));
  }

  private static waiting(id: string, text: string): WaitingMessage {
    return new WaitingMessage(id, MessageDelivery.Queue, new MessageSendParams("c1", text, new RequestedSettings("fake", null, null), null), "t");
  }

  private static page(): MessagePage {
    return new MessagePage([1, 2, 3, 4].map(t => WireContentTests.large(t)), false, false, 4);
  }

  @TestMethod
  public leavesOutTheLongStringsOfManySmallStepsRatherThanMessagesAndKeepsTheirShortStringsWhole(): void {
    const steps = Array.from({ length: 100 }, (_, index) => new MessageDetail(index, DetailKind.Command, `npm run step-${String(index)}\n${"o".repeat(300)}`,
      { command: `npm run step-${String(index)}`, output: "o".repeat(1_000), url: "u".repeat(100), exitCode: 0 }, "t"));
    const page = new MessagePage(Array.from({ length: 50 }, (_, index) => WireItems.message(index, index % 2 === 1 ? steps
      : [new MessageDetail(0, DetailKind.Text, "Question?", null, "t")])), false, false, 50);
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const shortened = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, asked, page.toJson()));
    const step = WireContentTests.at(WireContentTests.at(shortened.messages, 1).details, 0);

    Assert.areEqual("50 false", `${String(shortened.messages.length)} ${String(shortened.hasEarlier)}`);
    Assert.isTrue(WireContent.lengthOf(page.toJson()) > 3 * ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify({ command: "npm run step-0", output: "", url: "u".repeat(100), exitCode: 0 }),
      JSON.stringify(WireItems.fieldOf(step.toJson(), "payload")));
    Assert.areEqual(`npm run step-0 ${ContentClip.pathOf(["text"])}:315 ${ContentClip.pathOf(["payload", "output"])}:1000`,
      [step.text, ...step.clips.map(t => `${t.path}:${String(t.length)}`)].join(" "));
  }

  @TestMethod
  public shortensAPageWhoseTextsFitButWhoseFieldsAndPunctuationMakeItTooLong(): void {
    const page = new MessagePage(Array.from({ length: 10 }, (_, index) => WireItems.message(index, Array.from({ length: 200 }, (_, step) =>
      new MessageDetail(step, DetailKind.Command, "$ run", { output: "o".repeat(450) }, "t")))), false, false, 10);
    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();

    const shortened = MessagePage.fromJson(WireContent.replyOf(MethodName.MessagePage, asked, page.toJson()));

    Assert.isTrue(10 * 200 * 450 < ProtocolResources.messagePageLength && WireContent.lengthOf(page.toJson()) > ProtocolResources.messagePageLength);
    Assert.areEqual("10 false", `${String(shortened.messages.length)} ${String(shortened.hasEarlier)}`);
    Assert.isTrue(shortened.messages.every(t => t.details.length === 200 && t.details.every(u => u.clips.length === 1)));
  }

  @TestMethod
  public shortensEditsAndSendsTheFilesEachWholeReplyChangedWithTheirCounts(): void {
    const patch = `@@ -0,0 +1,1000 @@\n${"+a new line\n".repeat(1_000)}`;
    const diff = `@@ -1,900 +1,900 @@\n${"-an old line\n+a changed line\n".repeat(900)}`;
    const details = [new MessageDetail(0, DetailKind.Command, "Write",
        { tool: "Write", toolUseId: "e1", input: { file_path: "a.txt", content: "a new line\n".repeat(1_000) } }, "t"),
      new MessageDetail(1, DetailKind.Note, "Wrote a.txt", { toolUseId: "e1", isError: false, patch }, "t"),
      new MessageDetail(2, DetailKind.Command, "Edit",
        { tool: "Edit", toolUseId: "e2", input: { file_path: "b.txt", old_string: "b\n".repeat(3_000), new_string: "c\n".repeat(2_000) } }, "t"),
      new MessageDetail(3, DetailKind.FileChange, `Changed files\n${"a file\n".repeat(400)}`,
        { changes: [{ path: "c.txt", kind: "update", diff }, { path: "d.txt", kind: "add", diff: "d\n".repeat(4_000) }] }, "t"),
      new MessageDetail(4, DetailKind.FileChange, "Changed files",
        { source: "workingTree", changes: [{ path: "e.log", kind: "add", diff: patch, commandOutput: true }] }, "t"),
      new MessageDetail(5, DetailKind.Text, "Done.", null, "t")];
    const page = new MessagePage(Array.from({ length: 50 }, (_, index) => WireItems.message(index, details)), false, false, 50);

    const asked = new MessagePageParams("c1", null, null, 50, true).toJson();
    const reply = WireContent.replyOf(MethodName.MessagePage, asked, page.toJson());
    const shortened = MessagePage.fromJson(reply);
    const reader = new FileChangeReader();
    const kindsOf = (message: Message): string => reader.editsOf(message).map(t => `${t.path}:${t.kind}`).join(",");
    const counts = "a.txt +1000 -0,b.txt +2001 -3001,c.txt +900 -900,d.txt +4000 -0,e.log +1000 -0";

    Assert.isTrue(WireContent.lengthOf(page.toJson()) > 3 * ProtocolResources.messagePageLength
      && WireContent.lengthOf(reply) <= ProtocolResources.messagePageLength);
    Assert.areEqual("50 false", `${String(shortened.messages.length)} ${String(shortened.hasEarlier)}`);
    Assert.isTrue(shortened.messages.every(t => !t.hasEarlierDetails && t.details.length === details.length));
    Assert.areEqual(counts, reader.summariesIn(details).map(t => `${t.path} +${String(t.additions)} -${String(t.deletions)}`).join(","));
    for (const message of shortened.messages) {
      Assert.areEqual(JSON.stringify(reader.summariesIn(details)), JSON.stringify(message.files));
      Assert.areEqual(kindsOf(WireItems.message(0, details)), kindsOf(message));
      Assert.areEqual("0,1,2,3,4", message.details.filter(t => t.isPartial).map(t => t.sequence).join(","));
      Assert.isTrue(WireContentTests.at(message.details, 3).text.startsWith("Changed files"));
    }
  }

  @TestMethod
  public keepsAStepWholeWhoseOnlyLongStringIsAPatchOfOneLine(): void {
    const patch = `@@ -1 +1 @@${"h".repeat(5_000)}`;
    const page = new MessagePage(Array.from({ length: 10 }, (_, index) => WireItems.message(index, [
      new MessageDetail(0, DetailKind.Note, "Edited", { toolUseId: "e1", patch }, "t"),
      new MessageDetail(1, DetailKind.Command, "npm test", { output: "o".repeat(200_000) }, "t")])), false, false, 10);

    const reply = WireContent.replyOf(MethodName.MessagePage, new MessagePageParams("c1", null, null, 50, true).toJson(), page.toJson());

    Assert.isTrue(MessagePage.fromJson(reply).messages.every(t => JSON.stringify(t.details[0]?.payload) === JSON.stringify({ toolUseId: "e1", patch })
      && WireContentTests.at(t.details, 1).isPartial && Object.isNull(t.files)));
  }

  @TestMethod
  public sendsTheFilesAReplyChangedWhenItClipsADiffOrLeavesItsEarlierDetailsOutAndNoneOtherwise(): void {
    const changed = (length: number): MessageDetail[] => [new MessageDetail(0, DetailKind.FileChange, "Changed files",
      { changes: [{ path: "a.txt", kind: "update", diff: `@@ -1 +1 @@\n${"+line\n".repeat(length)}` }] }, "t"),
      new MessageDetail(1, DetailKind.Text, "Done.", null, "t")];
    const filesOf = (method: string, message: Message): string => {
      const reply = WireContent.replyOf(method, new MessagePageParams("c1", null, null, 50).toJson(), [message.toJson()]);
      const [sent] = Array.isArray(reply) ? reply.map(t => Message.fromJson(t)) : [];
      return `${String(sent?.hasEarlierDetails)} ${String(sent?.files?.map(t => `${t.path} +${String(t.additions)}`).join())}`;
    };
    const cut = [...changed(1_000),
      ...Array.from({ length: 300 }, (_, index) => new MessageDetail(2 + index, DetailKind.Command, "o".repeat(4_000), null, "t"))];

    Assert.areEqual("false undefined", filesOf(MethodName.MessageListOpen, WireItems.message(1, changed(1_000))));
    Assert.areEqual("false a.txt +100000", filesOf(MethodName.MessageListOpen, WireItems.message(1, changed(100_000))));
    Assert.areEqual("true a.txt +1000", filesOf(MethodName.MessageList, WireItems.message(1, cut)));
    Assert.areEqual("true undefined", filesOf(MethodName.MessageList, WireItems.message(1, cut).withDetails(cut, true)));
    const share = WireContent.replyOf(MethodName.MessageListOpen, {},
      [WireItems.message(1, cut.slice(0, 200)).toJson(), WireItems.message(2, cut.slice(0, 200)).toJson()]);
    Assert.areEqual("a.txt +1000,a.txt +1000", (Array.isArray(share) ? share : []).map(t => Message.fromJson(t)).filter(t => t.hasEarlierDetails)
      .flatMap(t => (t.files ?? []).map(u => `${u.path} +${String(u.additions)}`)).join(","));
  }

  @TestMethod
  public shortensAReplysEarlierStepsWhenAskedAndNeverCountsThePartsChangesAsTheReplys(): void {
    const diff = "+line\n".repeat(60_000);
    const part = WireItems.message(1, [new MessageDetail(0, DetailKind.FileChange, "a.txt", { changes: [{ path: "a.txt", kind: "update", diff }] }, "t"),
      new MessageDetail(1, DetailKind.Command, "npm test", { output: "o".repeat(5_000) }, "t"),
      new MessageDetail(2, DetailKind.Text, "w".repeat(5_000), null, "t")]);
    const read = (method: string, params: JsonValue): Message => Message.fromJson(WireContent.replyOf(method, params, part.toJson()));

    const whole = read(MethodName.MessageDetailsPage, new MessageDetailsPageParams("m1", 3).toJson());
    const shortened = read(MethodName.MessageDetailsPage, new MessageDetailsPageParams("m1", 3, true).toJson());
    const after = read(MethodName.MessageDetailsAfter, { messageId: "m1", afterSequence: 0, sequences: [] });

    Assert.areEqual("0 01", [whole, shortened].map(t => t.details.filter(u => u.isPartial).map(u => u.sequence).join("")).join(" "));
    Assert.isTrue(WireContent.lengthOf(shortened.toJson()) < 7_000 && shortened.details[2]?.text.length === 5_000);
    Assert.isTrue([whole, shortened, after].every(t => Object.isNull(t.files)));
    Assert.isNull(WireContent.replyOf(MethodName.MessageDetailsPage, new MessageDetailsPageParams("m1", null, true).toJson(), null));
  }

  private static at<T>(items: readonly T[], index: number): T {
    const item = items[index];
    Assert.isDefined(item);
    return item;
  }

  private static stepped(sequence: number): Message {
    return WireItems.message(sequence, [
      new MessageDetail(0, DetailKind.Command, `npm test\n${"o".repeat(6_000)}`,
        { command: "c".repeat(5_000), title: "t".repeat(5_000), output: "o".repeat(6_000) }, "t"),
      new MessageDetail(1, DetailKind.Note, "Read", { tool: "Read", toolUseId: "u1", data: "d".repeat(5_000) }, "t"),
      new MessageDetail(2, DetailKind.Note, "r".repeat(6_000), { toolUseId: "u1", output: "r".repeat(5_000) }, "t"),
      new MessageDetail(3, DetailKind.Note, "Show", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u2", input: { html: "h".repeat(5_000) } }, "t"),
      new MessageDetail(4, DetailKind.Note, "p".repeat(5_000), { toolUseId: "u2" }, "t"),
      new MessageDetail(5, DetailKind.Note, "n".repeat(5_000), { source: "wake" }, "t"),
      new MessageDetail(6, DetailKind.Text, "w".repeat(5_000), null, "t"),
      new MessageDetail(7, DetailKind.Command, `${"g".repeat(1_500)}\n${"o".repeat(3_000)}`, null, "t")]);
  }

  private static large(sequence: number): Message {
    return WireItems.message(sequence, [0, 1].map(t => new MessageDetail(t, DetailKind.Command, "$ run", { output: "o".repeat(200_000) }, "t")));
  }
}
