/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, QuestionAsk, Resources } from "@noldova/teamrun.core";
import { type Approval, ApprovalDecideParams, ApprovalQuestion, type Chat, ChatIdParams, EventName, MessageAuthor, MessageListParams, MessageSendParams,
  QuestionAnswer, QuestionOption, RequestedSettings } from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class AnswerMarkTests {
  private static readonly ANSWER: string = "> Which platform?\n\nWeb";

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsAnAnswerOnceWhenTeamRunEndsRightAfterSavingIt(isFormatted: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    if (isFormatted)
      host.adapter.formatQuestionReply = (replyTo, question, answer) => `reply ${replyTo}: ${question} = ${answer}`;
    const chat = await host.createChatAsync();
    const question = await AnswerMarkTests.askedAsync(host, chat);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO messages");

    await AnswerMarkTests.answerAsync(host, question);
    await BoundedWait.endAsync(held.reached.promise);
    const unsent = await AnswerMarkTests.unsentAsync(host);
    held.fail(new RangeError("TeamRun ended."));
    await host.engine.waitForIdle();
    await AnswerMarkTests.reopenAsync(host);

    Assert.areEqual(`Ask me|${AnswerMarkTests.ANSWER}`, await AnswerMarkTests.sentAsync(host, chat));
    Assert.areEqual(2, await AnswerMarkTests.repliesAsync(host, chat));
    Assert.areEqual(0, unsent);
    Assert.areEqual(0, await AnswerMarkTests.waitingAsync(host, chat));
  }

  @TestMethod
  @TestData("INSERT INTO messages")
  @TestData("UPDATE approvals")
  public async sendsAnAnswerOnceWhenTeamRunEndsBeforeItIsSaved(last: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await AnswerMarkTests.askedAsync(host, chat);
    const connection = host.context.database.connection;
    const { runInTransactionAsync } = connection;
    const run = runInTransactionAsync.bind(connection);
    let ends = 0;
    connection.runInTransactionAsync = async work => await run(async transaction => {
      const written = AnswerMarkTests.writtenIn(transaction);
      const result = await work(transaction);
      if (written.some(t => t.startsWith("INSERT INTO messages")) && written.some(t => t.startsWith(last))) {
        ends++;
        throw new RangeError("TeamRun ended.");
      }
      return result;
    });

    await AnswerMarkTests.answerAsync(host, question);
    await host.engine.waitForIdle();
    connection.runInTransactionAsync = runInTransactionAsync;
    const unsent = await AnswerMarkTests.unsentAsync(host);
    const before = await AnswerMarkTests.sentAsync(host, chat);
    await AnswerMarkTests.reopenAsync(host);

    Assert.areEqual("1 1 Ask me", [ends, unsent, before].join(" "));
    Assert.areEqual(`Ask me|${AnswerMarkTests.ANSWER}`, await AnswerMarkTests.sentAsync(host, chat));
    Assert.areEqual(2, await AnswerMarkTests.repliesAsync(host, chat));
    Assert.areEqual(0, await AnswerMarkTests.unsentAsync(host));
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  public async keepsAnAnswerTakenBackWhileItIsSavedOnceInWaiting(refusals: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await AnswerMarkTests.askedAsync(host, chat);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO messages");
    await AnswerMarkTests.answerAsync(host, question);
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = refusals;

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await host.until("the answer that waits", async () => await AnswerMarkTests.waitingAsync(host, chat) === 1);
    await AnswerMarkTests.undoAsync(host);
    held.release();
    await host.engine.waitForIdle();

    Assert.areEqual(0, await AnswerMarkTests.unsentAsync(host));
    await AnswerMarkTests.reopenAsync(host);
    Assert.areEqual("Ask me", await AnswerMarkTests.sentAsync(host, chat));
    Assert.areEqual(1, await AnswerMarkTests.waitingAsync(host, chat));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAnAnswerTakenBackOnceInWaitingWhileThatSaveWaitsForTheDisk(sendsNext: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await AnswerMarkTests.askedAsync(host, chat);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO messages");
    using keeping = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    await AnswerMarkTests.answerAsync(host, question);
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 1;
    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(keeping.reached.promise);

    if (sendsNext)
      await BoundedWait.endAsync(host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Next", null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)));
    await AnswerMarkTests.undoAsync(host);
    const during = await AnswerMarkTests.unsentAsync(host);
    keeping.release();
    held.release();
    await host.engine.waitForIdle();
    await AnswerMarkTests.reopenAsync(host);

    Assert.areEqual("0 0", `${during} ${await AnswerMarkTests.unsentAsync(host)}`);
    Assert.areEqual(sendsNext ? "Ask me|Next" : "Ask me", await AnswerMarkTests.sentAsync(host, chat));
    Assert.areEqual(1, await AnswerMarkTests.waitingAsync(host, chat));
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  public async sendsAnAnswerTakenBackOnceWhenTeamRunEndsBeforeItIsInWaiting(refusals: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = await AnswerMarkTests.askedAsync(host, chat);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO messages");
    await AnswerMarkTests.answerAsync(host, question);
    await BoundedWait.endAsync(held.reached.promise);
    const connection = host.context.database.connection;
    const { runInTransactionAsync } = connection;
    const run = runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = async work => await run(async transaction => {
      const written = AnswerMarkTests.writtenIn(transaction);
      const result = await work(transaction);
      if (written.some(t => t.startsWith("INSERT INTO waitingMessages")))
        throw new RangeError("TeamRun ended.");
      return result;
    });
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = refusals;

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await AnswerMarkTests.undoAsync(host);
    held.release();
    await host.engine.waitForIdle();
    connection.runInTransactionAsync = runInTransactionAsync;
    const before = `${await AnswerMarkTests.unsentAsync(host)} ${await AnswerMarkTests.waitingAsync(host, chat)} ${await AnswerMarkTests.sentAsync(host, chat)}`;
    await AnswerMarkTests.reopenAsync(host);

    Assert.areEqual("1 0 Ask me", before);
    Assert.areEqual(`Ask me|${AnswerMarkTests.ANSWER}`, await AnswerMarkTests.sentAsync(host, chat));
    Assert.areEqual(0, await AnswerMarkTests.unsentAsync(host));
  }

  private static writtenIn(transaction: SqlTransaction): string[] {
    const written: string[] = [];
    const executeAsync = transaction.executeAsync.bind(transaction);
    transaction.executeAsync = statement => {
      written.push(statement.text);
      return executeAsync(statement);
    };
    return written;
  }

  private static async askedAsync(host: CoreHost, chat: Chat): Promise<Approval> {
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)])];
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Ask me", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    return Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
  }

  private static async answerAsync(host: CoreHost, question: Approval): Promise<void> {
    await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
  }

  private static async reopenAsync(host: CoreHost): Promise<void> {
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);
    await engine.reconcileAsync();
    await engine.waitForIdle();
  }

  private static async undoAsync(host: CoreHost): Promise<void> {
    while (host.listener.count(EventName.StateResyncRequested) === 0) {
      const undone = host.listener.next(EventName.StateResyncRequested);
      const delayed = host.timer.delayed;
      if (host.timer.pendingWithin(Resources.sendUndoPause) > 0)
        host.timer.advance(Resources.sendUndoPause);
      else
        await BoundedWait.endAsync(Promise.race([undone, delayed]));
    }
  }

  private static async unsentAsync(host: CoreHost): Promise<number> {
    return (await host.approvals.listUnsentAnswersAsync()).length;
  }

  private static async waitingAsync(host: CoreHost, chat: Chat): Promise<number> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
  }

  private static async sentAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text).join("|");
  }

  private static async repliesAsync(host: CoreHost, chat: Chat): Promise<number> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider).length;
  }
}
