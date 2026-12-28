/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate as nextTurnAsync } from "node:timers/promises";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import { type ICliCommandConsole, UsageException } from "@noldova/desktop.cli";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import {
  ContentClip, ChatIdParams, DetailKind, Message, MessageDetail, MessageDelivery, MessageDetailsPageParams, MessageSendOutcome,
  MessageSendParams, MessageSendResult, MessageStatus, WaitingMessage
} from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

class ScriptedConsole implements ICliCommandConsole {
  public readonly lines: string[] = [];
  public readonly prompts: string[] = [];
  private readonly listeners: Map<string, ((payload: JsonValue) => void)[]> = new Map();
  private readonly answers: (string | null)[];
  private readonly signal: AbortSignal;

  public constructor(answers: readonly (string | null)[], signal: AbortSignal = new AbortController().signal) {
    this.answers = [...answers];
    this.signal = signal;
  }

  public get listening(): number {
    return [...this.listeners.values()].reduce((all, t) => all + t.length, 0);
  }

  public writeLine(text: string): void {
    this.lines.push(text);
  }

  public askAsync(prompt: string): Promise<string | null> {
    this.prompts.push(prompt);
    return Promise.resolve(this.signal.aborted ? null : this.answers.shift() ?? null);
  }

  public onEvent(name: string, listener: (payload: JsonValue) => void): Disposable {
    this.listeners.set(name, [...this.listeners.get(name) ?? [], listener]);
    const stack = new DisposableStack();
    stack.defer(() => this.listeners.set(name, (this.listeners.get(name) ?? []).filter(t => t !== listener)));
    return stack;
  }

  public emit(name: string, message: Message): void {
    for (const listener of this.listeners.get(name) ?? [])
      listener(message.toJson());
  }

  public async playAsync(events: readonly (readonly [string, Message])[], each: () => void = () => undefined): Promise<void> {
    for (const [name, message] of events) {
      await nextTurnAsync();
      this.emit(name, message);
      each();
    }
  }
}

@TestClass
export class ChatCommandTests {
  private static readonly CREATED: string = "teamrun.messageCreated";
  private static readonly UPDATED: string = "teamrun.messageUpdated";

  @TestMethod
  public async printsEachReplyLineByLineAsItStreamsAndEndsOnAnEmptyLine(): Promise<void> {
    const console = new ScriptedConsole(["Hi there", "  "]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.CREATED, ChatCommandTests.reply("m2", MessageStatus.Pending, [])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "first li")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m9", MessageStatus.Running, [ChatCommandTests.text(1, "another reply")])],
      [ChatCommandTests.UPDATED, SampleData.reply("m2", "c9", 1, MessageStatus.Running, [ChatCommandTests.text(1, "another chat\n")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "first line\nsecond")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "first line\nsecond line\n")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running,
        [ChatCommandTests.text(1, "first line\nsecond line\n"), ChatCommandTests.detail(2, DetailKind.Reasoning, "hmm"), ChatCommandTests.text(3, "and")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(3, "and then")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Completed, [ChatCommandTests.text(3, "and then\nthe end")])]
    ]]);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual(["Note one", "Chat GPT:", "first line", "second line", "and then", "the end"].join("|"), console.lines.join("|"));
    Assert.areEqual("Chat ended after 1 message.", result.text);
    Assert.areEqual("> |> ", console.prompts.join("|"));
    Assert.areEqual(0, console.listening);
    const params = MessageSendParams.fromJson(context.payloadsOf("teamrun.messageSend")[0]);
    Assert.areEqual("c1 Hi there t2", `${params.chatId} ${params.text} ${params.responderTeammateId}`);
    Assert.areEqual(JSON.stringify([new ChatIdParams("c1").toJson()]), JSON.stringify(context.payloadsOf("teamrun.chatListMembers")));
    const sent = (result.value as JsonValue[]).map(t => MessageSendResult.fromJson(t));
    Assert.areEqual("m1 m2 Completed and then\nthe end", `${sent[0]?.sent.id} ${sent[0]?.replies[0]?.id} ${sent[0]?.replies[0]?.status} ${sent[0]?.replies[0]?.details.at(-1)?.text}`);
  }

  @TestMethod
  public async printsEveryReplyInTurnWithItsAuthorClipsApprovalWaitsAndHowItEnded(): Promise<void> {
    const clipped = new MessageDetail(1, DetailKind.Text, "May I?\nstart of a long text", null, SampleData.time, null, [new ContentClip(ContentClip.pathOf(["text"]), 400_000)]);
    const console = new ScriptedConsole(["Go", "Again", ""]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m3", MessageStatus.Failed, [])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.AwaitingApproval, [])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.AwaitingApproval, [ChatCommandTests.text(1, "May I?\n")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "May I?\n")])],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Completed, [clipped])]
    ], [
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m4", MessageStatus.Moved, [], null)],
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m5", MessageStatus.Cancelled, [], null)]
    ]], [["m2", "m3"], ["m4", "m5"]]);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual([
      "Note one", "Chat GPT:", "[The reply is waiting for an approval in the app.]", "May I?", "start of a long text",
      "[The reply's text is cut to its start; it has 400,000 characters. Read them with teamrun teamrun read-content m2 '$.\"text\"' --detail 1.]",
      "Chat GPT:", "[The reply ended as Failed.]", "Note one", "Provider:", "Provider:", "[The reply ended as Cancelled.]"
    ].join("|"), console.lines.join("|"));
    Assert.areEqual("Chat ended after 2 messages.", result.text);
  }

  @TestMethod
  public async printsTheRepliesThatGoOnWithOtherAccountsAsOneAnswer(): Promise<void> {
    const reply = (id: string, sequence: number, status: MessageStatus, text: string, teammate = SampleData.chat): Message =>
      SampleData.reply(id, "c1", sequence, status, [ChatCommandTests.text(0, text)], teammate);
    const console = new ScriptedConsole(["Go", ""]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, reply("m2", 1, MessageStatus.Running, "I look")],
      [ChatCommandTests.CREATED, reply("m5", 2, MessageStatus.Completed, "Not asked.", SampleData.alice)],
      [ChatCommandTests.CREATED, reply("m3", 3, MessageStatus.Pending, "")],
      [ChatCommandTests.UPDATED, reply("m2", 1, MessageStatus.Moved, "I look at it.")],
      [ChatCommandTests.CREATED, reply("m4", 4, MessageStatus.Pending, "")],
      [ChatCommandTests.UPDATED, reply("m3", 3, MessageStatus.Moved, "Half of it is done.")],
      [ChatCommandTests.UPDATED, reply("m4", 4, MessageStatus.Running, "All done.\nThe")],
      [ChatCommandTests.UPDATED, reply("m4", 4, MessageStatus.Completed, "All done.\nThe end")]
    ]]);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual("Note one|Chat GPT:|I look at it.|Half of it is done.|All done.|The end", console.lines.join("|"));
    const [sent] = (result.value as JsonValue[]).map(t => MessageSendResult.fromJson(t));
    Assert.areEqual("m2 Moved,m3 Moved,m4 Completed", sent?.replies.map(t => `${t.id} ${t.status}`).join());
  }

  @TestMethod
  public async printsTheRepliesThatGoOnInTheChatsOrderWhenSeveralAreThereAlready(): Promise<void> {
    const reply = (id: string, sequence: number, status: MessageStatus, text: string): Message =>
      SampleData.reply(id, "c1", sequence, status, [ChatCommandTests.text(0, text)], SampleData.chat);
    const console = new ScriptedConsole(["Go", ""]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, reply("m4", 4, MessageStatus.Completed, "Third.")],
      [ChatCommandTests.UPDATED, reply("m3", 3, MessageStatus.Moved, "Second.")],
      [ChatCommandTests.UPDATED, reply("m2", 1, MessageStatus.Moved, "First.")]
    ]]);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual("Note one|Chat GPT:|First.|Second.|Third.", console.lines.join("|"));
    const [sent] = (result.value as JsonValue[]).map(t => MessageSendResult.fromJson(t));
    Assert.areEqual("m2 Moved,m3 Moved,m4 Completed", sent?.replies.map(t => `${t.id} ${t.status}`).join());
  }

  @TestMethod
  public async readsTheEarlierDetailsAnEndedReplyLeftOutBeforePrintingThem(): Promise<void> {
    const console = new ScriptedConsole(["Go"]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Completed, []).withDetails([], true)]
    ]]);
    const pages = [ChatCommandTests.reply("m2", MessageStatus.Completed, []).withDetails([ChatCommandTests.text(2, "two")], true).toJson(),
      ChatCommandTests.reply("m2", MessageStatus.Completed, []).withDetails([ChatCommandTests.text(1, "one")], true).toJson(), null];
    context.answer("teamrun.messageDetailsPage", () => pages.shift() ?? null);

    await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual("Note one|Chat GPT:|one|two", console.lines.join("|"));
    Assert.areEqual("null 2 1",
      context.payloadsOf("teamrun.messageDetailsPage").map(t => String(MessageDetailsPageParams.fromJson(t).beforeSequence)).join(" "));
  }

  @TestMethod
  public async endsAtTheEndOfTheInputHavingSentNothing(): Promise<void> {
    const console = new ScriptedConsole([]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, []);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual("Chat ended after 0 messages.", result.text);
    Assert.areEqual("[]", JSON.stringify(result.value));
    Assert.areEqual(0, context.payloadsOf("teamrun.messageSend").length);
  }

  @TestMethod
  @TestData("kind", "codex")
  @TestData("provider", "a1")
  @TestData("model", "gpt-5")
  @TestData("effort", "high")
  public async refusesSettingsOfItsOwnBeforeAskingForAnything(name: string, value: string): Promise<void> {
    const console = new ScriptedConsole([null]);
    const context = await RecordingCliContext.activateAsync();

    const error = await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", [name]: value }, undefined, console), UsageException);

    Assert.isTrue(error.message.startsWith("A teammate answers with its own provider, model and effort"), error.message);
    Assert.areEqual("0,0", [console.prompts.length, context.requests.length].join());
  }

  @TestMethod
  public async refusesAChatThatDoesntExistBeforeAskingForAnything(): Promise<void> {
    const console = new ScriptedConsole(["Hi"]);
    const failure = new MethodFailureException(new Failure(FailureCode.NotFound, "The conversation \"c1\" does not exist."));
    const context = (await RecordingCliContext.activateAsync()).answer("teamrun.chatListMembers", () => {
      throw failure;
    });

    Assert.isTrue(await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console), MethodFailureException) === failure);
    Assert.areEqual(0, console.prompts.length);
  }

  @TestMethod
  public async stopsTheWorkingReplyAndEndsWhenStoppedWhileAReplyStreams(): Promise<void> {
    const controller = new AbortController();
    const console = new ScriptedConsole(["Go", "Never sent"], controller.signal);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "working\nst")])]
    ]], [["m2"]], () => controller.abort());
    context.answer("teamrun.chatCancel", () => {
      throw new MethodFailureException(new Failure(FailureCode.Conflict, "The conversation \"c1\" has no reply in progress."));
    });

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, controller.signal, console);

    Assert.areEqual("Note one|Chat GPT:|working", console.lines.join("|"));
    Assert.areEqual("Chat ended after 1 message.", result.text);
    Assert.areEqual(1, context.payloadsOf("teamrun.messageSend").length);
    Assert.areEqual(JSON.stringify([new ChatIdParams("c1").toJson()]), JSON.stringify(context.payloadsOf("teamrun.chatCancel")));
    Assert.areEqual("false", String(context.signals.at(-1)?.aborted));
  }

  @TestMethod
  public async endsOnceTheRuntimeStopsTheWorkingReplyWhenStoppedWhileAReplyStreams(): Promise<void> {
    const controller = new AbortController();
    const console = new ScriptedConsole(["Go"], controller.signal);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[
      [ChatCommandTests.UPDATED, ChatCommandTests.reply("m2", MessageStatus.Running, [ChatCommandTests.text(1, "working\nst")])]
    ]], [["m2"]], () => controller.abort());
    context.answer("teamrun.chatCancel", () => null);

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, controller.signal, console);

    Assert.areEqual("Chat ended after 1 message.", result.text);
    Assert.areEqual(JSON.stringify([new ChatIdParams("c1").toJson()]), JSON.stringify(context.payloadsOf("teamrun.chatCancel")));
    Assert.areEqual(0, console.listening);
  }

  @TestMethod
  public async stopsTheReplyTheRuntimeAcceptedWhenStoppedWhileTheMessageIsSent(): Promise<void> {
    const controller = new AbortController();
    const console = new ScriptedConsole(["Go"], controller.signal);
    const stopped = new Error("The send was stopped.");
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[]], [["m2"]]);
    context.answer("teamrun.messageSend", () => {
      controller.abort();
      throw stopped;
    });
    context.answer("teamrun.chatCancel", () => null);

    const thrown = await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, controller.signal, console), Error);

    Assert.isTrue(thrown === stopped);
    Assert.areEqual(JSON.stringify([new ChatIdParams("c1").toJson()]), JSON.stringify(context.payloadsOf("teamrun.chatCancel")));
    Assert.areEqual(0, console.listening);
  }

  @TestMethod
  public async keepsTheSendsFailureAndSaysTheStopFailedWhenStoppingTheReplyFailsToo(): Promise<void> {
    const controller = new AbortController();
    const console = new ScriptedConsole(["Go"], controller.signal);
    const stopped = new Error("The send was stopped.");
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[]], [["m2"]]);
    context.answer("teamrun.messageSend", () => {
      controller.abort();
      throw stopped;
    });
    context.answer("teamrun.chatCancel", () => {
      throw new Error("The runtime went away.");
    });

    const thrown = await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, controller.signal, console), Error);

    Assert.isTrue(thrown === stopped);
    Assert.areEqual("[Couldn't stop the reply: The runtime went away.]", console.lines.at(-1));
    Assert.areEqual(0, console.listening);
  }

  @TestMethod
  public async failsWithTheSendsFailureAndStopsNothingWhenASendFailsUnstopped(): Promise<void> {
    const console = new ScriptedConsole(["Go"]);
    const failed = new Error("The runtime refused the message.");
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[]], [["m2"]]);
    context.answer("teamrun.messageSend", () => {
      throw failed;
    });

    const thrown = await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console), Error);

    Assert.isTrue(thrown === failed);
    Assert.areEqual(0, context.payloadsOf("teamrun.chatCancel").length);
    Assert.areEqual(0, console.listening);
  }

  @TestMethod
  public async failsWithTheRuntimesLossWhenItGoesAwayWhileAReplyStreams(): Promise<void> {
    const controller = new AbortController();
    const console = new ScriptedConsole(["Go"], controller.signal);
    const lost = new Error("The runtime went away.");
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[]], [["m2"]]);
    context.answer("teamrun.messageSend", () => {
      controller.abort();
      return new MessageSendResult(SampleData.user("m1", "c1", 0, "Go"), [ChatCommandTests.reply("m2", MessageStatus.Pending, [])]).toJson();
    });
    context.answer("teamrun.chatCancel", () => {
      throw lost;
    });

    Assert.isTrue(await Assert.throwsAsync(() => context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, controller.signal, console), Error) === lost);
    Assert.areEqual(0, console.listening);
  }

  @TestMethod
  public async keepsTheWakeAndTheAddressedTeammatesOfEachSendInItsResult(): Promise<void> {
    const console = new ScriptedConsole(["@Alice go", ""]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, [[]], [[]]);
    context.answer("teamrun.messageSend", () => new MessageSendResult(SampleData.user("m1", "c1", 0, "@Alice go"), [], "w1", ["t1"]).toJson());

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    const sent = (result.value as JsonValue[]).map(t => MessageSendResult.fromJson(t));
    Assert.areEqual("w1 t1", sent.map(t => `${t.wakeId} ${t.addressedTeammateIds?.join(",")}`).join("|"));
  }

  @TestMethod
  public async saysThatAMessageWaitsForARunningReplyAndAsksForTheNextOne(): Promise<void> {
    const console = new ScriptedConsole(["Wait", ""]);
    const context = ChatCommandTests.answering(await RecordingCliContext.activateAsync(), console, []);
    context.answer("teamrun.messageSend", payload => MessageSendOutcome.ofWaiting(
      new WaitingMessage("w1", MessageDelivery.Queue, MessageSendParams.fromJson(payload), SampleData.time)).toJson());

    const result = await context.runAsync("teamrun.chat", { chatId: "c1", teammate: "Chat GPT" }, undefined, console);

    Assert.areEqual(2, console.prompts.length);
    Assert.isTrue(console.lines.includes("Message w1 waits; it goes once the running reply ends."), console.lines.join("|"));
    Assert.areEqual("Wait", (result.value as JsonValue[]).map(t => MessageSendOutcome.fromJson(t).waiting?.message.text).join("|"));
  }

  private static answering(context: RecordingCliContext, console: ScriptedConsole, events: readonly (readonly (readonly [string, Message])[])[],
    replies: readonly (readonly string[])[] = [["m2"]], each?: () => void): RecordingCliContext {
    let sends = 0;
    return context.answer("teamrun.teammateList", () => [SampleData.alice.toJson(), SampleData.chat.toJson()])
      .answer("teamrun.chatListMembers", () => [])
      .answer("teamrun.messageSend", payload => {
        const index = sends++;
        for (const id of replies[index] ?? [])
          console.emit(ChatCommandTests.CREATED, ChatCommandTests.reply(id, MessageStatus.Pending, []));
        void console.playAsync(events[index] ?? [], each);
        const sent = SampleData.user("m1", "c1", 0, MessageSendParams.fromJson(payload).text)
          .withDetails([ChatCommandTests.text(0, "Hi"), ChatCommandTests.detail(1, DetailKind.Note, "Note one")]);
        return new MessageSendResult(sent, (replies[index] ?? []).map(t => ChatCommandTests.reply(t, MessageStatus.Pending, []))).toJson();
      });
  }

  private static reply(id: string, status: MessageStatus, details: readonly MessageDetail[], teammate: typeof SampleData.chat | null = SampleData.chat): Message {
    return SampleData.reply(id, "c1", 1, status, details, teammate);
  }

  private static text(sequence: number, text: string): MessageDetail {
    return SampleData.detail(sequence, DetailKind.Text, text);
  }

  private static detail(sequence: number, kind: DetailKind, text: string): MessageDetail {
    return SampleData.detail(sequence, kind, text);
  }
}
