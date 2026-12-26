/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { InstructionsService, Resources, TurnOutcome } from "@noldova/teamrun.core";
import { DetailKind, Harness, InstructionEditParams, InstructionKey, type Message, MessageAuthor, MessageStatus, ProviderEnabledParams, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { AskedAcross } from "../../fixtures/asked-across.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class UnreachedLinesTests {
  @TestMethod
  public async tellsTheTeammateWithANewTurnThatItsLineForTheOneThatWroteFromAnotherChatReachedNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");

    await asked.runAsync();

    const [, reply, wake, told] = await asked.answersAsync();
    Assert.isDefined(reply);
    Assert.isDefined(wake);
    Assert.isDefined(told);
    const text = [
      "Your last reply had a line for Alice, and it reached no one: a line that starts with `@<name>` "
        + "never reaches a teammate that wrote to you from another chat, and in an Organization chat it starts no one.",
      "TeamRun sent nothing. If it should arrive, send it with `teamrun_send_message`, or with `teamrun_message_report` to one of your direct reports: "
        + `@Alice is in chat ${asked.asking.id}. If your mode refuses that, say so to the person. If nothing needs to arrive, end your turn.`
    ].join("\n\n");
    const task = { kind: "unreached", name: "Alice", ending: null, text: null, teammateName: "Bob", unreachedIds: [asked.alice.id] };
    Assert.areEqual(JSON.stringify([MessageAuthor.User, null, "TeamRun", text]),
      JSON.stringify([wake.author, wake.sender?.teammateId, wake.sender?.name, wake.details[0]?.text]));
    Assert.areEqual(JSON.stringify([asked.bob.id, wake.id, MessageStatus.Completed, DetailKind.Note, Resources.unreachedNote, { source: "wakeReceived", wakeTask: task }]),
      JSON.stringify([told.teammateId, told.inReplyTo, told.status, told.details[0]?.kind, told.details[0]?.text, told.details[0]?.payload]));
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes(`From TeamRun: ${text}`), Listed.at(host.adapter.requests, 2).prompt);
    Assert.areEqual("Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
    Assert.areEqual(2, (await asked.askersAsync()).length);
  }

  @TestMethod
  public async tellsAChatsDefaultTeammateTooUnderItsProvidersName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.asksDefault = true;
    asked.laterText = "@Alice once more: the login fix is in.";

    await asked.runAsync();

    const [reply, wake, told, ...rest] = (await asked.answersAsync()).slice(1);
    Assert.areEqual(JSON.stringify([null, "@Alice the login fix is in.", 1]), JSON.stringify([reply?.teammateId, reply?.details[0]?.text, reply?.details.length]));
    Assert.isTrue(wake?.details[0]?.text.includes("had a line for Alice, and") === true, wake?.details[0]?.text);
    Assert.areEqual(JSON.stringify([null, MessageStatus.Completed, Resources.unreachedNote]), JSON.stringify([told?.teammateId, told?.status, told?.details[0]?.text]));
    Assert.areEqual(host.adapter.descriptor.displayName, JsonReader.fromValue(told?.details[0]?.payload).readObject("wakeTask").readString("teammateName"));
    Assert.areEqual("0 Unreached Delivered", `${rest.length} ${await UnreachedLinesTests.wakesAsync(host)}`);
  }

  @TestMethod
  public async tellsItInThePersonsOwnWordsWhenTheyEditedThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await new InstructionsService(host.context, host.events).editAsync(new InstructionEditParams(InstructionKey.WakeUnreached, "{teammates} got nothing: {chats}."));
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");

    await asked.runAsync();

    Assert.areEqual(`Alice got nothing: @Alice is in chat ${asked.asking.id}.`, Listed.at(await asked.answersAsync(), 2).details[0]?.text);
  }

  @TestMethod
  @TestData("Tell @Alice that the fix is in.")
  @TestData("> @Alice is it in?\n\nThe fix is in.")
  @TestData("`@Alice` is how you address her.")
  @TestData("```\n@Alice the fix is in.\n```")
  @TestData("The fix is in.")
  @TestData("@Bob the fix is in.")
  @TestData("@Nobody the fix is in.")
  public async tellsNothingWhenNoLineAddressesTheTeammateThatWrote(text: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, text);

    await asked.runAsync();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(String.empty, await UnreachedLinesTests.wakesAsync(host));
  }

  @TestMethod
  public async tellsNothingWhenTheReplyGoesBackByItselfToTheTeammateThatAskedToBeWoken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.", true);

    await asked.runAsync();

    Assert.areEqual(String.empty, await UnreachedLinesTests.wakesAsync(host));
    Assert.areEqual(2, (await asked.answersAsync()).length);
    Assert.areEqual(4, (await asked.askersAsync()).length);
  }

  @TestMethod
  public async tellsNothingWhenTheSameReplySentTheTeammateAMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.sendsBack = true;

    await asked.runAsync();

    Assert.areEqual(2, (await asked.answersAsync()).length);
    Assert.areEqual(String.empty, await UnreachedLinesTests.wakesAsync(host));
  }

  @TestMethod
  public async tellsNothingAfterAReplyThatFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.outcome = TurnOutcome.Failed;

    await asked.runAsync();

    Assert.areEqual(MessageStatus.Failed, Listed.at(await asked.answersAsync(), 1).status);
    Assert.areEqual(String.empty, await UnreachedLinesTests.wakesAsync(host));
  }

  @TestMethod
  public async letsATeammateThatDidNotWriteJoinAndAnswerAndTellsOnlyOfTheOneThatDid(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Carol please check it.\n@Alice the login fix is in.");

    await asked.runAsync();

    const chat = await asked.answersAsync();
    Assert.areEqual([asked.bob.id, asked.carol.id, asked.bob.id].join(), UnreachedLinesTests.repliesIn(chat).map(t => t.teammateId).join());
    Assert.areEqual("Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
    const notice = Listed.at(chat.filter(t => t.author === MessageAuthor.User), 1).details[0]?.text ?? String.empty;
    Assert.isTrue(notice.includes("had a line for Alice, and") && !notice.includes("Carol"), notice);
  }

  @TestMethod
  public async namesEveryTeammateItsLinesDidNotReachInOneNoticeWithEachChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice and @Carol the login fix is in.");
    asked.steersCarol = true;

    await asked.runAsync();

    const notices = (await asked.answersAsync()).filter(t => t.author === MessageAuthor.User && t.sender?.name === "TeamRun").map(t => t.details[0]?.text ?? String.empty);
    Assert.areEqual(1, notices.length, notices.join("|"));
    Assert.isTrue(notices[0]?.includes("had a line for Alice and Carol, and") === true, notices[0]);
    Assert.isTrue(notices[0]?.includes(`@Alice is in chat ${asked.asking.id}, @Carol is in chat ${asked.third.id}.`) === true, notices[0]);
  }

  @TestMethod
  public async tellsOfALineThatReachedNoOneAndOfATeammateThatDidNotStartInOneNotice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Carol please check it.\n@Alice the login fix is in.");
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(new TeammateUpdateParams(asked.carol.id, asked.carol.name, asked.carol.role, other.id, Harness.Provider, null, null));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(other.id, false));

    await asked.runAsync();

    const notices = (await asked.answersAsync()).filter(t => t.author === MessageAuthor.User && t.sender?.name === "TeamRun").map(t => t.details[0]?.text ?? String.empty);
    Assert.areEqual(1, notices.length, notices.join("|"));
    Assert.isTrue(notices[0]?.includes("had a line for Alice, and") === true, notices[0]);
    Assert.isTrue(notices[0]?.includes("\n\nYour last reply handed work to Carol, and nobody took it. Carol didn't start: its provider is turned off.") === true, notices[0]);
    Assert.areEqual("Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
  }

  @TestMethod
  public async saysWhyATeammateDidNotStartInThePersonsOwnWordsWhenTheyEditedThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await new InstructionsService(host.context, host.events).editAsync(new InstructionEditParams(InstructionKey.WakeUnstarted, "No answer from {teammates}. {reasons}"));
    const asked = await AskedAcross.createAsync(host, "@Carol please check it.");
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(new TeammateUpdateParams(asked.carol.id, asked.carol.name, asked.carol.role, other.id, Harness.Provider, null, null));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(other.id, false));

    await asked.runAsync();

    const notices = (await asked.answersAsync()).filter(t => t.author === MessageAuthor.User && t.sender?.name === "TeamRun").map(t => t.details[0]?.text ?? String.empty);
    Assert.areEqual("No answer from Carol. Carol didn't start: its provider is turned off.", notices.join("|"));
  }

  @TestMethod
  public async givesTheTurnANoticeStartedNoNoticeOfItsOwnAndLetsItsLineBringNoOneIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.laterText = "@Alice once more: the login fix is in.";

    await asked.runAsync();

    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
    Assert.areEqual([asked.bob.id, asked.bob.id].join(), UnreachedLinesTests.repliesIn(await asked.answersAsync()).map(t => t.teammateId).join());
  }

  @TestMethod
  public async givesTheTurnANoticeStartedNoNoticeForTheOneWhoseUrgentMessageItTookInEither(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.steersCarolLater = true;
    asked.laterText = "@Carol it is in.";

    await asked.runAsync();

    Assert.areEqual("Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
  }

  @TestMethod
  public async countsTheNoticesTurnTowardTheLimitOfTurnsAndSaysThatTheChainStopped(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 4, undefined, null, true, undefined, undefined, () => 2);
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");

    await asked.runAsync();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("Unreached Undeliverable", await UnreachedLinesTests.wakesAsync(host));
    Assert.areEqual(Resources.formatChainTurnsStopped(2), Listed.at(await asked.answersAsync(), -1).details[1]?.text);
  }

  @TestMethod
  public async givesATeammateThatWaitsForTheReplyItsAnswerAndNotTheNoticesTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "@Alice the login fix is in.");
    asked.laterText = "Sent it to her.";
    asked.watchesFromThird = true;

    await asked.runAsync();
    await host.until("the turn of the one that waits", async () => (await asked.thirdsAsync()).length === 4);
    await host.engine.waitForIdle();

    const woken = Listed.at(await asked.thirdsAsync(), 2).details[0]?.text ?? String.empty;
    Assert.isTrue(woken.includes("@Alice the login fix is in.") && !woken.includes("Sent it to her."), woken);
  }

  @TestMethod
  public async startsATurnOfItsOwnForEachNoticeThatWaitedAtTheStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await AskedAcross.createAsync(host, "The login fix is in.");
    await asked.runAsync();
    const reply = Listed.at(await asked.answersAsync(), 1);
    await UnreachedLinesTests.insertAsync(host, reply, "w1");
    await UnreachedLinesTests.insertAsync(host, reply, "w2");

    await host.engine.reconcileAsync();
    await host.adapter.requested(4);
    await host.engine.waitForIdle();

    const [wake, told] = (await asked.answersAsync()).slice(2);
    Assert.areEqual(JSON.stringify(["It reached no one.", asked.bob.id, MessageStatus.Completed, Resources.unreachedNote]),
      JSON.stringify([wake?.details[0]?.text, told?.teammateId, told?.status, told?.details[0]?.text]));
    Assert.areEqual("Unreached Delivered,Unreached Delivered", await UnreachedLinesTests.wakesAsync(host));
  }

  private static repliesIn(chat: readonly Message[]): readonly Message[] {
    return chat.filter(t => t.author === MessageAuthor.Provider);
  }

  private static async wakesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT json_extract(json, '$.kind') || ' ' || state AS told FROM chatWakes WHERE json_extract(json, '$.kind') = 'Unreached' ORDER BY id")))
      .map(t => t.readString("told")).join();
  }

  private static async insertAsync(host: CoreHost, reply: Message, id: string): Promise<void> {
    const json = { id, kind: "Unreached", chatId: reply.chatId, sourceMessageId: reply.id, watchedChatId: reply.chatId, watchedIds: [reply.id], state: "Ready",
      text: "It reached no one.", hop: 1, createdAt: "t", turns: 3, view: { kind: "unreached", name: "Alice", ending: null, text: null, teammateName: "Bob" } };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, 'Ready', ?, 't')",
      [json.id, json.chatId, JSON.stringify(json)]));
    ChangeSignal.notify();
  }
}
