/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { type MessageSendResult, MessageStatus, UrgentDelivery } from "@noldova/teamrun.protocol";

import { GateStep } from "../fixtures/gate-step.fixture.js";
import { GrokTestHost } from "../fixtures/grok-test-host.fixture.js";
import { MessageStateStep } from "../fixtures/message-state-step.fixture.js";
import { PiTestHost } from "../fixtures/pi-test-host.fixture.js";
import { SteeredClaude } from "../fixtures/steered-claude.fixture.js";
import { SteeredTool } from "../fixtures/steered-tool.fixture.js";
import { UrgentChats } from "../fixtures/urgent-chats.fixture.js";
import { WaitForCloseStep } from "../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../fixtures/wait-for-input-step.fixture.js";

@TestClass
export class UrgentMessagesTests {
  @TestMethod
  @Timeout(120_000)
  @TestData(true)
  @TestData(false)
  public async goIntoARunningCodexReplyOnceAndWakeTheirSenderOnce(isUrgent: boolean): Promise<void> {
    await using chats = await UrgentChats.createAsync(null);
    await chats.startAsync();

    const sent = await (isUrgent ? chats.sendUrgentAsync("Stop the build") : chats.sendSteeredAsync("Stop the build"));
    await chats.endAsync();

    Assert.areEqual(isUrgent ? UrgentDelivery.Handing : null, sent.urgentDelivery);
    await UrgentMessagesTests.assertReadAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", await chats.codexInputsAsync());
  }

  @TestMethod
  @Timeout(120_000)
  public async comeFromTheirSendersChatAlsoWhenTheReadersTurnBeganFirst(): Promise<void> {
    await using chats = await UrgentChats.createAsync(null, true);
    await chats.startAsync();

    const sent = await chats.sendUrgentAsync("Stop the build");
    await chats.endAsync();

    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    await UrgentMessagesTests.assertReadAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", await chats.codexInputsAsync());
  }

  @TestMethod
  @Timeout(120_000)
  public async startTheNextCodexReplyOnceWhenTheRunningOneRefusesThem(): Promise<void> {
    await using chats = await UrgentChats.createAsync(null);
    await chats.startAsync();

    const sent = await chats.sendUrgentAsync("Refuse this build");
    await chats.steerAsync("Home", "Go on");
    await chats.endAsync();

    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    await UrgentMessagesTests.assertAnsweredAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Refuse this build", await chats.codexInputsAsync());
  }

  @TestMethod
  @Timeout(120_000)
  @TestData(true)
  @TestData(false)
  public async goIntoARunningClaudeReplyOnceAsATeammatesAndWakeTheirSenderOnce(isUrgent: boolean): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Done"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("Stopped", [0, 1]),
      SteeredClaude.ends("Stopped", [0, 1]),
      new WaitForCloseStep()
    ]);
    await using chats = await UrgentChats.createAsync(claude.adapter);
    await chats.startAsync();

    const sent = await (isUrgent ? chats.sendUrgentAsync("Stop the build") : chats.sendSteeredAsync("Stop the build"));
    await chats.endAsync();

    Assert.areEqual(isUrgent ? UrgentDelivery.Handing : null, sent.urgentDelivery);
    await UrgentMessagesTests.assertReadAsync(chats);
    Assert.areEqual("none,next", claude.priorities());
    Assert.isTrue(Object.isUndefined(claude.query.inputs[1]?.origin));
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", JSON.stringify(claude.query.inputs));
  }

  @TestMethod
  @Timeout(120_000)
  public async startTheNextClaudeReplyOnceWhenTheRunningOneTakesNone(): Promise<void> {
    const gate = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin("2.1.285"),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      gate,
      SteeredClaude.returns("tu-1", "Done"),
      ...SteeredClaude.says("Built", [0]),
      SteeredClaude.ends("Built", [0]),
      new WaitForInputStep(),
      new MessageStateStep("started"),
      ...SteeredClaude.says("Stopped", [1]),
      SteeredClaude.ends("Stopped", [1]),
      new WaitForCloseStep()
    ]);
    await using chats = await UrgentChats.createAsync(claude.adapter);
    await chats.startAsync();

    const sent = await chats.sendUrgentAsync("Stop the build");
    gate.open();
    await chats.endAsync();

    Assert.areEqual(UrgentDelivery.Waiting, sent.urgentDelivery);
    await UrgentMessagesTests.assertAnsweredAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", JSON.stringify(claude.query.inputs));
  }

  @TestMethod
  @Timeout(120_000)
  public async goIntoARunningGrokReplyOnceWhenThePersonSteersThem(): Promise<void> {
    await using host = new GrokTestHost();
    await using chats = await UrgentChats.createAsync(host.createAdapter(), false, "cancel");
    await chats.startAsync();

    const sent = await chats.sendSteeredAsync("Stop the build");
    await chats.endAsync();

    await UrgentMessagesTests.assertReadAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", (await chats.codexInputsAsync()).split(",\"content\":")[0] ?? "");
  }

  @TestMethod
  @Timeout(120_000)
  public async goIntoARunningPiReplyOnceWhenThePersonSteersThem(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold-working" });
    await using chats = await UrgentChats.createAsync(host.createAdapter());
    await chats.startAsync();

    const sent = await chats.sendSteeredAsync("Stop the build");
    await chats.endAsync();

    await UrgentMessagesTests.assertReadAsync(chats);
    UrgentMessagesTests.assertGivenOnce(chats, sent, "Stop the build", JSON.stringify(host.commands("steer").map(t => t["message"])));
  }

  private static assertGivenOnce(chats: UrgentChats, sent: MessageSendResult, text: string, inputs: string): void {
    Assert.areEqual(2, inputs.split(text).length, inputs);
    Assert.areEqual(2, inputs.split(chats.attributed(sent.sent, text)).length, inputs);
  }

  private static async assertReadAsync(chats: UrgentChats): Promise<void> {
    const [reader, unread] = await chats.repliesAsync("Home");
    const told = await chats.toldAsync();
    Assert.areEqual(MessageStatus.Completed, reader?.status);
    Assert.areEqual(true, unread?.isReadElsewhere);
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes(String(reader?.id)) === true && !told[0].includes(String(unread?.id)), told.join("|"));
  }

  private static async assertAnsweredAsync(chats: UrgentChats): Promise<void> {
    const [running, answer] = await chats.repliesAsync("Home");
    const told = await chats.toldAsync();
    Assert.areEqual(JSON.stringify([MessageStatus.Completed, MessageStatus.Completed]), JSON.stringify([running?.status, answer?.status]));
    Assert.areEqual(false, answer?.isReadElsewhere);
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes(String(answer?.id)) === true && !told[0].includes(String(running?.id)), told.join("|"));
  }
}
