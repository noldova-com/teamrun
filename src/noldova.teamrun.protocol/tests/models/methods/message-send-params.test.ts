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
import { MessageSendParams } from "@noldova/teamrun.protocol";

@TestClass
export class MessageSendParamsTests {
  private static readonly json: object = {
    chatId: "conv-1",
    text: "Add login",
    requested: { kind: "codex", model: null, effort: null, speed: null, mode: null },
    providerId: null,
    mentionedTeammateIds: [],
    responderTeammateId: null
  };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = MessageSendParams.fromJson(MessageSendParamsTests.json);

    Assert.areEqual(JSON.stringify(MessageSendParamsTests.json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public readsAnAttachmentOnlySendWithoutTeammateSelection(): void {
    const value = MessageSendParams.fromJson({
      chatId: "conv-1", text: "", requested: { kind: "codex", model: null, effort: null, speed: null, mode: null }, providerId: null,
      attachments: [{ name: "empty.txt", mediaType: "text/plain", data: "", path: null }]
    });

    Assert.areEqual("", value.text);
    Assert.areEqual("empty.txt", value.attachments[0]?.name);
    Assert.areEqual(0, value.mentionedTeammateIds.length);
    Assert.isNull(value.responderTeammateId);
    Assert.areEqual(1, MessageSendParams.fromJson(value.toJson()).attachments.length);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    const valid = MessageSendParams.fromJson(MessageSendParamsTests.json);

    Assert.throws(() => new MessageSendParams(String.empty, valid.text, valid.requested, valid.providerId), ArgumentException);
    Assert.throws(() => new MessageSendParams(valid.chatId, String.empty, valid.requested, valid.providerId), ArgumentException);
    Assert.throws(() => new MessageSendParams(valid.chatId, valid.text, valid.requested, " "), ArgumentException);
    Assert.doesNotThrow(() => new MessageSendParams(valid.chatId, valid.text, valid.requested, "acc-1"));
    Assert.throws(() => new MessageSendParams("c", "text", null, null, [], [" "]), ArgumentException);
    Assert.throws(() => new MessageSendParams("c", "text", null, null, [], [], " "), ArgumentException);
    const named = new MessageSendParams("c", "@Alice", null, null, [], ["a"], "b");
    const copy = MessageSendParams.fromJson(named.toJson());
    Assert.isNull(copy.requested);
    Assert.areEqual("a", copy.mentionedTeammateIds[0]);
    Assert.areEqual("b", copy.responderTeammateId);
  }

  @TestMethod
  public carriesItsSendIdOnlyWhenItHasOne(): void {
    const sent = new MessageSendParams("c", "Hi", null, null, [], [], "b", null, false, [], false, false, "send-1");

    Assert.areEqual("send-1", MessageSendParams.fromJson(sent.toJson()).sendId);
    Assert.isNull(MessageSendParams.fromJson(MessageSendParamsTests.json).sendId);
    Assert.areEqual("$.sendId", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, sendId: " " }), JsonException).path);
    Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "b", null, false, [], false, false, " "), ArgumentException);
  }

  @TestMethod
  public carriesTheSendingTurnsTokenAndRefusesASenderNamedAnyOtherWay(): void {
    const sent = new MessageSendParams("c", "Hi", null, null, [], [], "b", "token");

    Assert.areEqual("token", MessageSendParams.fromJson(sent.toJson()).senderToken);
    Assert.isNull(MessageSendParams.fromJson(MessageSendParamsTests.json).senderToken);
    Assert.areEqual("$.senderToken", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, senderToken: " " }), JsonException).path);
    Assert.areEqual("senderToken", Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "b", " "), ArgumentException).parameterName);
    const forged = Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, sender: { chatId: "c2", teammateId: "a" } }),
      ArgumentException);
    Assert.areEqual("sender", forged.parameterName);
  }

  @TestMethod
  public asksForAWakeOnlyFromASendingTurnAndWritesItOnlyWhenAsked(): void {
    const waking = new MessageSendParams("c", "Hi", null, null, [], [], "b", "token", true);

    Assert.isTrue(MessageSendParams.fromJson(waking.toJson()).wakeWhenDone);
    Assert.isTrue(waking.toJson()["wakeWhenDone"] === true);
    Assert.isFalse(Object.hasOwn(new MessageSendParams("c", "Hi", null, null, [], [], "b", "token").toJson(), "wakeWhenDone"));
    Assert.isFalse(MessageSendParams.fromJson({ ...MessageSendParamsTests.json, senderToken: "token", wakeWhenDone: false }).wakeWhenDone);
    Assert.isFalse(MessageSendParams.fromJson(MessageSendParamsTests.json).wakeWhenDone);
    Assert.areEqual("wakeWhenDone", Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "b", null, true), ArgumentException)
      .parameterName);
    Assert.areEqual("wakeWhenDone", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, wakeWhenDone: true }),
      ArgumentException).parameterName);
    Assert.areEqual("$.wakeWhenDone", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, senderToken: "token",
      wakeWhenDone: "yes" }), JsonException).path);
  }

  @TestMethod
  public isUrgentOnlyFromASendingTurnAndSaysSoOnlyWhenItIs(): void {
    const urgent = new MessageSendParams("c", "Stop", null, null, [], [], "b", "token", false, [], true);

    Assert.isTrue(MessageSendParams.fromJson(urgent.toJson()).urgent);
    Assert.isTrue(urgent.toJson()["urgent"] === true);
    Assert.isFalse(Object.hasOwn(new MessageSendParams("c", "Hi", null, null, [], [], "b", "token").toJson(), "urgent"));
    Assert.isFalse(MessageSendParams.fromJson({ ...MessageSendParamsTests.json, senderToken: "token", urgent: false }).urgent);
    Assert.isFalse(MessageSendParams.fromJson(MessageSendParamsTests.json).urgent);
    Assert.areEqual("urgent", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, urgent: true }), ArgumentException)
      .parameterName);
    Assert.areEqual("$.urgent", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, senderToken: "token",
      urgent: "yes" }), JsonException).path);
  }

  @TestMethod
  public namesTheFlagsThePersonsTextAnswersAndRefusesThemFromASendingTurn(): void {
    const answering = new MessageSendParams("c", "The first", null, null, [], [], "b", null, false, ["f1", "f2"]);

    Assert.areEqual("f1,f2", MessageSendParams.fromJson(answering.toJson()).answeredFlagIds.join(","));
    Assert.areEqual(0, MessageSendParams.fromJson(MessageSendParamsTests.json).answeredFlagIds.length);
    Assert.isFalse(Object.hasOwn(MessageSendParams.fromJson(MessageSendParamsTests.json).toJson(), "answeredFlagIds"));
    Assert.areEqual("answeredFlagIds", Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "b", null, false, [" "]), ArgumentException)
      .parameterName);
    Assert.areEqual("answeredFlagIds", Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "b", "token", false, ["f1"]),
      ArgumentException).parameterName);
    Assert.areEqual("$.answeredFlagIds", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, answeredFlagIds: "f1" }),
      JsonException).path);
  }

  @TestMethod
  public answersAQuestionOnlyFromThePersonAndNamingNoOtherTeammate(): void {
    const answer = new MessageSendParams("c", "Ask @Bob first", null, null, [], [], "a", null, false, [], false, true);

    Assert.isTrue(MessageSendParams.fromJson(answer.toJson()).answersQuestion);
    Assert.isFalse(MessageSendParams.fromJson(MessageSendParamsTests.json).answersQuestion);
    Assert.isFalse(Object.hasOwn(MessageSendParams.fromJson(MessageSendParamsTests.json).toJson(), "answersQuestion"));
    Assert.areEqual("answersQuestion", Assert.throws(() => new MessageSendParams("c", "Hi", null, null, [], [], "a", "token", false, [], false, true),
      ArgumentException).parameterName);
    Assert.areEqual("answersQuestion", Assert.throws(() => new MessageSendParams("c", "@Bob", null, null, [], ["b"], "a", null, false, [], false, true),
      ArgumentException).parameterName);
    Assert.areEqual("$.answersQuestion", Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, answersQuestion: "yes" }),
      JsonException).path);
  }

  @TestMethod
  public answersNoFlagWithTheAnswerToAQuestion(): void {
    const answer = new MessageSendParams("c", "The web", null, null, [], [], "a", null, false, ["f1"], false, true);
    const stored = MessageSendParams.fromJson({ ...answer.toJson(), answeredFlagIds: ["f1"] });

    Assert.areEqual(0, answer.answeredFlagIds.length);
    Assert.areEqual(0, stored.answeredFlagIds.length);
  }

  @TestMethod
  public letsASendNameNoOneWithoutSettings(): void {
    const unnamed = MessageSendParams.fromJson(new MessageSendParams("c", "Hi", null, null, [], [], null, "token").toJson());

    Assert.areEqual(["0", "true", "true", "token"].join(","),
      [String(unnamed.mentionedTeammateIds.length), String(Object.isNull(unnamed.responderTeammateId)), String(Object.isNull(unnamed.requested)), unnamed.senderToken]
        .join(","));
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const exception = Assert.throws(() => MessageSendParams.fromJson({ ...MessageSendParamsTests.json, requested: { model: null } }), JsonException);

    Assert.areEqual("$.requested.kind", exception.path);
  }
}
