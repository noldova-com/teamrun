/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CompareOutcome } from "@noldova/checkpoints.protocol";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, TurnDetail } from "@noldova/teamrun.core";
import {
  type Chat, DetailKind, EventName, type Message, MessageDetail, MessageIdParams, MessageSendParams, MessageStatus, type Project, RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class OwedComparisonsTests {
  private static readonly REFUSED: string = "No program can start.";
  private static readonly LATER: number = 60 * 60 * 1_000;

  @TestMethod
  public async showsTheFilesOfAReplyThatAnUpdateStoppedAfterTheRestartInThePlaceOfTheNoteThatTheyWereNotCompared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    const before = await OwedComparisonsTests.replyAsync(host, stopped);
    const owed = await OwedComparisonsTests.rowsAsync(host);
    const told = OwedComparisonsTests.updatesOf(host, stopped);

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, stopped);
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(MessageStatus.Interrupted, before.status);
    Assert.isTrue(OwedComparisonsTests.hasNote(before, Resources.uncomparedWorkingTree));
    Assert.areEqual(1, owed);
    Assert.areEqual("made.txt", OwedComparisonsTests.filesOf(after));
    Assert.isFalse(OwedComparisonsTests.hasNote(after, Resources.uncomparedWorkingTree));
    Assert.isTrue(OwedComparisonsTests.hasNote(after, Resources.replyInterruptedByUpdate));
    Assert.areEqual(after.details.map((_, index) => index).join(), after.details.map(t => t.sequence).join());
    Assert.areEqual(told + 1, OwedComparisonsTests.updatesOf(host, stopped));
    Assert.areEqual(2, host.checkpoints.compares.length);
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
    Assert.isTrue(host.log.lines.includes(Resources.formatChangesComparedLater(stopped)));
  }

  @TestMethod
  public async leavesOutAFileWrittenAfterTheStopAlsoWhenTheReplyHadNamedItAndSaysThatFilesMayBeMissing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.adapter.steps = [new TurnDetail(DetailKind.Command, "named", { command: "named", status: "completed", files: ["named.txt"] }, "named")];
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n", "named.txt": "one\n" });
    OwedComparisonsTests.writeLater(project, "named.txt");
    OwedComparisonsTests.writeLater(project, "late.txt");

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, stopped);

    Assert.areEqual("made.txt", OwedComparisonsTests.filesOf(after));
    Assert.isTrue(OwedComparisonsTests.hasNote(after, Resources.incompleteWorkingTreeEvidence));
    Assert.isFalse(JSON.stringify(after.toJson()).includes("late.txt"));
  }

  @TestMethod
  public async doesNotListAgainAFileTheReplysOwnChangeAlreadyTold(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.adapter.steps = [new TurnDetail(DetailKind.FileChange, "told", { files: [join(project.rootPath, "told.txt")], status: "completed" }, "told")];
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n", "told.txt": "one\n" });

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual("told,made.txt", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped)));
  }

  @TestMethod
  public async listsAFileWhoseNameDiffersOnlyInCaseFromOneTheReplyToldWhereTheFolderKeepsThemApart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.adapter.steps = [new TurnDetail(DetailKind.FileChange, "told", { files: [join(project.rootPath, "Cart.ts")], status: "completed" }, "told")];
    writeFileSync(join(project.rootPath, "Notes.md"), "kept\n");
    const isOneName = existsSync(join(project.rootPath, "notes.md"));
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "Cart.ts": "one\n", "cart.ts": "two\n" });

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(isOneName ? "told" : "told,cart.ts", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped)));
  }

  @TestMethod
  @TestData("failure")
  @TestData("refusal")
  @TestData("folder")
  @TestData("checkpoints")
  public async keepsTheNoteAndAsksOnlyOnceWhenTheComparisonAfterTheRestartGivesNothing(reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    if (reason === "failure")
      host.checkpoints.compareError = new Error(OwedComparisonsTests.REFUSED);
    if (reason === "refusal")
      host.checkpoints.compareOutcome = CompareOutcome.CheckpointMissing;
    if (reason === "folder")
      rmSync(project.rootPath, { recursive: true });

    await (await OwedComparisonsTests.startAgainAsync(host, reason !== "checkpoints")).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, stopped);

    Assert.areEqual("", OwedComparisonsTests.filesOf(after));
    Assert.isTrue(OwedComparisonsTests.hasNote(after, Resources.uncomparedWorkingTree));
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
    Assert.areEqual(reason === "checkpoints" ? 1 : 2, host.checkpoints.compares.length);
  }

  @TestMethod
  public async comparesAtTheStartAfterWhenTheRuntimeStopsWhileItCompares(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(await host.openProjectAsync("one")), await host.createChatAsync(await host.openProjectAsync("two"))];
    const stopped = [await OwedComparisonsTests.stopAsync(host, first, { "a.txt": "a\n" })];
    const engine = await OwedComparisonsTests.startAgainAsync(host, false, false);
    stopped.push(await OwedComparisonsTests.stopAsync(host, second, { "b.txt": "b\n" }, engine));
    host.checkpoints.holds = "compare";
    const compares = host.checkpoints.compares.length;

    const cut = await OwedComparisonsTests.startAgainAsync(host);
    await host.until("the comparison", () => host.checkpoints.compares.length === compares + 1);
    await cut.shutdown();
    const kept = await OwedComparisonsTests.rowsAsync(host);
    host.checkpoints.holds = null;
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(2, kept);
    const files = await Promise.all(stopped.map(async t => OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, t))));
    Assert.areEqual("a.txt,b.txt", files.join());
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
  }

  @TestMethod
  @TestData("given up")
  @TestData("given up at once")
  @TestData("restarted")
  public async keepsAnOwedComparisonThatTheNextUpdateRefusesUntilThatUpdateIsOver(end: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const stopped = await OwedComparisonsTests.stopAsync(host, await host.createChatAsync(), { "made.txt": "one\n" });
    const refused = Promise.withResolvers<void>();
    host.checkpoints.compareGate = refused.promise;
    const engine = await OwedComparisonsTests.startAgainAsync(host);
    await host.until("the comparison", () => host.checkpoints.compares.length === 2);
    host.checkpoints.compareGate = null;

    engine.prepareUpdate();
    if (end === "given up at once")
      await engine.giveUpUpdateAsync();
    refused.reject(new Error(OwedComparisonsTests.REFUSED));
    await new Promise(resolve => setImmediate(resolve));
    if (end === "given up")
      await engine.giveUpUpdateAsync();
    if (end === "restarted")
      await engine.shutdown();
    await engine.waitForIdle();
    const files = OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped));
    const owed = await OwedComparisonsTests.rowsAsync(host);
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(end === "restarted" ? "" : "made.txt", files);
    Assert.areEqual(end === "restarted" ? 1 : 0, owed);
    Assert.areEqual("made.txt", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped)));
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async holdsANewReplyInTheFolderUntilTheComparisonIsDoneAndNoneElsewhere(isInside: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    const gate = Promise.withResolvers<void>();
    host.checkpoints.compareGate = gate.promise;
    const engine = await OwedComparisonsTests.startAgainAsync(host);
    await host.until("the comparison", () => host.checkpoints.compares.length === 2);
    host.checkpoints.compareGate = null;
    host.adapter.holdUntilAbort = false;
    host.adapter.writeFiles = { "next.txt": "two\n" };
    const near = isInside ? await host.createChatAsync(await host.openProjectAsync(join("alpha", "inner"))) : chat;
    const waiting = await OwedComparisonsTests.askAsync(host, near, engine);
    await host.until("the new reply's checkpoint", () => OwedComparisonsTests.checkpointEventsOf(host, waiting) === EventName.ReplyCheckpointStarted);
    const elsewhere = await OwedComparisonsTests.askAsync(host, await host.createChatAsync(await host.openProjectAsync("beta")), engine);
    await host.until("the reply elsewhere", async () => (await OwedComparisonsTests.replyAsync(host, elsewhere)).status === MessageStatus.Completed);
    const captures = host.checkpoints.captures.length;
    const shown = OwedComparisonsTests.checkpointEventsOf(host, waiting);

    gate.resolve();
    await engine.waitForIdle();

    Assert.areEqual(2, captures);
    Assert.areEqual(3, host.checkpoints.captures.length);
    Assert.areEqual(EventName.ReplyCheckpointStarted, shown);
    Assert.areEqual([EventName.ReplyCheckpointStarted, EventName.ReplyCheckpointEnded].join(), OwedComparisonsTests.checkpointEventsOf(host, waiting));
    Assert.areEqual("made.txt", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped)));
    Assert.isTrue(OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, waiting)).endsWith("next.txt"));
  }

  @TestMethod
  public async letsThePersonStopAReplyThatWaitsForTheComparison(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    host.checkpoints.holds = "compare";
    const engine = await OwedComparisonsTests.startAgainAsync(host);
    const waiting = await OwedComparisonsTests.askAsync(host, chat, engine);
    await host.until("the new reply's checkpoint", () => OwedComparisonsTests.checkpointEventsOf(host, waiting) === EventName.ReplyCheckpointStarted);

    await engine.cancelAsync(new MessageIdParams(waiting));
    const ended = await OwedComparisonsTests.replyAsync(host, waiting);
    await engine.shutdown();

    Assert.areEqual(MessageStatus.Cancelled, ended.status);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual([EventName.ReplyCheckpointStarted, EventName.ReplyCheckpointEnded].join(), OwedComparisonsTests.checkpointEventsOf(host, waiting));
  }

  @TestMethod
  public async letsGoOfTheComparisonOfADeletedReplyAndOfOneThatRunsAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const deleted = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE owedComparisons SET replyId = 'gone'"));
    const engine = await OwedComparisonsTests.startAgainAsync(host);
    await engine.waitForIdle();
    const compares = host.checkpoints.compares.length;
    host.adapter.detailTexts = [];
    const again = await OwedComparisonsTests.stopAsync(host, chat, {}, engine);
    const waits = await OwedComparisonsTests.replyAsync(host, again);
    const owed = await OwedComparisonsTests.rowsAsync(host);
    host.adapter.holdUntilAbort = false;
    host.adapter.detailTexts = ["Done"];
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(1, compares);
    Assert.areEqual("", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, deleted)));
    Assert.areEqual(MessageStatus.Pending, waits.status);
    Assert.areEqual(1, owed);
    Assert.areEqual(MessageStatus.Completed, (await OwedComparisonsTests.replyAsync(host, again)).status);
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
  }

  @TestMethod
  @TestData("given up")
  @TestData("given up at once")
  @TestData("stopped")
  @TestData("restarted")
  public async holdsTheEndOfAReplyWhileAnUpdateIsPreparedAndComparesItOnceTheUpdateIsOver(end: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.writeFiles = { "made.txt": "one\n" };
    host.adapter.steps = [() => {
      host.engine.prepareUpdate();
      host.checkpoints.compareError = new Error(OwedComparisonsTests.REFUSED);
    }];
    const reply = await OwedComparisonsTests.askAsync(host, chat, host.engine);
    await host.until("the refused comparison", () => host.checkpoints.compares.length === 1);
    if (end !== "given up at once")
      await new Promise(resolve => setImmediate(resolve));
    const isGivenUp = end.startsWith("given up");
    host.checkpoints.compareError = isGivenUp ? null : host.checkpoints.compareError;

    if (isGivenUp)
      await host.engine.giveUpUpdateAsync();
    if (end === "stopped")
      await host.engine.cancelAsync(new MessageIdParams(reply));
    if (end === "restarted")
      await host.engine.shutdown();
    await host.engine.waitForIdle();
    const ended = await OwedComparisonsTests.replyAsync(host, reply);
    const owed = await OwedComparisonsTests.rowsAsync(host);
    host.checkpoints.compareError = null;
    host.adapter.steps = [];
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.areEqual(isGivenUp ? "made.txt" : "", OwedComparisonsTests.filesOf(ended));
    Assert.areEqual(end === "restarted" ? 1 : 0, owed);
    Assert.areEqual(end === "stopped" ? "" : "made.txt", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, reply)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async comparesAReplyWhoseTurnFailsAsTheUpdateStopsItOnlyWhenItHadDoneSomething(isWorked: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const closing = Promise.withResolvers<void>();
    host.adapter.steps = [...isWorked ? [new TurnDetail(DetailKind.Reasoning, "Thinking", null, "r1")] : [], async () => {
      writeFileSync(join(project.rootPath, "made.txt"), "one\n");
      await closing.promise;
      throw new Error("The connection closed.");
    }];
    const reply = await OwedComparisonsTests.askAsync(host, chat, host.engine);
    await host.adapter.requested(1);
    host.engine.prepareUpdate();
    const closed = host.engine.shutdown();
    closing.resolve();
    await closed;
    const owed = await OwedComparisonsTests.rowsAsync(host);
    host.adapter.steps = [];
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, reply);

    Assert.areEqual(isWorked ? 1 : 0, owed);
    Assert.areEqual(isWorked ? MessageStatus.Interrupted : MessageStatus.Completed, after.status);
    Assert.areEqual(isWorked, OwedComparisonsTests.hasNote(after, Resources.formatOutsideChanges(["made.txt"])));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async comparesAReplyWhoseTurnFailedOverARefusedProgramBeforeTheUpdateStoppedIt(isGivenUp: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.steps = [new TurnDetail(DetailKind.Reasoning, "Thinking", null, "r1"), () => {
      writeFileSync(join(project.rootPath, "made.txt"), "one\n");
      host.engine.prepareUpdate();
      host.engine.noteProgramRefused("fake", providerId);
      host.checkpoints.compareError = new Error(OwedComparisonsTests.REFUSED);
      throw new Error("The connection closed.");
    }];
    const reply = await OwedComparisonsTests.askAsync(host, chat, host.engine);
    await host.until("the refused comparison", () => host.checkpoints.compares.length === 1);
    await new Promise(resolve => setImmediate(resolve));
    if (isGivenUp) {
      host.checkpoints.compareError = null;
      await host.engine.giveUpUpdateAsync();
    }
    else
      await host.engine.shutdown();
    await host.engine.waitForIdle();
    const ended = await OwedComparisonsTests.replyAsync(host, reply);
    const owed = await OwedComparisonsTests.rowsAsync(host);
    host.checkpoints.compareError = null;
    host.adapter.steps = [];
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, reply);

    Assert.areEqual(MessageStatus.Interrupted, ended.status);
    Assert.isTrue(OwedComparisonsTests.hasNote(ended, Resources.replyInterruptedByUpdate));
    Assert.areEqual(isGivenUp ? 0 : 1, owed);
    Assert.areEqual(isGivenUp, OwedComparisonsTests.hasNote(ended, Resources.formatOutsideChanges(["made.txt"])));
    Assert.isTrue(OwedComparisonsTests.hasNote(after, Resources.formatOutsideChanges(["made.txt"])));
  }

  @TestMethod
  public async dropsTheComparisonsOfARestoredBackup(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const stopped = await OwedComparisonsTests.stopAsync(host, await host.createChatAsync(), { "made.txt": "one\n" });

    await (await OwedComparisonsTests.startAgainAsync(host, true, true, new Date())).waitForIdle();

    Assert.areEqual(1, host.checkpoints.compares.length);
    Assert.areEqual(0, await OwedComparisonsTests.rowsAsync(host));
    Assert.isTrue(OwedComparisonsTests.hasNote(await OwedComparisonsTests.replyAsync(host, stopped), Resources.uncomparedWorkingTree));
  }

  @TestMethod
  public async keepsTheNoteAndGoesOnWhenTheComparisonCannotBeKeptOrRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE owedComparisons"));
    const stopped = await OwedComparisonsTests.stopAsync(host, chat, { "made.txt": "one\n" });
    host.adapter.holdUntilAbort = false;
    const engine = await OwedComparisonsTests.startAgainAsync(host);
    const next = await OwedComparisonsTests.askAsync(host, chat, engine);
    await engine.waitForIdle();

    Assert.isTrue(OwedComparisonsTests.hasNote(await OwedComparisonsTests.replyAsync(host, stopped), Resources.uncomparedWorkingTree));
    Assert.areEqual(MessageStatus.Completed, (await OwedComparisonsTests.replyAsync(host, next)).status);
    Assert.isTrue(host.log.lines.some(t => t.startsWith("TeamRun couldn't note that the files the reply ending in")));
    Assert.isTrue(host.log.lines.some(t => t.startsWith("TeamRun couldn't read which stopped replies")));
  }

  @TestMethod
  public async keepsTheComparisonForTheNextStartWhenItsResultCannotBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const stopped = await OwedComparisonsTests.stopAsync(host, await host.createChatAsync(), { "made.txt": "one\n" });
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER held BEFORE DELETE ON owedComparisons BEGIN SELECT RAISE(ABORT, 'held'); END"));
    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const before = await OwedComparisonsTests.replyAsync(host, stopped);
    await connection.executeAsync(new SqlQuery("DROP TRIGGER held"));

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();

    Assert.isTrue(OwedComparisonsTests.hasNote(before, Resources.uncomparedWorkingTree));
    Assert.areEqual("made.txt", OwedComparisonsTests.filesOf(await OwedComparisonsTests.replyAsync(host, stopped)));
  }

  @TestMethod
  public async takesOnlyTheNoteOutWhenNothingChangedAndKeepsEachNestedStepUnderItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.steps = [new TurnDetail(DetailKind.Command, "ls", { command: "ls", status: "completed" }, "c1")];
    const stopped = await OwedComparisonsTests.stopAsync(host, await host.createChatAsync(), {});
    const reply = await OwedComparisonsTests.replyAsync(host, stopped);
    const now = new Date().toISOString();
    const count = reply.details.length;
    await host.messages.updateAsync(reply.withDetails([...reply.details, new MessageDetail(count, DetailKind.Command, "late", null, now),
      new MessageDetail(count + 1, DetailKind.Note, "under late", null, now, count), new MessageDetail(count + 2, DetailKind.Note, "under ls", null, now, 0)]));

    await (await OwedComparisonsTests.startAgainAsync(host)).waitForIdle();
    const after = await OwedComparisonsTests.replyAsync(host, stopped);

    Assert.areEqual(count + 2, after.details.length);
    Assert.areEqual(after.details.map((_, index) => index).join(), after.details.map(t => t.sequence).join());
    Assert.areEqual("late,ls", ["under late", "under ls"].map(t => {
      const parent = after.details.find(u => u.text === t)?.parentSequence;
      return after.details.find(u => u.sequence === parent)?.text;
    }).join());
    Assert.isFalse(OwedComparisonsTests.hasNote(after, Resources.uncomparedWorkingTree));
  }

  private static async stopAsync(host: CoreHost, chat: Chat, files: Readonly<Record<string, string>>, engine: ChatEngine = host.engine): Promise<string> {
    host.adapter.writeFiles = files;
    host.adapter.holdUntilAbort = true;
    const before = host.adapter.requests.length;
    const reply = await OwedComparisonsTests.askAsync(host, chat, engine);
    await host.adapter.requested(before + 1);
    const texts = host.adapter.detailTexts;
    await host.until("the reply's steps", async () => {
      const details = (await OwedComparisonsTests.replyAsync(host, reply)).details;
      return texts.every(t => details.some(u => u.text === t));
    });
    engine.prepareUpdate();
    host.checkpoints.compareError = new Error(OwedComparisonsTests.REFUSED);
    await engine.shutdown();
    host.checkpoints.compareError = null;
    host.adapter.steps = [];
    return reply;
  }

  private static async startAgainAsync(
    host: CoreHost, hasCheckpoints: boolean = true, reconciles: boolean = true, restoredFrom: Date | null = null
  ): Promise<ChatEngine> {
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log, undefined, null, null, null, hasCheckpoints || !reconciles ? host.checkpoints : null);
    if (!Object.isNull(restoredFrom))
      await engine.settleRestoredAsync(restoredFrom, () => Promise.resolve());
    if (reconciles)
      await engine.reconcileAsync();
    return engine;
  }

  private static async askAsync(host: CoreHost, chat: Chat, engine: ChatEngine): Promise<string> {
    const params = await host.askAsync(new MessageSendParams(chat.id, "Go on", null, null), new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id);
    return Listed.at((await engine.sendAsync(params)).replies, 0).id;
  }

  private static async replyAsync(host: CoreHost, id: string): Promise<Message> {
    const reply = await host.messages.findAsync(id);
    Assert.isNotNull(reply);
    return reply;
  }

  private static async rowsAsync(host: CoreHost): Promise<number> {
    return (await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedComparisons))).length;
  }

  private static updatesOf(host: CoreHost, id: string): number {
    return host.listener.events.filter(t => t.name === EventName.MessageUpdated && JSON.stringify(t.payload).includes(id)).length;
  }

  private static checkpointEventsOf(host: CoreHost, id: string): string {
    return host.listener.events.filter(t => (t.name === EventName.ReplyCheckpointStarted || t.name === EventName.ReplyCheckpointEnded)
      && JSON.stringify(t.payload).includes(id)).map(t => t.name).join();
  }

  private static hasNote(reply: Message, text: string): boolean {
    return reply.details.some(t => t.kind === DetailKind.Note && t.text === text);
  }

  private static filesOf(reply: Message): string {
    return reply.details.filter(t => t.kind === DetailKind.FileChange).map(t => t.text.replace(Resources.formatWorkingTreeChanges(""), "")).join();
  }

  private static writeLater(project: Project, name: string): void {
    const path = join(project.rootPath, name);
    writeFileSync(path, "later\n");
    const time = new Date(Date.now() + OwedComparisonsTests.LATER);
    utimesSync(path, time, time);
  }
}
