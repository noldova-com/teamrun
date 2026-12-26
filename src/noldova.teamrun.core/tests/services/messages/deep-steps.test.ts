/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ChatEngine, TurnDetail } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, ChatIdParams, DetailKind, JsonDepth, type Message, MessageDelivery, MessageListParams,
  MessageSendParams, MessageStatus, RequestedSettings, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class DeepStepsTests {
  @TestMethod
  @TestData(48)
  @TestData(49)
  @TestData(60)
  @TestData(61)
  @TestData(62)
  @TestData(64)
  @TestData(65)
  @TestData(200)
  @TestData(2_000)
  public async keepsAReplyReadableWhileItRunsAtTheStartAndAfterItsEndHoweverDeepAToolCallNests(levels: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hold", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.adapter.requested(1);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const params = new MessageListParams(chat.id, null);
    const asked = host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);

    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "deep", DeepStepsTests.nested(levels), "i1"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "next", { command: "ls" }, "i2"));
    const answer = listener.onApprovalRequested(new ApprovalAsk("r1", ApprovalKind.Tool, "Deep", "Deep", DeepStepsTests.nested(levels),
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)])).catch(() => null);
    await asked;
    const [pending] = await host.approvals.listAsync(new ChatIdParams(chat.id));
    const [ofReply] = await host.approvals.listAsync(new ChatIdParams(chat.id), null, pending?.messageId ?? "");
    const running = DeepStepsTests.describe(await host.messages.listAsync(params), levels);
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);
    const interrupted = await engine.reconcileAsync();
    const started = DeepStepsTests.describe(await host.messages.listAsync(params), levels);
    const approval = await host.approvals.findAsync(pending?.id ?? "");
    host.adapter.holdUntilAbort = false;
    await host.engine.shutdown();
    await answer;

    Assert.areEqual("deep true,next false", running);
    Assert.areEqual(levels > 48, JsonDepth.isCut(pending?.payload ?? null));
    Assert.areEqual(pending?.id, ofReply?.id);
    Assert.areEqual(levels > 48, JsonDepth.isCut(ofReply?.payload ?? null));
    Assert.areEqual(1, interrupted.length);
    Assert.areEqual(MessageStatus.Interrupted, interrupted[0]?.status);
    Assert.areEqual(running, started);
    Assert.areEqual(ApprovalStatus.Cancelled, approval?.status);
    Assert.areEqual(running, DeepStepsTests.describe(await host.messages.listAsync(params), levels));
  }

  @TestMethod
  @TestData(61)
  @TestData(62)
  @TestData(200)
  public async keepsASteeredReplyAndTheReplyThatResumesItsSessionReadableAfterADeepStep(levels: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    const paramsOf = (text: string): Promise<MessageSendParams> => host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), providerId);
    const gates = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const params = new MessageListParams(chat.id, null);
    const stepAsync = async (id: string): Promise<void> => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "deep", DeepStepsTests.nested(levels), `${id}-deep`));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "next", { command: "ls" }, `${id}-next`));
    };
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length === 1)
        host.adapter.lastListener?.onSteerable?.(() => stepAsync("steered").then(() => true));
      await gates[host.adapter.requests.length - 1]?.promise;
    };

    await host.engine.sendAsync(await paramsOf("First"));
    await host.adapter.requested(1);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await paramsOf("Steered"), MessageDelivery.Steer));
    await host.until("the steered message", async () => (await host.messages.listAsync(params)).some(t => t.details[0]?.text === "Steered"));
    const steered = DeepStepsTests.describe(await host.messages.listAsync(params), levels);
    gates[0]?.resolve();
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await paramsOf("Second"));
    await host.adapter.requested(2);
    await stepAsync("resumed");
    gates[1]?.resolve();
    await host.engine.waitForIdle();
    const listed = await host.messages.listAsync(params);

    Assert.areEqual("deep true,next false", steered);
    Assert.areEqual("session-1", host.adapter.requests[1]?.resumeNativeSessionId);
    Assert.areEqual("deep true,next false,deep true,next false", DeepStepsTests.describe(listed, levels));
    Assert.isTrue(listed.every(t => t.status === MessageStatus.Completed));
  }

  private static describe(messages: readonly Message[], levels: number): string {
    const note = "Nested more than 48 levels deep, so TeamRun left the rest out.";
    return messages.flatMap(t => t.details).filter(t => t.kind === DetailKind.Command)
      .map(t => `${t.text} ${t.text === "deep" && JSON.stringify(t.payload).includes(note) === levels > 48}`).join();
  }

  private static nested(levels: number): JsonValue {
    let value: JsonValue = {};
    for (let level = 1; level < levels; level++)
      value = { a: value };
    return value;
  }
}
