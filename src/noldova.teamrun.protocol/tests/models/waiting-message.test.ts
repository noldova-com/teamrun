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
import {
  MessageDelivery,
  MessageSendParams,
  SentWaitingMessage,
  SteerHold,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  WaitingNotice,
  WaitingNoticeKind
} from "@noldova/teamrun.protocol";

@TestClass
export class WaitingMessageTests {
  private static readonly send: MessageSendParams = new MessageSendParams("chat-1", "Next, the tests", null, null, [], [], "teammate-1");
  private static readonly json: object = { id: "waiting-1", chatId: "chat-1", delivery: "Queue", message: WaitingMessageTests.send.toJson(),
    createdAt: "2026-11-02T20:00:00.000Z" };

  @TestMethod
  public roundTripsThroughJsonWithItsSendDeliveryAndFailure(): void {
    const value = WaitingMessage.fromJson(WaitingMessageTests.json);
    const failed = WaitingMessage.fromJson({ ...WaitingMessageTests.json, failure: "The teammate was removed." });

    Assert.areEqual(JSON.stringify(WaitingMessageTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual(JSON.stringify({ ...WaitingMessageTests.json, failure: "The teammate was removed." }), JSON.stringify(failed.toJson()));
    Assert.areEqual("waiting-1|chat-1|Queue|Next, the tests|teammate-1|null", [value.id, value.chatId, value.delivery, value.message.text,
      value.message.responderTeammateId, String(value.failure)].join("|"));
  }

  @TestMethod
  public changesItsDeliveryKeepingAFailureAndItsSendClearingIt(): void {
    const failed = WaitingMessage.fromJson(WaitingMessageTests.json).withFailure("No provider.");
    const now = failed.withDelivery(MessageDelivery.StopAndSend);
    const edited = failed.withMessage(new MessageSendParams("chat-1", "Then the docs", null, null, [], [], "teammate-1"));

    Assert.areEqual("StopAndSend|No provider.|waiting-1", [now.delivery, now.failure, now.id].join("|"));
    Assert.areEqual("Queue|null|Then the docs|2026-11-02T20:00:00.000Z", [edited.delivery, String(edited.failure), edited.message.text, edited.createdAt].join("|"));
  }

  @TestMethod
  public tellsWhyItStillWaitsThroughJsonAndKeepsNoReasonOnceItChanges(): void {
    const plain = WaitingMessage.fromJson(WaitingMessageTests.json);
    const held = plain.withHold(SteerHold.Question);

    Assert.areEqual(JSON.stringify({ ...WaitingMessageTests.json, hold: "Question" }), JSON.stringify(held.toJson()));
    Assert.areEqual("Tool", WaitingMessage.fromJson({ ...WaitingMessageTests.json, hold: "Tool" }).hold);
    Assert.areEqual(JSON.stringify(WaitingMessageTests.json), JSON.stringify(held.withHold(null).toJson()));
    Assert.areEqual("null,null,null", [plain, held.withDelivery(MessageDelivery.Queue), held.withFailure("No provider.")].map(t => String(t.hold)).join());
    Assert.throws(() => WaitingMessage.fromJson({ ...WaitingMessageTests.json, hold: "Later" }), JsonException);
  }

  @TestMethod
  public tellsThroughJsonThatItIsBeingSentAndNoLongerOnceItChanges(): void {
    const plain = WaitingMessage.fromJson(WaitingMessageTests.json);
    const going = plain.withHold(SteerHold.Tool).withGoing();

    Assert.areEqual(JSON.stringify({ ...WaitingMessageTests.json, hold: "Tool", going: true }), JSON.stringify(going.toJson()));
    Assert.areEqual("true,true,false,false,false", [WaitingMessage.fromJson(going.toJson()), going.withHold(null), plain,
      going.withDelivery(MessageDelivery.Queue), going.withFailure("No provider.")].map(t => t.isGoing).join());
  }

  @TestMethod
  public keepsItsClipsThroughJsonADeliveryAndAFailureButNotAnEdit(): void {
    const clip = { path: "$.\"message\".\"text\"", length: 300_000 };
    const clipped = WaitingMessage.fromJson({ ...WaitingMessageTests.json, clips: [clip] });

    Assert.areEqual(JSON.stringify({ ...WaitingMessageTests.json, clips: [clip] }), JSON.stringify(clipped.toJson()));
    Assert.areEqual("1,1,0,0", [clipped.withDelivery(MessageDelivery.Steer).clips.length, clipped.withFailure("No provider.").clips.length,
      clipped.withMessage(WaitingMessageTests.send).clips.length, WaitingMessage.fromJson(WaitingMessageTests.json).clips.length].join(","));
    Assert.isFalse("clips" in WaitingMessage.fromJson(WaitingMessageTests.json).toJson());
  }

  @TestMethod
  public keepsWhetherItIsFromOutsideThroughJsonADeliveryAFailureAndAnEditUnlessTheEditSaysOtherwise(): void {
    const outside = WaitingMessage.fromJson({ ...WaitingMessageTests.json, fromOutside: true });
    const edited = outside.withMessage(WaitingMessageTests.send);
    const own = outside.withMessage(WaitingMessageTests.send, false);

    Assert.areEqual(JSON.stringify({ ...WaitingMessageTests.json, fromOutside: true }), JSON.stringify(outside.toJson()));
    Assert.areEqual("false,true,true,true,true,false", [WaitingMessage.fromJson(WaitingMessageTests.json).fromOutside, outside.fromOutside,
      outside.withDelivery(MessageDelivery.Steer).fromOutside, outside.withFailure("No provider.").fromOutside, edited.fromOutside, own.fromOutside].join(","));
    Assert.areEqual(JSON.stringify(WaitingMessageTests.json), JSON.stringify(own.toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndATeammatesSend(): void {
    const send = WaitingMessageTests.send;
    const time = "2026-11-02T20:00:00.000Z";

    Assert.throws(() => new WaitingMessage(" ", MessageDelivery.Queue, send, time), ArgumentException);
    Assert.throws(() => new WaitingMessage("waiting-1", MessageDelivery.Queue, send, String.empty), ArgumentException);
    Assert.throws(() => new WaitingMessage("waiting-1", MessageDelivery.Queue, send, time, " "), ArgumentException);
    const teammate = Assert.throws(() => new WaitingMessage("waiting-1", MessageDelivery.Steer,
      new MessageSendParams("chat-1", "Hi", null, null, [], [], null, "token-1"), time), ArgumentException);
    Assert.areEqual("message", teammate.parameterName);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const delivery = Assert.throws(() => WaitingMessage.fromJson({ ...WaitingMessageTests.json, delivery: "Later" }), JsonException);
    const failure = Assert.throws(() => WaitingMessage.fromJson({ ...WaitingMessageTests.json, failure: 3 }), JsonException);
    const outside = Assert.throws(() => WaitingMessage.fromJson({ ...WaitingMessageTests.json, fromOutside: "yes" }), JsonException);
    const text = Assert.throws(() => WaitingMessage.fromJson({ ...WaitingMessageTests.json, message: { ...WaitingMessageTests.send.toJson(), chatId: 4 } }),
      JsonException);

    Assert.areEqual("$.delivery,$.failure,$.fromOutside,$.message.chatId", [delivery.path, failure.path, outside.path, text.path].join(","));
  }

  @TestMethod
  public listsAChatsWaitingMessagesOnlyOfThatChat(): void {
    const value = WaitingMessage.fromJson(WaitingMessageTests.json);
    const payload = WaitingMessagesPayload.fromJson(new WaitingMessagesPayload("chat-1", [value]).toJson());
    const other = new WaitingMessage("waiting-2", MessageDelivery.Queue, new MessageSendParams("chat-2", "Hi", null, null, [], [], "teammate-1"),
      "2026-11-02T20:00:00.000Z");

    Assert.areEqual("chat-1|waiting-1", [payload.chatId, ...payload.messages.map(t => t.id)].join("|"));
    Assert.areEqual(0, new WaitingMessagesPayload("chat-2", []).messages.length);
    Assert.throws(() => new WaitingMessagesPayload(" ", []), ArgumentException);
    Assert.areEqual("messages", Assert.throws(() => new WaitingMessagesPayload("chat-1", [value, other]), ArgumentException).parameterName);
  }

  @TestMethod
  public carriesTheNoticesThatWaitForResumeAndKeepsThemInALaterPart(): void {
    const notices = [new WaitingNotice("wake-1", WaitingNoticeKind.Command, "Run the tests"), new WaitingNotice("wake-2", WaitingNoticeKind.Chat, null),
      new WaitingNotice("wake-3", WaitingNoticeKind.Unreached, "Alice")];
    const payload = WaitingMessagesPayload.fromJson(new WaitingMessagesPayload("chat-1", [], false, notices).toJson());

    Assert.areEqual("wake-1 Command Run the tests,wake-2 Chat null,wake-3 Unreached Alice", payload.after(null).notices.map(t => `${t.id} ${t.kind} ${t.name}`).join(","));
    Assert.isFalse(Object.hasOwn(new WaitingMessagesPayload("chat-1", []).toJson(), "notices"));
    Assert.areEqual("$.notices.0.kind", Assert.throws(() => WaitingMessagesPayload.fromJson({ chatId: "chat-1", messages: [],
      notices: [{ id: "wake-1", kind: "Other", name: null }] }), JsonException).path);
    Assert.throws(() => new WaitingNotice(" ", WaitingNoticeKind.SubAgent, null), ArgumentException);
  }

  @TestMethod
  public namesTheWaitingRepliesWhoseMessageCanGoInAndKeepsThemInALaterPart(): void {
    const payload = WaitingMessagesPayload.fromJson(new WaitingMessagesPayload("chat-1", [], false, [], false, ["reply-1", "reply-2"]).toJson());

    Assert.areEqual("reply-1,reply-2", payload.after(null).steerableReplyIds.join(","));
    Assert.isFalse(Object.hasOwn(new WaitingMessagesPayload("chat-1", []).toJson(), "steerableReplyIds"));
    Assert.areEqual(0, WaitingMessagesPayload.fromJson({ chatId: "chat-1", messages: [] }).steerableReplyIds.length);
    Assert.areEqual("$.steerableReplyIds.0", Assert.throws(() => WaitingMessagesPayload.fromJson({ chatId: "chat-1", messages: [], steerableReplyIds: [1] }),
      JsonException).path);
  }

  @TestMethod
  public namesTheRepliesThatSentWaitingMessagesStartedAndKeepsThemInALaterPart(): void {
    const sent = [new SentWaitingMessage("waiting-1", ["reply-1", "reply-2"]), new SentWaitingMessage("waiting-2", ["reply-3"])];
    const payload = WaitingMessagesPayload.fromJson(new WaitingMessagesPayload("chat-1", [], false, [], false, [], sent).toJson());

    Assert.areEqual("waiting-1 reply-1,reply-2|waiting-2 reply-3", payload.after(null).sent.map(t => `${t.id} ${t.replyIds.join(",")}`).join("|"));
    Assert.isFalse(Object.hasOwn(new WaitingMessagesPayload("chat-1", []).toJson(), "sent"));
    Assert.areEqual("$.sent.0.replyIds", Assert.throws(() => WaitingMessagesPayload.fromJson({ chatId: "chat-1", messages: [], sent: [{ id: "waiting-1" }] }),
      JsonException).path);
    Assert.throws(() => new SentWaitingMessage(" ", []), ArgumentException);
  }

  @TestMethod
  public saysOnlyWhileAMessageThatLeftTheQueueWaitsLongThatItSends(): void {
    const sending = new WaitingMessagesPayload("chat-1", [], false, [], true);

    Assert.isTrue(WaitingMessagesPayload.fromJson(sending.toJson()).isSending);
    Assert.isTrue(sending.after(null).isSending);
    Assert.areEqual(`{"chatId":"chat-1","messages":[]}`, JSON.stringify(new WaitingMessagesPayload("chat-1", []).toJson()));
    Assert.isFalse(WaitingMessagesPayload.fromJson({ chatId: "chat-1", messages: [] }).isSending);
  }

  @TestMethod
  public saysWhetherLaterMessagesFollowAndGivesThoseAfterAnId(): void {
    const messages = ["w1", "w2", "w3"].map(t => new WaitingMessage(t, MessageDelivery.Queue, WaitingMessageTests.send, "2026-11-02T20:00:00.000Z"));
    const cut = WaitingMessagesPayload.fromJson(new WaitingMessagesPayload("chat-1", messages.slice(0, 1), true).toJson());
    const whole = new WaitingMessagesPayload("chat-1", messages);

    Assert.isTrue(cut.hasLater);
    Assert.isFalse(WaitingMessagesPayload.fromJson(whole.toJson()).hasLater);
    Assert.isFalse(Object.hasOwn(whole.toJson(), "hasLater"));
    Assert.areEqual("w2,w3", whole.after("w1").messages.map(t => t.id).join(","));
    Assert.areEqual("w1,w2,w3", whole.after(null).messages.map(t => t.id).join(","));
    Assert.areEqual("w1,w2,w3", whole.after("gone").messages.map(t => t.id).join(","));
    Assert.areEqual(0, whole.after("w3").messages.length);
  }

  @TestMethod
  public readsTheAddEditAndIdParameters(): void {
    const add = WaitingMessageAddParams.fromJson(new WaitingMessageAddParams(WaitingMessageTests.send, MessageDelivery.Steer).toJson());
    const edit = WaitingMessageEditParams.fromJson(new WaitingMessageEditParams("waiting-1", WaitingMessageTests.send).toJson());
    const id = WaitingMessageIdParams.fromJson(new WaitingMessageIdParams("waiting-1").toJson());

    Assert.areEqual("Steer|chat-1|waiting-1|Next, the tests|waiting-1", [add.delivery, add.message.chatId, edit.id, edit.message.text, id.id].join("|"));
    Assert.throws(() => new WaitingMessageEditParams(" ", WaitingMessageTests.send), ArgumentException);
    Assert.throws(() => new WaitingMessageIdParams(String.empty), ArgumentException);
    Assert.areEqual("$.delivery", Assert.throws(() => WaitingMessageAddParams.fromJson({ message: WaitingMessageTests.send.toJson(), delivery: 1 }),
      JsonException).path);
  }
}
