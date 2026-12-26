/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { JsonException } from "@noldova/context.json";
import { MessageDelivery, MessageSendOutcome, MessageSendParams, MessageSendResult, RequestedSettings, WaitingMessage } from "@noldova/teamrun.protocol";

@TestClass
export class MessageSendOutcomeTests {
  private static readonly userMessage: object = {
    id: "msg-1", chatId: "conv-1", sequence: 0, author: "User", inReplyTo: null, status: "Completed", details: [], provenance: null,
    createdAt: "t", startedAt: null, endedAt: "t"
  };

  @TestMethod
  public readsAndWritesAMessageThatWasSentAsTheSendsResultItself(): void {
    const result = MessageSendResult.fromJson({ sent: MessageSendOutcomeTests.userMessage, replies: [] });

    const read = MessageSendOutcome.fromJson(MessageSendOutcome.ofSent(result).toJson());

    Assert.areEqual(JSON.stringify(result.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual("msg-1", read.result?.sent.id);
    Assert.isNull(read.waiting);
  }

  @TestMethod
  public readsAndWritesAMessageThatWaitsWithoutAResult(): void {
    const waiting = new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("conv-1", "Hi", new RequestedSettings("codex", null, null), "a1"), "t");

    const read = MessageSendOutcome.fromJson(MessageSendOutcome.ofWaiting(waiting).toJson());

    Assert.areEqual(JSON.stringify({ waiting: waiting.toJson() }), JSON.stringify(read.toJson()));
    Assert.areEqual("w1", read.waiting?.id);
    Assert.isNull(read.result);
  }

  @TestMethod
  public namesTheFieldThatIsMissingOrWrong(): void {
    const neither = Assert.throws(() => MessageSendOutcome.fromJson({}), JsonException);
    const wrong = Assert.throws(() => MessageSendOutcome.fromJson({ waiting: { id: "" } }, "$.payload"), JsonException);

    Assert.areEqual("$.sent", neither.path);
    Assert.isTrue(wrong.path.startsWith("$.payload.waiting"), wrong.path);
  }
}
