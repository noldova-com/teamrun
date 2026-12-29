/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SessionReminder, TurnReminder } from "@noldova/teamrun.core";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  ApprovalStatus,
  type Chat,
  ChatIdParams,
  EventName,
  Message,
  MessageAuthor,
  MessageListParams,
  MessageSendParams,
  MessageStatus,
  QuestionAnswer,
  RequestedSettings,
  Resources as ProtocolResources,
  type WaitingMessage,
  WaitingMessageIdParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class RestoreSettlementTests {
  private static readonly backup: Date = new Date(2026, 11, 22, 17, 5);
  private static readonly restored: string = "TeamRun's data was restored from its backup of Dec 22, 2026 at 17:05";
  private static readonly waiting: string = `${RestoreSettlementTests.restored}, when this message was still waiting. It may have been sent after that.`;
  private static readonly unwoken: string = `This chat wasn't woken: ${RestoreSettlementTests.restored}.`;
  private static readonly view: JsonObject = { kind: "command", name: "npm test", ending: "exited with code 0", text: "12 passed" };

  @TestMethod
  public async stopsAnOpenReplyAndCancelsWhatItAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, asked } = await ChatAsked.createAsync(host);
    const open = new Message("open", chat.id, 10, MessageAuthor.Provider, asked.inReplyTo, MessageStatus.Running, [], asked.provenance, "t", "t", null, []);
    await host.messages.insertAsync(open);
    await host.approvals.insertAsync(new Approval("ask", "open", ApprovalKind.Command, "native", "Run it", {},
      [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));

    await RestoreSettlementTests.settleAsync(host);

    const stopped = await host.messages.findAsync("open");
    Assert.areEqual(MessageStatus.Interrupted, stopped?.status);
    Assert.areEqual(`${RestoreSettlementTests.restored}, when this reply hadn't ended. What it did after that is missing here.`, stopped?.details.at(-1)?.text);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync("ask"))?.status);
    await RestoreSettlementTests.startsNothingAsync(host);
  }

  @TestMethod
  public async keepsEveryWaitingMessageUnsentUntilThePersonSendsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat } = await ChatAsked.createAsync(host);
    await RestoreSettlementTests.waitAsync(host, chat, "w1", "First", null);
    await RestoreSettlementTests.waitAsync(host, chat, "w2", "Second", "It couldn't be sent.");

    await RestoreSettlementTests.settleAsync(host);
    await RestoreSettlementTests.startsNothingAsync(host);
    const kept = await RestoreSettlementTests.waitingAsync(host, chat);
    await host.engine.sendWaitingNowAsync(new WaitingMessageIdParams("w1"), false);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([RestoreSettlementTests.waiting, "It couldn't be sent."]), JSON.stringify(kept.map(t => t.failure)));
    Assert.areEqual("Second", (await RestoreSettlementTests.waitingAsync(host, chat)).map(t => t.message.text).join());
  }

  @TestMethod
  public async keepsAnAnswerThatWasNotHandedOverAsAnUnsentMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, asked } = await ChatAsked.createAsync(host);
    await host.approvals.insertAsync(RestoreSettlementTests.answered("q1", asked, [new QuestionAnswer("0", ["Web"], null)]));
    await host.approvals.insertAsync(RestoreSettlementTests.answered("q2", asked, []));

    await RestoreSettlementTests.settleAsync(host);
    await RestoreSettlementTests.startsNothingAsync(host);

    const [message, ...others] = await RestoreSettlementTests.waitingAsync(host, chat);
    Assert.areEqual(0, others.length);
    Assert.areEqual("> Which platform?\n\nWeb", message?.message.text);
    Assert.areEqual(RestoreSettlementTests.waiting, message?.failure);
    Assert.areEqual("q2", (await host.approvals.listUnsentAnswersAsync()).map(t => t.id).join());
  }

  @TestMethod
  public async showsEveryWakeAsNotStartedAndWakesNoChatAboveIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, asked } = await ChatAsked.createAsync(host);
    const other = await host.createChatAsync(undefined, "Fixes");
    const above = await ChatAsked.createAsync(host);
    await RestoreSettlementTests.wakeAsync(host, "w1", "Command", asked, chat.id, "Ready", "npm test ended.", RestoreSettlementTests.view);
    await RestoreSettlementTests.wakeAsync(host, "w2", "Reply", asked, other.id, "Ready", "Bob finished.", { chat: other.id, replies: [] });
    await RestoreSettlementTests.wakeAsync(host, "w3", "Reply", asked, other.id, "Ready", null, null);
    await RestoreSettlementTests.wakeAsync(host, "w4", "Reply", asked, other.id, "Waiting", null, null);
    await RestoreSettlementTests.wakeAsync(host, "w5", "SubAgent", asked, chat.id, "Waiting", null, null);
    await RestoreSettlementTests.wakeAsync(host, "w6", "Command", asked, chat.id, "Waiting", null, RestoreSettlementTests.view);
    await RestoreSettlementTests.wakeAsync(host, "w7", "Reply", asked, other.id, "Waiting", null, null, true);
    await RestoreSettlementTests.wakeAsync(host, "w8", "Reply", above.asked, chat.id, "Waiting", null, null);

    await RestoreSettlementTests.settleAsync(host);
    await RestoreSettlementTests.startsNothingAsync(host, 2);

    const lines = (await RestoreSettlementTests.messagesAsync(host, chat)).slice(2);
    Assert.areEqual(6, lines.length);
    Assert.isTrue(lines.every(t => t.details.at(-1)?.text === RestoreSettlementTests.unwoken && t.status === MessageStatus.Completed));
    Assert.areEqual("w1:,w2:,w3:lost,w4:lost,w5:lost,w6:lost", lines.map(t => RestoreSettlementTests.endOf(t)).join());
    Assert.areEqual("npm test ended.|Bob finished.", lines.slice(0, 2).map(t => t.details[0]?.text).join("|"));
    Assert.areEqual("w8:lost", (await RestoreSettlementTests.messagesAsync(host, above.chat)).slice(2).map(t => RestoreSettlementTests.endOf(t)).join());
    Assert.areEqual(new Array(8).fill("Undeliverable").join(), await RestoreSettlementTests.statesAsync(host));
  }

  @TestMethod
  public async showsAPassedReminderAsNotStartedAndKeepsTheLaterOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, asked } = await ChatAsked.createAsync(host);
    const now = host.timer.now();
    const hour = 3_600_000;
    await RestoreSettlementTests.remindAsync(host, chat, asked.id, asked.id, RestoreSettlementTests.once("once", "Check the runs", now - hour));
    await RestoreSettlementTests.remindAsync(host, chat, "gone", asked.id, new TurnReminder("every", "0 * * * *", true, "Look again", true, now));
    await RestoreSettlementTests.remindAsync(host, chat, "gone", "gone", RestoreSettlementTests.once("lost", "Nobody's", now - hour));
    await RestoreSettlementTests.remindAsync(host, chat, asked.id, asked.id, RestoreSettlementTests.once("later", "Much later", now + 600 * hour));

    await RestoreSettlementTests.settleAsync(host);
    await RestoreSettlementTests.startsNothingAsync(host);

    const lines = (await RestoreSettlementTests.messagesAsync(host, chat)).slice(2);
    const kept = await RestoreSettlementTests.remindersAsync(host);
    Assert.areEqual(2, lines.length);
    Assert.isTrue(lines.every(t => t.details.length === 1 && t.details[0]?.text.includes(`didn't start a reply, because ${RestoreSettlementTests.restored}.`)));
    Assert.areEqual("Check the runs|Look again", lines.map(t => t.details[0]?.text.split("\n").at(-1)).join("|"));
    Assert.areEqual("every,later", kept.map(t => t.reminder.id).join());
    Assert.isTrue(kept.every(t => t.dueAt > now));
  }

  @TestMethod
  public async settlesAllOfItOrNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, asked } = await ChatAsked.createAsync(host);
    await RestoreSettlementTests.waitAsync(host, chat, "w1", "First", null);
    await RestoreSettlementTests.wakeAsync(host, "k1", "Command", asked, chat.id, "Ready", "npm test ended.", RestoreSettlementTests.view);
    const published = host.listener.events.length;

    const failAsync = (): Promise<void> => Promise.reject(new RangeError("The drive is full."));
    await Assert.throwsAsync(() => host.engine.settleRestoredAsync(RestoreSettlementTests.backup, failAsync), RangeError);
    const failure = (await RestoreSettlementTests.waitingAsync(host, chat))[0]?.failure;
    const states = await RestoreSettlementTests.statesAsync(host);
    const told = host.listener.events.length;
    await RestoreSettlementTests.settleAsync(host);

    Assert.areEqual(null, failure);
    Assert.areEqual("Ready", states);
    Assert.areEqual(published, told);
    Assert.areEqual("Undeliverable", await RestoreSettlementTests.statesAsync(host));
    const names = host.listener.events.slice(published).map(t => t.name);
    Assert.isTrue(names.includes(EventName.MessageCreated) && names.includes(EventName.WaitingMessagesChanged));
  }

  private static async settleAsync(host: CoreHost): Promise<void> {
    let ended = 0;
    await host.engine.settleRestoredAsync(RestoreSettlementTests.backup, () => {
      ended++;
      return Promise.resolve();
    });
    Assert.areEqual(1, ended);
  }

  private static async startsNothingAsync(host: CoreHost, turns: number = 1): Promise<void> {
    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    Assert.areEqual(turns, host.adapter.requests.length);
  }

  private static answered(id: string, asked: Message, answers: readonly QuestionAnswer[]): Approval {
    return new Approval(id, asked.id, ApprovalKind.Question, "native", "Which platform?", { replyTo: "msg-1", answerUnsent: true },
      [new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Approved, Resources.answerOptionId,
      "t", "t", [new ApprovalQuestion("0", "", "Which platform?", [], false, true, false)], answers);
  }

  private static async waitAsync(host: CoreHost, chat: Chat, id: string, text: string, failure: string | null): Promise<void> {
    const params = await host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const json = { id, chatId: chat.id, delivery: "Queue", message: params.toJson(), createdAt: id, ...Object.isNull(failure) ? {} : { failure } };
    await RestoreSettlementTests.runAsync(host, "INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [id, chat.id, JSON.stringify(json)]);
  }

  private static async wakeAsync(host: CoreHost, id: string, kind: string, source: Message, watchedChatId: string, state: string, text: string | null,
    view: JsonObject | null, quiet: boolean = false): Promise<void> {
    const json = { id, kind, chatId: source.chatId, sourceMessageId: source.id, watchedChatId, watchedIds: [`run-${id}`], state, text, hop: 1, createdAt: "t",
      turns: 1, place: 3, view, quiet };
    await RestoreSettlementTests.runAsync(host, "INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      [id, source.chatId, state, JSON.stringify(json)]);
  }

  private static once(id: string, prompt: string, dueAt: number): TurnReminder {
    return new TurnReminder(id, "3 7 22 12 *", false, prompt, true, dueAt);
  }

  private static async remindAsync(host: CoreHost, chat: Chat, sourceId: string, setById: string, reminder: TurnReminder): Promise<void> {
    const stored = new SessionReminder(reminder.id, chat.id, null, "fake", "s-1", sourceId, setById, 0, 1, 0, 0, reminder);
    await RestoreSettlementTests.runAsync(host, "INSERT INTO sessionReminders (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [reminder.id, chat.id, JSON.stringify(stored.toJson())]);
  }

  private static async runAsync(host: CoreHost, sql: string, values: readonly string[]): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(sql, [...values]));
  }

  private static async remindersAsync(host: CoreHost): Promise<readonly SessionReminder[]> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM sessionReminders ORDER BY id")))
      .map(t => SessionReminder.fromJson(JSON.parse(t.readString("json")))).filter(t => Object.isNull(t.endedAt));
  }

  private static async statesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join();
  }

  private static async waitingAsync(host: CoreHost, chat: Chat): Promise<readonly WaitingMessage[]> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
  }

  private static messagesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static endOf(line: Message): string {
    const payload = Listed.at(line.details, 0).payload;
    const view: ReadonlyMap<string, unknown> = new Map(Object.entries(payload ?? {}));
    return `${view.get("wakeId")}:${view.get(ProtocolResources.wakeEndField) ?? ""}`;
  }
}

class ChatAsked {
  public readonly chat: Chat;
  public readonly asked: Message;

  private constructor(chat: Chat, asked: Message) {
    this.chat = chat;
    this.asked = asked;
  }

  public static async createAsync(host: CoreHost): Promise<ChatAsked> {
    const chat = await host.createChatAsync();
    const params = await host.askAsync(new MessageSendParams(chat.id, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const sent = await host.engine.sendAsync(params);
    await host.engine.waitForIdle();
    const asked = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    Assert.isNotNull(asked);
    return new ChatAsked(chat, asked);
  }
}
