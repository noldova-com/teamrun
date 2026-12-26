/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Readable } from "node:stream";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ArgumentException } from "@noldova/context.exceptions";
import { CliCommandException, UsageException } from "@noldova/desktop.cli";
import {
  DetailKind, MessageDelivery, MessageSendOutcome, MessageSendParams, MessageSendResult, MessageStatus, WaitingMessage
} from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class SendCommandTests {
  @TestMethod
  public async sendsToTheMentionedTeammatesAndPrintsTheMessageAndReplyIds(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    const result = await context.runAsync("teamrun.send", { chatId: "c1", text: ["@Chat", "GPT", "and", "@alice,", "look"] });

    Assert.areEqual("Sent message m1; replies: m2, m3", result.text);
    const params = SendCommandTests.sent(context);
    Assert.areEqual("@Chat GPT and @alice, look", params.text);
    Assert.areEqual("t2,t1", params.mentionedTeammateIds.join(","));
    Assert.isNull(params.requested);
    Assert.isNull(params.providerId);
    Assert.isNull(params.responderTeammateId);
  }

  @TestMethod
  public async printsThatAMessageWaitsForTheRunningReplyWithItsId(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());
    context.answer("teamrun.messageSend", payload => MessageSendOutcome.ofWaiting(
      new WaitingMessage("w1", MessageDelivery.Queue, MessageSendParams.fromJson(payload), SampleData.time)).toJson());

    const result = await context.runAsync("teamrun.send", { chatId: "c1", text: ["Later"], teammate: "Alice" });

    Assert.areEqual("Message w1 waits; it goes once the running reply ends.", result.text);
    Assert.areEqual("w1 Later", `${MessageSendOutcome.fromJson(result.value).waiting?.id} ${MessageSendOutcome.fromJson(result.value).waiting?.message.text}`);
  }

  @TestMethod
  public async sendsToTheNamedTeammateWhateverTheCase(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["Check", "this"], teammate: "chat  gpt" });

    const params = SendCommandTests.sent(context);
    Assert.areEqual("t2", params.responderTeammateId);
    Assert.areEqual(0, params.mentionedTeammateIds.length);
    Assert.isNull(params.requested);
  }

  @TestMethod
  public async sendsTheMessageItReadsFromStandardInputForADash(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({}, "﻿\"Ship it\", 100% done!\r\n$HOME and %PATH% stay\r\n\r\n"));

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["-"], teammate: "Alice" });

    const params = SendCommandTests.sent(context);
    Assert.areEqual("\"Ship it\", 100% done!\n$HOME and %PATH% stay\n", params.text);
    Assert.areEqual("t1", params.responderTeammateId);
  }

  @TestMethod
  public async refusesToWaitOnATerminalForTheMessage(): Promise<void> {
    const terminal = Object.assign(Readable.from([]), { isTTY: true });
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({}, terminal));

    const error = await Assert.throwsAsync(() => context.runAsync("teamrun.send", { chatId: "c1", text: ["-"], teammate: "Alice" }), UsageException);

    Assert.areEqual("- reads the message from standard input, which is a terminal here: "
      + "pipe the message in, such as from a quoted here-document (<<'EOF', the message, then EOF).", error.message);
    Assert.areEqual(0, context.payloadsOf("teamrun.messageSend").length);
  }

  @TestMethod
  public async refusesAnEmptyMessageFromStandardInput(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({}, "\n"));

    const error = await Assert.throwsAsync(() => context.runAsync("teamrun.send", { chatId: "c1", text: ["-"], teammate: "Alice" }), UsageException);

    Assert.areEqual("The message read from standard input is empty.", error.message);
    Assert.areEqual(0, context.payloadsOf("teamrun.messageSend").length);
  }

  @TestMethod
  public async sendsADashAmongOtherWordsAsText(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({}, "unread"));

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["-", "then", "more"], teammate: "Alice" });

    Assert.areEqual("- then more", SendCommandTests.sent(context).text);
  }

  @TestMethod
  public async refusesATeammateNoOneIsNamed(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    const error = await Assert.throwsAsync(() => context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi"], teammate: "Bob" }), CliCommandException);

    Assert.areEqual("NotFound", error.code);
    Assert.areEqual("No teammate is named Bob.", error.message);
    Assert.areEqual(0, context.payloadsOf("teamrun.messageSend").length);
  }

  @TestMethod
  public async leavesAMessageThatNamesNoOneToTheChatsTeammate(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi"] });

    const params = SendCommandTests.sent(context);
    Assert.areEqual("0 null null null", `${params.mentionedTeammateIds.length} ${params.responderTeammateId} ${params.requested} ${params.providerId}`);
    Assert.areEqual("teamrun.teammateList,teamrun.messageSend", context.requests.map(t => t[0]).join(","));
  }

  @TestMethod
  @TestData("kind", "codex")
  @TestData("provider", "a1")
  @TestData("model", "gpt-5")
  @TestData("effort", "high")
  public async refusesSettingsOfItsOwnSinceATeammateAnswersWithItsOwn(name: string, value: string): Promise<void> {
    for (const environment of [{}, { TEAMRUN_SENDER_TOKEN: "token" }]) {
      const context = SendCommandTests.answering(await RecordingCliContext.activateAsync(environment));

      const error = await Assert.throwsAsync(() => context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi"], teammate: "Alice", [name]: value }), UsageException);

      Assert.areEqual("A teammate answers with its own provider, model and effort: name one with @name or --teammate, without --kind, --provider, --model and --effort.",
        error.message);
      Assert.areEqual(0, context.requests.length);
    }
  }

  @TestMethod
  public async sendsWithTheTokenOfTheTurnItsProcessRunsFor(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({ TEAMRUN_SENDER_TOKEN: "token" }));

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["Check", "this"], teammate: "Chat GPT" });

    const params = SendCommandTests.sent(context);
    Assert.areEqual("token", params.senderToken);
    Assert.areEqual("t2", params.responderTeammateId);
  }

  @TestMethod
  public async readsATeammatesSendByTheQuoteRuleAndThePersonsAsBefore(): Promise<void> {
    const text = ["In", "her", "\"@alice", "hi\"", "chat,", "@Chat", "GPT", "look"];
    const teammate = SendCommandTests.answering(await RecordingCliContext.activateAsync({ TEAMRUN_SENDER_TOKEN: "token" }));
    const person = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    await teammate.runAsync("teamrun.send", { chatId: "c1", text });
    await person.runAsync("teamrun.send", { chatId: "c1", text });

    Assert.areEqual("t2", SendCommandTests.sent(teammate).mentionedTeammateIds.join(","));
    Assert.areEqual("t1,t2", SendCommandTests.sent(person).mentionedTeammateIds.join(","));
  }

  @TestMethod
  public async sendsATeammatesMessageThatNamesNoOneForTheTargetChatsChosenTeammate(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({ TEAMRUN_SENDER_TOKEN: "token" }));

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["What", "changed?"] });

    const params = SendCommandTests.sent(context);
    Assert.areEqual(["0", "true", "true", "token"].join(","), [String(params.mentionedTeammateIds.length), String(Object.isNull(params.responderTeammateId)),
      String(Object.isNull(params.requested)), params.senderToken].join(","));
  }

  @TestMethod
  public async sendsAsThePersonOutsideAnyTurnWhateverIdsItsProcessNames(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({ PATH: "/bin", TEAMRUN_CHAT_ID: "c2", TEAMRUN_TEAMMATE_ID: "t1" }));

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi", "@alice"] });

    Assert.isNull(SendCommandTests.sent(context).senderToken);
  }

  @TestMethod
  public async refusesABlankToken(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync({ TEAMRUN_SENDER_TOKEN: " " }));

    await Assert.throwsAsync(() => context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi", "@alice"] }), ArgumentException);

    Assert.areEqual(0, context.payloadsOf("teamrun.messageSend").length);
  }

  @TestMethod
  public async printsTheNoteOfAMessageThatStartedNoOne(): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({ TEAMRUN_SENDER_TOKEN: "token" }))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson(), SampleData.chat.toJson()])
      .answer("teamrun.messageSend", () => new MessageSendResult(SampleData.user("m1", "c1", 0, "Hi")
        .withDetail(SampleData.detail(1, DetailKind.Note, "The chain stopped after 4 hand-offs.")), []).toJson());

    const result = await context.runAsync("teamrun.send", { chatId: "c1", text: ["@Chat", "GPT", "hi"] });

    Assert.areEqual("Sent message m1; replies: (none)\nThe chain stopped after 4 hand-offs.", result.text);
  }

  @TestMethod
  public async namesEachDeprecatedOptionOnTheErrorOutputAndStillSendsWithIt(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    const result = await context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi"], kind: "codex", provider: "a1", model: "m", effort: "high" });

    const rest = "is deprecated, and a later version of TeamRun refuses it: a teammate answers with its own provider, model and effort. Name one with @name or --teammate.\n";
    Assert.areEqual(["--kind", "--provider", "--model", "--effort"].map(t => `${t} ${rest}`).join(String.empty), context.errors.join(String.empty));
    Assert.areEqual("Sent message m1; replies: m2, m3", result.text);
    const params = SendCommandTests.sent(context);
    Assert.areEqual("codex m high a1", [params.requested?.kind, params.requested?.model, params.requested?.effort, params.providerId].join(" "));
  }

  @TestMethod
  public async writesNothingOnTheErrorOutputWithoutADeprecatedOption(): Promise<void> {
    const context = SendCommandTests.answering(await RecordingCliContext.activateAsync());

    await context.runAsync("teamrun.send", { chatId: "c1", text: ["Hi"], teammate: "Alice" });

    Assert.areEqual(0, context.errors.length);
  }

  private static answering(context: RecordingCliContext, replies: readonly string[] = ["m2", "m3"]): RecordingCliContext {
    return context.answer("teamrun.teammateList", () => [SampleData.alice.toJson(), SampleData.chat.toJson()])
      .answer("teamrun.messageSend", () => new MessageSendResult(SampleData.user("m1", "c1", 0, "Hi"),
        replies.map((t, u) => SampleData.reply(t, "c1", u + 1, MessageStatus.Pending))).toJson());
  }

  private static sent(context: RecordingCliContext): MessageSendParams {
    return MessageSendParams.fromJson(context.payloadsOf("teamrun.messageSend")[0]);
  }
}
