/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { ChatIdParams, ChatStoppedReply, Message, MessageStatus, SenderEnvironment } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class CancelCommandTests {
  @TestMethod
  public async stopsTheChatInOneAskAndNamesEveryReplyItStopped(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.chatCancel", () => ["m2", "m3", "m4"].map((t, index) =>
      new ChatStoppedReply(SampleData.reply(t, "c1", index + 1, MessageStatus.Cancelled), false).toJson()));

    const result = await context.runAsync("teamrun.cancel", { chatId: "c1" });

    Assert.areEqual("Stopped the replies m2, m3, m4.", result.text);
    Assert.areEqual("m2,m3,m4", (result.value as unknown[]).map(t => Message.fromJson(t).id).join(","));
    Assert.areEqual(JSON.stringify([new ChatIdParams("c1").toJson()]), JSON.stringify(context.payloadsOf("teamrun.chatCancel")));
    Assert.areEqual(0, context.payloadsOf("teamrun.messageListOpen").length);
    Assert.areEqual(0, context.payloadsOf("teamrun.messageCancel").length);
  }

  @TestMethod
  public async sendsTheTurnsTokenWithAStopATeammateMakesInItsShell(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    context.answer("teamrun.chatCancel", () => []);

    await context.runAsync("teamrun.cancel", { chatId: "c1" });

    Assert.areEqual(JSON.stringify([{ chatId: "c1", senderToken: "token-1" }]), JSON.stringify(context.payloadsOf("teamrun.chatCancel")));
  }

  @TestMethod
  @TestData("m3", "m1", MessageStatus.Completed, "Stopped the reply m3 and the helpers of the reply m1.")
  @TestData("", "m1,m2", MessageStatus.Completed, "Stopped the helpers of the replies m1, m2.")
  @TestData("m3", "m1", MessageStatus.Cancelled, "Stopped the reply m3 and the helpers of the reply m1.")
  @TestData("", "m1", MessageStatus.Cancelled, "Stopped the helpers of the reply m1.")
  public async namesTheEndedRepliesWhoseHelpersItStopped(cancelled: string, helped: string, status: MessageStatus, text: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const answered = [
      ...cancelled.split(",").filter(t => t.length > 0).map(t => new ChatStoppedReply(SampleData.reply(t, "c1", 3, MessageStatus.Cancelled), false)),
      ...helped.split(",").map((t, index) => new ChatStoppedReply(SampleData.reply(t, "c1", index + 1, status), true))
    ];
    context.answer("teamrun.chatCancel", () => answered.map(t => t.toJson()));

    const result = await context.runAsync("teamrun.cancel", { chatId: "c1" });

    Assert.areEqual(text, result.text);
    Assert.areEqual(JSON.stringify(answered.map(t => t.toJson())), JSON.stringify(result.value));
  }

  @TestMethod
  public async saysThatNothingWasStoppedWhenTheStopStoppedNone(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.chatCancel", () => []);

    const result = await context.runAsync("teamrun.cancel", { chatId: "c1" });

    Assert.areEqual("Nothing was stopped: what worked had already ended or was being stopped.", result.text);
    Assert.areEqual("[]", JSON.stringify(result.value));
  }

  @TestMethod
  public async saysThatNoReplyOrHelperWasWorkingOnlyWhenNoneWas(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.chatCancel", () => {
      throw new MethodFailureException(new Failure(FailureCode.Conflict, "No reply or helper was working in the chat \"c1\"."));
    });

    const result = await context.runAsync("teamrun.cancel", { chatId: "c1" });

    Assert.areEqual("No reply or helper was working in the chat.", result.text);
    Assert.areEqual("[]", JSON.stringify(result.value));
  }

  @TestMethod
  public async failsOnAnyOtherRefusalOrError(): Promise<void> {
    const refused = await RecordingCliContext.activateAsync();
    const failure = new MethodFailureException(new Failure(FailureCode.NotFound, "The conversation \"c1\" does not exist."));
    refused.answer("teamrun.chatCancel", () => {
      throw failure;
    });
    const unanswered = await RecordingCliContext.activateAsync();

    Assert.isTrue(await Assert.throwsAsync(() => refused.runAsync("teamrun.cancel", { chatId: "c1" }), MethodFailureException) === failure);
    Assert.areEqual("The fixture has no answer for teamrun.chatCancel.",
      (await Assert.throwsAsync(() => unanswered.runAsync("teamrun.cancel", { chatId: "c1" }), Error)).message);
  }
}
