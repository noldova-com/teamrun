/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ChangeOperation, DataException } from "@noldova/context.data";
import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ServiceException } from "@noldova/teamrun.services";
import { ChangeEntity, FolderState, MessagesService, Resources, StepPace } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  ChatFolderAttachParams,
  ChatPlanFirstParams,
  ChatIdParams,
  ContextUsage,
  ChatCreateParams,
  ChatMemberParams,
  ChatSearchParams,
  ContentClip,
  type ContentRange,
  type CutRange,
  DetailKind,
  ErrorCode,
  Harness,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessageDetailsPageParams,
  MessageListParams,
  type MessagePage,
  MessagePageParams,
  Resources as ProtocolResources,
  MessageStatus,
  ObservedSettings,
  PlanStepStatus,
  Provenance,
  RequestedSettings,
  type ReplyPage,
  ReplyPanel,
  ReplyPlan,
  ReplyUsage,
  TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { LastReplies } from "../../fixtures/last-replies.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { MessageChangeHost } from "../../fixtures/message-change-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { PlanReplies } from "../../fixtures/plan-replies.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";

@TestClass
export class MessagesServiceTests {
  private static readonly step: string = JSON.stringify(new MessageDetail(7, DetailKind.Text, "More", null, "t").toJson());
  private static readonly budgetScale: number = 64;

  @TestMethod
  public async pagesMatchingRepliesWithSmallSummariesAndExclusiveCursors(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const activity: number[] = [];
    const changes: number[] = [];
    for (let i = 0; i < 180; i++) {
      const details = [new MessageDetail(0, DetailKind.Text, "answer".repeat(100), null, "t")];
      if (i % 3 === 0) {
        details.push(new MessageDetail(1, DetailKind.Command, "$ run\n" + "output".repeat(1000), null, "t"));
        activity.push(i);
      }
      if (i % 10 === 0) {
        details.push(new MessageDetail(2, DetailKind.FileChange, "changes", { source: "workingTree", changes: [{ path: "a.ts", diff: "-old\n+new" }] }, "t"));
        changes.push(i);
      }
      await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, i, MessageStatus.Running).withDetails(details).withStatus(MessageStatus.Completed, "t2"));
    }
    for (const [panel, sequences] of [[ReplyPanel.Activity, activity], [ReplyPanel.Changes, changes]] as const) {
      const newest = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 5), panel);
      Assert.areEqual(sequences.slice(-5).toReversed().join(","), newest.replies.map(t => t.preview.sequence).join(","));
      Assert.isTrue(newest.hasEarlier);
      Assert.isFalse(newest.hasLater);
      const cursor = newest.replies.at(-1)?.preview.sequence ?? 0;
      const older = await host.messages.replyPageAsync(new MessagePageParams(chat.id, cursor, null, 5), panel);
      Assert.areEqual(sequences.slice(-10, -5).toReversed().join(","), older.replies.map(t => t.preview.sequence).join(","));
      Assert.isTrue(older.hasLater);
      const newer = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, older.replies[0]?.preview.sequence ?? 0, 2), panel);
      Assert.areEqual(sequences.slice(-5, -3).toReversed().join(","), newer.replies.map(t => t.preview.sequence).join(","));
      Assert.isTrue(newer.hasEarlier);
      Assert.isTrue(newer.hasLater);
      const earliest = await host.messages.replyPageAsync(new MessagePageParams(chat.id, 1, null, 50), panel);
      Assert.areEqual(1, earliest.replies.length);
      Assert.isFalse(earliest.hasEarlier);
      const empty = await host.messages.replyPageAsync(new MessagePageParams(chat.id, 0, null, 50), panel);
      Assert.areEqual(0, empty.replies.length);
      Assert.isFalse(empty.hasLater);
      Assert.isFalse(JSON.stringify(newest.toJson()).includes("outputoutput"));
      Assert.isFalse(JSON.stringify(newest.toJson()).includes("-old"));
    }
  }

  @TestMethod
  public async matchesClaudeEditsAndExcludesOtherChatsImagesAndMalformedChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const details = [new MessageDetail(0, DetailKind.FileChange, "Bad changes", { changes: ["junk", 5, {}, { path: " " }] }, "t"),
      new MessageDetail(1, DetailKind.Note, "Image", { itemType: "imageGeneration" }, "t"),
      new MessageDetail(2, DetailKind.Error, "failed", null, "t"),
      new MessageDetail(3, DetailKind.FileChange, "Write", { tool: "Write", input: { file_path: "x", content: "a\nb" } }, "t")];
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails(details));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 2, MessageStatus.Running).withDetails(details.slice(1, 2)).withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 3, "text"));
    const page = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), ReplyPanel.Changes);
    Assert.areEqual(1, page.replies.length);
    Assert.areEqual(2, page.replies[0]?.files[0]?.additions);
    Assert.areEqual(1, (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), ReplyPanel.Activity)).replies.length);
    Assert.areEqual(0, (await host.messages.replyPageAsync(new MessagePageParams("different", null, null, 50), ReplyPanel.Changes)).replies.length);
  }

  @TestMethod
  public async matchesAClaudeNotebookEditByTheNotebookItNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const inputs: JsonValue[] = [{ notebook_path: "/elsewhere/n.ipynb", new_source: "a\nb" }, { file_path: "n.ipynb", new_source: "a" },
      { notebook_path: " ", new_source: "a" }, { notebook_path: 5 }];
    for (const [i, input] of inputs.entries())
      await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, i + 1, MessageStatus.Running)
        .withDetails([new MessageDetail(0, DetailKind.FileChange, "NotebookEdit", { tool: "NotebookEdit", input }, "t")]).withStatus(MessageStatus.Completed, "t2"));

    const page = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), ReplyPanel.Changes);

    Assert.areEqual("1", page.replies.map(t => t.preview.sequence).join());
    Assert.areEqual("/elsewhere/n.ipynb:update:2", page.replies[0]?.files.map(t => `${t.path}:${t.kind}:${t.additions}`).join());
  }

  @TestMethod
  public async pagesAChangesNoteAsAChangeAndSaysWhetherAnEndedReplyOfTheChatRanACommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const ended = (chatId: string, sequence: number, details: readonly MessageDetail[]): Message =>
      MessagesServiceTests.reply(chatId, sequence, MessageStatus.Running).withDetails(details).withStatus(MessageStatus.Completed, "t2");
    const page = (chatId: string, panel: ReplyPanel): Promise<ReplyPage> => host.messages.replyPageAsync(new MessagePageParams(chatId, null, null, 50), panel);
    const command = new MessageDetail(0, DetailKind.Command, "> ls", { command: "ls", cwd: "/tmp" }, "t");
    const note = (outside: boolean): MessageDetail => new MessageDetail(1, DetailKind.Note, "Commands ran in /tmp", { source: "workingTree", changesNote: outside }, "t");
    await host.messages.insertAsync(ended(chat.id, 1, [new MessageDetail(0, DetailKind.FileChange, "Write", { tool: "Write", input: { file_path: "x", content: "a" } }, "t")]));
    await host.messages.insertAsync(new Message("msg-9", other.id, 1, MessageAuthor.User, null, MessageStatus.Completed, [command], null, "t", null, "t"));

    Assert.isFalse((await page(chat.id, ReplyPanel.Changes)).ranCommands);
    Assert.isFalse((await page(other.id, ReplyPanel.Changes)).ranCommands);
    await host.messages.insertAsync(MessagesServiceTests.reply(other.id, 2, MessageStatus.Running).withDetails([command]));
    Assert.isFalse((await page(other.id, ReplyPanel.Changes)).ranCommands);
    await host.messages.insertAsync(ended(chat.id, 3, [command, note(false)]));
    await host.messages.insertAsync(ended(chat.id, 4, [command, note(true)]));
    await host.messages.insertAsync(ended(other.id, 5, [command]));

    const changes = await page(chat.id, ReplyPanel.Changes);
    Assert.areEqual("reply-4,reply-1", changes.replies.map(t => t.preview.id).join(","));
    Assert.isTrue(changes.ranCommands);
    Assert.isFalse((await page(chat.id, ReplyPanel.Activity)).ranCommands);
    Assert.areEqual("0:true", [await page(other.id, ReplyPanel.Changes)].map(t => `${t.replies.length}:${t.ranCommands}`).join(","));
  }

  @TestMethod
  public async pagesTheRepliesWithAPlanAndLeavesAPlanAloneOutOfTheActivity(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plan = (sequence: number, payload: JsonValue): MessageDetail => new MessageDetail(sequence, DetailKind.Plan, "plan", payload, "t");
    const checklist = { steps: [{ text: "Read", status: "Pending", activeText: null }], explanation: null };
    const replies = [
      [new MessageDetail(0, DetailKind.Text, "answer", null, "t"), plan(1, { ...checklist, text: null })],
      [plan(0, { steps: [], explanation: null, text: "# Move the cache" })],
      [plan(0, { steps: [], explanation: null, text: " " }), plan(1, { steps: [], explanation: null })],
      [plan(0, { steps: [], explanation: null, text: 5 })],
      [plan(0, checklist), new MessageDetail(1, DetailKind.Command, "> ls", null, "t")]];
    for (const [i, details] of replies.entries())
      await host.messages.insertAsync(MessagesServiceTests.said(chat.id, i + 1, `teammate-${i + 1}`, MessageStatus.Running, null, details));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 6, "text"));
    const ids = async (panel: ReplyPanel): Promise<string> => (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), panel)).replies.map(t => t.preview.id).join(",");

    Assert.areEqual("reply-5,reply-2,reply-1", await ids(ReplyPanel.Plan));
    Assert.areEqual("reply-5", await ids(ReplyPanel.Activity));
    const page = await host.messages.replyPageAsync(new MessagePageParams(chat.id, 3, null, 1), ReplyPanel.Plan);
    Assert.areEqual("Move the cache", ReplyPlan.ofDetails(Listed.at(page.replies, 0).preview.details)?.title);
  }

  @TestMethod
  public async readsOnlyThePlanReplyOfAChatWithHundredsOfLargeRepliesWithoutPlansForItsPlanPage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plans = new PlanReplies(host);
    const steps = (count: number, length: number): MessageDetail[] => Array.from({ length: count }, (_, t) => new MessageDetail(t, DetailKind.Command, "x".repeat(length), null, "t"));
    const big = new Set([97, 195, 293, 391, 489, 587, 685, 783, 881, 961, 975, 989]);
    const messages = Array.from({ length: 990 }, (_, t) => t % 2 === 0
      ? MessagesServiceTests.userMessage(chat.id, t, "Go on.")
      : t === 1
        ? PlanReplies.reply(chat.id, t, MessageStatus.Cancelled, [PlanReplies.checklist(0, [PlanStepStatus.InProgress])], "ada")
        : PlanReplies.reply(chat.id, t, MessageStatus.Completed, big.has(t) ? steps(771, 45) : steps(13, 30), "ada"));
    await host.context.database.connection.runInTransactionAsync(async t => {
      for (const message of messages)
        await host.messages.insertAsync(message, t);
    });

    const reads = new Map<string, number>();
    const database = new DatabaseSync(join(host.directory.path, Resources.databaseFileName));
    let planned: string;
    try {
      database.function("countRead", { deterministic: false }, (id: SQLOutputValue): number => {
        const count = (reads.get(String(id)) ?? 0) + 1;
        reads.set(String(id), count);
        if (count > 2)
          throw new Error(`The Plan page read ${String(id)} a third time.`);
        return 1;
      });
      database.exec("CREATE TEMP VIEW messages AS SELECT * FROM main.messages WHERE countRead(id)");
      planned = database.prepare(Resources.formatReplyPageQuery(ReplyPanel.Plan, false)).all(chat.id, Resources.maximumReplySequence, -1, 51)
        .map(t => JsonReader.parse(String(t["json"])).readString("id")).join(",");
    }
    finally {
      database.close();
    }

    Assert.areEqual("reply-1", planned);
    Assert.areEqual("reply-1", [...reads.keys()].join(","));
    Assert.areEqual("reply-1", await plans.idsAsync(chat.id));
    Assert.areEqual(989, (await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50))).messages.at(-1)?.sequence);
  }

  @TestMethod
  public async namesThePagesRepliesThatAskedForAPermissionAlsoAnAnsweredOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const option = new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once);
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    for (const sequence of [0, 2]) {
      await host.messages.insertAsync(
        new Message(`m${sequence}`, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
      await host.messages.insertAsync(new Message(`r${sequence + 1}`, chat.id, sequence + 1, MessageAuthor.Provider, `m${sequence}`,
        MessageStatus.Completed, [], provenance, "t", "t", "t"));
    }
    const permission = new Approval("a1", "r1", ApprovalKind.Tool, "Bash", "Run", null, [option], ApprovalStatus.Pending, null, "t", null);
    await host.approvals.insertAsync(permission);
    await host.approvals.updateAsync(permission.withDecision("ok", "t2"));

    const read: string[] = [];
    for (const limit of [50, 3, 1])
      read.push((await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, limit))).askedReplyIds.join());

    Assert.areEqual("r1|r1|", read.join("|"));
  }

  @TestMethod
  public async readsFurtherIntoLargeMessagesForAPageWhoseStepsTheRuntimeShortens(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let sequence = 1; sequence <= 6; sequence++)
      await host.messages.insertAsync(PlanReplies.reply(chat.id, sequence, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Command, "x".repeat(MessagesServiceTests.scaledDown(ProtocolResources.messagePageLength)), null, "t")]));

    using _ = new StatementTrap(host.context.database.connection, t => MessagesServiceTests.withScaledDownBudgets(t));
    const plain = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50));
    const shortened = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50, true));

    Assert.areEqual("3,4,5,6 true", `${plain.messages.map(t => t.sequence).join(",")} ${String(plain.hasEarlier)}`);
    Assert.areEqual("1,2,3,4,5,6 false", `${shortened.messages.map(t => t.sequence).join(",")} ${String(shortened.hasEarlier)}`);
  }

  @TestMethod
  public async readsThePagesMessagesPastTheLengthItShortensWithoutTheirOlderStepsButWithTheirTexts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const long = ProtocolResources.messagePageLength - Resources.foldedStepsLength;
    const step = (sequence: number, length: number): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "x".repeat(length), null, "t");
    const details = [new MessageDetail(0, DetailKind.Text, "First I look.", null, "t"), step(1, long),
      new MessageDetail(2, DetailKind.Note, "Read", { tool: "Read", data: "d".repeat(Resources.foldedStepsLength) }, "t"),
      step(3, 100), new MessageDetail(4, DetailKind.Text, "Done.", null, "t")];
    for (let sequence = 1; sequence <= 36; sequence++)
      await host.messages.insertAsync(PlanReplies.reply(chat.id, sequence, MessageStatus.Completed,
        sequence === 2 || sequence === 35 ? [step(0, 100)] : details));
    const shownOf = (page: MessagePage): string => page.messages.filter(t => t.details.length !== details.length)
      .map(t => `${String(t.sequence)}:${t.details.map(u => u.sequence).join("")}${t.hasEarlierDetails ? "+" : String.empty}`).join(" ");

    const newest = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50, true));
    const before = await host.messages.pageAsync(new MessagePageParams(chat.id, 37, null, 35, true));
    const after = await host.messages.pageAsync(new MessagePageParams(chat.id, null, 0, 50, true));

    Assert.areEqual(`${Array.from({ length: 36 }, (_, index) => index + 1).join(",")} false`,
      `${newest.messages.map(t => t.sequence).join(",")} ${String(newest.hasEarlier)}`);
    Assert.areEqual("1:034+ 2:0 3:034+ 4:034+ 35:0", shownOf(newest));
    Assert.areEqual("2:0 3:034+ 4:034+ 35:0 true", `${shownOf(before)} ${String(before.hasEarlier)}`);
    Assert.areEqual("2:0 33:034+ 34:034+ 35:0 36:034+", shownOf(after));
    Assert.areEqual(Array.from({ length: 36 }, (_, index) => index + 1).join(","), after.messages.map(t => t.sequence).join(","));
  }

  @TestMethod
  public async readsVeryLargeRepliesWholeOnlyUpToTheBytesAPageShortensAndTheNewestHoweverLongItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const lengths = [12, 12, 40, 12, 12, 12];
    for (const [index, length] of lengths.entries())
      await host.messages.insertAsync(PlanReplies.reply(chat.id, index + 1, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Command, "x".repeat(length * MessagesServiceTests.scaledDown(ProtocolResources.messagePageLength)), null, "t"),
        new MessageDetail(1, DetailKind.Text, "Done.", null, "t")]));
    using _ = new StatementTrap(host.context.database.connection, t => MessagesServiceTests.withScaledDownBudgets(t));
    const wholeOf = async (before: number): Promise<string> => (await host.messages.pageAsync(new MessagePageParams(chat.id, before, null, 50, true))).messages
      .map(t => `${String(t.sequence)}:${String(t.details.length)}${t.hasEarlierDetails ? "+" : String.empty}`).join(" ");

    Assert.areEqual("1:1+ 2:1+ 3:1+ 4:1+ 5:2 6:2", await wholeOf(7));
    Assert.areEqual("1:1+ 2:1+ 3:2", await wholeOf(4));
    Assert.areEqual(String.empty, await wholeOf(1));
  }

  @TestMethod
  public async runsNoStatementOfAPageReadAfterTheOneItsCancelCameIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let sequence = 1; sequence <= 5; sequence++)
      await host.messages.insertAsync(PlanReplies.reply(chat.id, sequence, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Command, "x".repeat(sequence === 5 ? MessagesServiceTests.scaledDown(Resources.shortenedReadLength) : 1), null, "t")]));
    await host.context.messageShortening.whenEndedAsync();
    const open = PlanReplies.reply(chat.id, 6, MessageStatus.Running, [new MessageDetail(0, DetailKind.Text, "One.", null, "t")]);
    await host.messages.insertAsync(open);
    await host.messages.updateAsync(open);
    await host.messages.updateAsync(open.withDetails([...open.details, new MessageDetail(1, DetailKind.Text, "Two.", null, "t")]));
    const statements = [Resources.selectUnjoinedRepliesByChat, Resources.joinOpenReplySteps, Resources.deleteOpenReplySteps,
      Resources.selectNewestMessagesByChat, Resources.selectMessagesBeforeSequence, Resources.selectEarlierMessageExists, Resources.selectLaterMessageExists];
    let stop = new AbortController();
    let cancelledIn: string = String.empty;
    using trap = new StatementTrap(host.context.database.connection, t => {
      if (t.text === cancelledIn)
        setImmediate(() => stop.abort());
      return MessagesServiceTests.withScaledDownBudgets(t);
    });

    const last: string[] = [];
    for (const statement of statements) {
      cancelledIn = statement;
      stop = new AbortController();
      await Assert.throwsAsync(() => host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50, true), undefined, stop.signal), DOMException);
      last.push(Listed.at(trap.statements, trap.statements.length - 1));
    }
    cancelledIn = String.empty;
    const before = trap.count(Resources.selectMessagesBeforeSequence);
    await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50, true));
    const folded = trap.count(Resources.selectMessagesBeforeSequence) - before;

    Assert.areEqual(statements.join("\n"), last.join("\n"));
    Assert.areEqual(6, folded);
  }

  @TestMethod
  public async readsAPageWithoutASignalInOneTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(new Message("m1", chat.id, 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    const isLater: boolean[] = [];
    let hasTurnPassed = false;
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (isLater.length === 0)
        setImmediate(() => hasTurnPassed = true);
      isLater.push(hasTurnPassed);
      return t;
    });

    await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50));

    Assert.isTrue(isLater.length > 3, String(isLater.length));
    Assert.isFalse(isLater.includes(true), isLater.join());
  }

  @TestMethod
  public async runsNoStatementOfAPageReadCancelledBeforeOrWhileItWaitsForTheConnection(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const params = new MessagePageParams(chat.id, null, null, 50, true);
    const [early, queued] = [new AbortController(), new AbortController()];
    const connection = host.context.database.connection;
    const release = Promise.withResolvers<undefined>();
    using trap = new StatementTrap(connection);

    const holding = connection.runInTransactionAsync(() => release.promise);
    const left = Assert.throwsAsync(() => host.messages.pageAsync(params, undefined, early.signal), DOMException);
    early.abort();
    await left;
    const waiting = Assert.throwsAsync(() => host.messages.pageAsync(params, undefined, queued.signal), DOMException);
    await StepPace.yieldAsync();
    queued.abort();
    release.resolve(undefined);
    await Promise.all([holding, waiting]);

    Assert.areEqual(0, trap.statements.length);
  }

  @TestMethod
  public async endsAPageOfVeryLargeRepliesShortOnceItReadEnoughBytesAndSaysThereAreEarlierOnes(): Promise<void> {
    await using host = await CoreHost.createInMemoryAsync();
    const chat = await host.createChatAsync();
    const threeBytes = String.fromCharCode(0x8a9e).repeat(ProtocolResources.messagePageLength);
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (const [index, length] of [1, 15, 15, 15, 1].entries()) {
        const reply = PlanReplies.reply(chat.id, index + 1, MessageStatus.Completed,
          [...Array.from({ length }, (_, sequence) => new MessageDetail(sequence, DetailKind.Command, threeBytes, null, "t")),
          new MessageDetail(length, DetailKind.Text, "Done.", null, "t")]);
        await host.context.messageTable.insertAsync(reply, JSON.stringify(reply.toJson()), transaction);
      }
    });

    const page = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 50, true));

    Assert.areEqual("2,3,4,5 true", `${page.messages.map(t => t.sequence).join(",")} ${String(page.hasEarlier)}`);
  }

  @TestMethod
  public async readsAReplysEarlierStepsInFewerPagesWhenTheyAreShortened(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = PlanReplies.reply(chat.id, 1, MessageStatus.Completed,
      Array.from({ length: 9 }, (_, index) => new MessageDetail(index, DetailKind.Command, "x".repeat(ProtocolResources.messagePageLength / 2), null, "t")));
    await host.messages.insertAsync(reply);
    const readAsync = async (shortensSteps: boolean): Promise<string> => {
      const page = await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(reply.id, 8, shortensSteps));
      return `${String(page?.details.map(t => t.sequence).join(""))} ${String(page?.hasEarlierDetails)}`;
    };

    Assert.areEqual("67 true", await readAsync(false));
    Assert.areEqual("01234567 false", await readAsync(true));
  }

  @TestMethod
  public async readsALargeReplysDetailsInPagesOfOnlyTheirOwnStepsEachWithinAFrameAndAtLeastOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const large = PlanReplies.reply(chat.id, 1, MessageStatus.Completed, Array.from({ length: 771 }, (_, t) => new MessageDetail(t, DetailKind.Command, "x".repeat(4_500), null, "t")));
    const huge = PlanReplies.reply(chat.id, 3, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Started.", null, "t"),
      new MessageDetail(1, DetailKind.Text, "y".repeat(2 * ProtocolResources.messagePageLength), null, "t")]);
    await host.messages.insertAsync(large);
    await host.messages.insertAsync(huge);

    const pages: Message[] = [];
    for (let page = await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(large.id, null)); !Object.isNull(page);
      page = page.hasEarlierDetails
        ? await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(large.id, Listed.at(page.details, 0).sequence))
        : null)
      pages.push(page);
    const after = pages.map(t => t.details.slice(1).reduce((all, detail) => all + JSON.stringify(detail.toJson()).length, 0));
    const hugePages = [null, 1].map(async t =>
      MessagesServiceTests.detailsOf(await host.messages.readDetailsPageAsync(new MessageDetailsPageParams(huge.id, t))));

    Assert.areEqual(large.details.map(t => t.sequence).join(","), pages.toReversed().flatMap(t => t.details.map(u => u.sequence)).join(","));
    Assert.isTrue(pages.length > 1 && after.every(t => t < ProtocolResources.messagePageLength));
    Assert.areEqual([...pages.slice(0, -1).map(() => true), false].join(","), pages.map(t => t.hasEarlierDetails).join(","));
    Assert.areEqual("true [1];false [0]", (await Promise.all(hugePages)).join(";"));
    Assert.isNull(await host.messages.readDetailsPageAsync(new MessageDetailsPageParams("missing", null)));
  }

  @TestMethod
  public async clearsAChatsFinishedPlansFromThePlanPanelOnlyKeepingOnesThatRunOrWaitAndShowsAReplyThatPlansAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams((await host.createChatAsync()).id, true));
    const other = await host.createChatAsync();
    const plans = new PlanReplies(host);
    const done = PlanReplies.reply(chat.id, 1, MessageStatus.Completed, [PlanReplies.plan(0, "# Done")]);
    await host.messages.insertAsync(done);
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 2, MessageStatus.Running, [PlanReplies.plan(0, "# Still writing")]));
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 3, MessageStatus.Running, [PlanReplies.plan(0, "# Approved", true)]));
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 4, MessageStatus.Cancelled, [PlanReplies.plan(0, "# Stopped")]));
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 5, MessageStatus.Completed, [PlanReplies.plan(0, "# Waits")]));
    await host.messages.insertAsync(PlanReplies.reply(other.id, 9, MessageStatus.Completed, [PlanReplies.plan(0, "# Elsewhere")]));

    const first = await host.messages.clearFinishedPlansAsync(chat);
    const again = await host.messages.clearFinishedPlansAsync(chat);

    Assert.areEqual(`${chat.id}:reply-1,reply-3,reply-4`, `${first.chatId}:${first.messageIds.join(",")}`);
    Assert.areEqual(0, again.messageIds.length);
    Assert.areEqual("reply-5,reply-2", await plans.idsAsync(chat.id));
    Assert.areEqual("reply-9", await plans.idsAsync(other.id));
    Assert.areEqual("true,false,true,true,false,null", (await Promise.all(["reply-1", "reply-2", "reply-3", "reply-4", "reply-5", "missing"].map(async t => plans.clearedAsync(t)))).map(t => String(t)).join(","));
    Assert.areEqual("# Done|# Approved|# Stopped", (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => [1, 3, 4].includes(t.sequence))
      .map(t => ReplyPlan.ofDetails(t.details)?.text).join("|"));

    await host.messages.updateAsync(done.withDetails([...done.details, PlanReplies.plan(1, "# Done, then planned again")]));

    Assert.areEqual("reply-5,reply-2,reply-1", await plans.idsAsync(chat.id));
    Assert.isFalse(await plans.clearedAsync("reply-1") ?? true);
    Assert.areEqual("reply-1", (await host.messages.clearFinishedPlansAsync(chat)).messageIds.join(","));
    Assert.areEqual("reply-5,reply-2", await plans.idsAsync(chat.id));
  }

  @TestMethod
  public async keepsAPlanThatWaitsWhenOnlyAMessageSentIntoItsReplyWithItsReadReplyAndTeamRunsOwnLinesFollowAndClearsItOnceAnotherMessageDoes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams((await host.createChatAsync()).id, true));
    const plans = new PlanReplies(host);
    const follow = async (sequence: number, author: MessageAuthor, detail: MessageDetail): Promise<string> => {
      await host.messages.insertAsync(new Message(`later-${sequence}`, chat.id, sequence, author, null, MessageStatus.Completed, [detail],
        null, "t", null, "t"));
      return (await host.messages.clearFinishedPlansAsync(chat)).messageIds.join(",");
    };
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 1, MessageStatus.Completed, [PlanReplies.plan(0, "# Waits")]));

    const steered = await follow(2, MessageAuthor.User, new MessageDetail(0, DetailKind.Text, "Keep the index",
      { [ProtocolResources.steeredIntoField]: "reply-1" }, "t"));
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 3, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "The running reply read this message.", { [ProtocolResources.readByField]: "reply-1" }, "t")]));
    const settings = await follow(4, MessageAuthor.TeamRun, new MessageDetail(0, DetailKind.Note, "You set the model.",
      { [ProtocolResources.sourceField]: ProtocolResources.memberSettingsSource }, "t"));
    const waiting = await plans.idsAsync(chat.id);
    const asked = await follow(5, MessageAuthor.User, new MessageDetail(0, DetailKind.Text, "What about the logs?", null, "t"));

    Assert.areEqual(";", `${steered};${settings}`);
    Assert.areEqual("reply-1", waiting);
    Assert.areEqual("reply-1", asked);
    Assert.areEqual(String.empty, await plans.idsAsync(chat.id));
  }

  @TestMethod
  public async showsOnlyATeammatesNewerPlanInThePlanPanelOnceItReplacesAnUnfinishedOneAndKeepsFinishedPlansAndOtherTeammates(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plans = new PlanReplies(host);
    const { Completed, InProgress, Pending } = PlanStepStatus;
    const said = [
      PlanReplies.reply(chat.id, 1, MessageStatus.Completed, [PlanReplies.checklist(0, [Completed, Completed])], "ada"),
      PlanReplies.reply(chat.id, 2, MessageStatus.Completed, [PlanReplies.plan(0, "# Approved", true)], "ada"),
      PlanReplies.reply(chat.id, 3, MessageStatus.Completed, [PlanReplies.plan(0, "# Never answered")], "ada"),
      PlanReplies.reply(chat.id, 4, MessageStatus.Cancelled, [PlanReplies.checklist(0, [Completed, Pending, Pending]),
        PlanReplies.checklist(1, [InProgress, Pending, Pending])], "ada"),
      PlanReplies.reply(chat.id, 5, MessageStatus.Cancelled, [PlanReplies.checklist(0, [InProgress, Pending])], "bo"),
      PlanReplies.reply(chat.id, 6, MessageStatus.Cancelled, [PlanReplies.checklist(0, [InProgress])], null),
      PlanReplies.reply(chat.id, 7, MessageStatus.Completed, [], "ada")];
    for (const reply of said)
      await host.messages.insertAsync(reply);
    const before = await plans.idsAsync(chat.id);
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 8, MessageStatus.Running, [PlanReplies.checklist(0, [Completed, InProgress, Pending])], "ada"));

    Assert.areEqual("reply-6,reply-5,reply-4,reply-2,reply-1", before);
    Assert.areEqual("reply-8,reply-6,reply-5,reply-2,reply-1", await plans.idsAsync(chat.id));
    Assert.areEqual("false,false,true,true,false,false,false,null", (await Promise.all(["reply-1", "reply-2", "reply-3", "reply-4", "reply-5", "reply-6", "reply-8", "missing"]
      .map(async t => plans.supersededAsync(t)))).map(t => String(t)).join(","));
    Assert.areEqual("reply-1,reply-2,reply-5,reply-6", (await host.messages.clearFinishedPlansAsync(chat)).messageIds.join(","));
    Assert.areEqual("reply-8", await plans.idsAsync(chat.id));
  }

  @TestMethod
  public async showsOnlyAProvidersNewerPlanWithNoTeammateInThePlanPanelOnceItReplacesAnUnfinishedOneAndKeepsAnotherProviders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plans = new PlanReplies(host);
    const { InProgress, Pending } = PlanStepStatus;
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 1, MessageStatus.Cancelled, [PlanReplies.checklist(0, [InProgress, Pending])], null, "codex"));
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 2, MessageStatus.Cancelled, [PlanReplies.checklist(0, [InProgress, Pending])], null, "claude"));
    const before = await plans.idsAsync(chat.id);
    await host.messages.insertAsync(PlanReplies.reply(chat.id, 3, MessageStatus.Running, [PlanReplies.checklist(0, [InProgress, Pending])], null, "codex"));

    Assert.areEqual("reply-2,reply-1", before);
    Assert.areEqual("reply-3,reply-2", await plans.idsAsync(chat.id));
    Assert.areEqual("true,false,false", (await Promise.all(["reply-1", "reply-2", "reply-3"].map(async t => plans.supersededAsync(t)))).map(t => String(t)).join(","));
  }

  @TestMethod
  public async forgetsAChatsClearedPlansWhenTheChatIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const kept = await host.createChatAsync();
    const plans = new PlanReplies(host);
    for (const [i, id] of [chat.id, kept.id].entries()) {
      await host.messages.insertAsync(MessagesServiceTests.said(id, i + 1, null, MessageStatus.Completed, "t2",
        [new MessageDetail(0, DetailKind.Plan, "plan", { steps: [], explanation: null, text: "# Done" }, "t")]));
      await host.messages.clearFinishedPlansAsync(kept.id === id ? kept : chat);
    }
    const before = await plans.clearedChatsAsync(kept.id);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(2, before.split(",").length);
    Assert.areEqual("kept", await plans.clearedChatsAsync(kept.id));
  }

  @TestMethod
  public async countsASubAgentInTheActivityButItsOwnStepsAndPlanOnlyThroughTheirFileChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = new MessageDetail(0, DetailKind.Text, "answer", null, "t");
    const nested = (sequence: number, kind: DetailKind, payload: JsonValue): MessageDetail => new MessageDetail(sequence, kind, "step", payload, "t", 0);
    const agent = { toolUseId: "t1", type: null, description: "Explore", model: null, status: "Running", isBackground: false, toolUses: null, tokens: null,
      durationMs: null, summary: null };
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([answer,
      new MessageDetail(1, DetailKind.SubAgent, "Explore", agent, "t")]));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 2, MessageStatus.Running).withDetails([answer, nested(1, DetailKind.Command, null),
      nested(2, DetailKind.Plan, { steps: [{ text: "Read", status: "Pending", activeText: null }], explanation: null, text: "# Its plan" }),
      nested(3, DetailKind.FileChange, { changes: [{ path: "a.ts", kind: "update", diff: "+a" }] })]));
    const ids = async (panel: ReplyPanel): Promise<string> => (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), panel)).replies.map(t => t.preview.id).join(",");

    Assert.areEqual("reply-1||reply-2", (await Promise.all([ReplyPanel.Activity, ReplyPanel.Plan, ReplyPanel.Changes].map(t => ids(t)))).join("|"));
  }

  @TestMethod
  public async pagesTheRepliesThatStartedASubAgentThemselvesWithTheSubAgentWholeNewestFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const answer = new MessageDetail(0, DetailKind.Text, "answer", null, "t");
    const agent = (description: string): JsonValue => ({ toolUseId: "t1", type: "Explore", description, model: "haiku", status: "Completed", isBackground: false,
      toolUses: 14, tokens: 38200, durationMs: 72000, summary: "Found it." });
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([answer,
      new MessageDetail(1, DetailKind.SubAgent, "Explore", agent("Find the parser"), "t")]).withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 2, MessageStatus.Running).withDetails([answer,
      new MessageDetail(1, DetailKind.Command, "> ls", null, "t"), new MessageDetail(2, DetailKind.SubAgent, "Explore", agent("Nested"), "t", 1)])
      .withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 3, MessageStatus.Running).withDetails([answer]).withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 4, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.SubAgent, "Explore", agent("Read the store"), "t")]));
    const page = (before: number | null, size: number): Promise<ReplyPage> =>
      host.messages.replyPageAsync(new MessagePageParams(chat.id, before, null, size), ReplyPanel.SubAgents);

    Assert.areEqual("reply-4,reply-1", (await page(null, 50)).replies.map(t => t.preview.id).join(","));
    Assert.areEqual("reply-4|true", `${(await page(null, 1)).replies.map(t => t.preview.id).join(",")}|${(await page(null, 1)).hasEarlier}`);
    Assert.areEqual("reply-1|false", `${(await page(4, 1)).replies.map(t => t.preview.id).join(",")}|${(await page(4, 1)).hasEarlier}`);
    Assert.areEqual(JSON.stringify(agent("Find the parser")), JSON.stringify((await page(4, 1)).replies[0]?.preview.details.find(t => t.kind === DetailKind.SubAgent)?.payload));
  }

  @TestMethod
  public async listsTheMessagesWithASubAgentStillRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const agent = (status: string): MessageDetail => new MessageDetail(0, DetailKind.SubAgent, "Explore", { toolUseId: null, type: null, description: "Explore",
      model: null, status, isBackground: true, toolUses: null, tokens: null, durationMs: null, summary: null }, "t");
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([agent("Completed")]).withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 2, MessageStatus.Running).withDetails([agent("Running")]).withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 3, MessageStatus.Running).withDetails([new MessageDetail(0, DetailKind.Note, "Explore",
      { status: "Running" }, "t")]));

    Assert.areEqual("reply-2", (await host.messages.listWithRunningSubAgentsAsync()).map(t => t.id).join());
  }

  @TestMethod
  public async leavesACancelledReplyWhoseOnlyStepIsItsStoredCancelNoteOutOfTheActivity(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const note = (sequence: number, text: string): MessageDetail => new MessageDetail(sequence, DetailKind.Note, text, null, "t");
    const reply = (sequence: number, status: MessageStatus, details: readonly MessageDetail[]): Message =>
      MessagesServiceTests.reply(chat.id, sequence, MessageStatus.Running).withDetails(details).withStatus(status, "t2");
    await host.messages.insertAsync(reply(1, MessageStatus.Cancelled, [note(0, "The reply was cancelled.")]));
    await host.messages.insertAsync(reply(2, MessageStatus.Cancelled, [new MessageDetail(0, DetailKind.Text, "partial", null, "t"), note(1, "Cancelled before this participant started.")]));
    await host.messages.insertAsync(reply(3, MessageStatus.Cancelled, [new MessageDetail(0, DetailKind.Command, "> ls", null, "t"), note(1, "The reply was cancelled.")]));
    await host.messages.insertAsync(reply(4, MessageStatus.Completed, [note(0, "The reply was cancelled.")]));

    const page = await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), ReplyPanel.Activity);
    Assert.areEqual("reply-3,reply-4", page.replies.map(t => t.preview.id).sort().join(","));
  }

  @TestMethod
  public async persistsStreamProgressWithoutKeepingEveryGrowingCopyInTheFeed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 0, "Hi"));
    let reply = MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running);
    await host.messages.insertAsync(reply);
    for (let i = 0; i < 100; i++) {
      reply = reply.withDetails([new MessageDetail(0, DetailKind.Text, "x".repeat(i + 1), null, "t")]);
      await host.messages.updateAsync(reply);
    }
    Assert.areEqual(100, (await host.messages.findAsync(reply.id))?.details[0]?.text.length);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    const changes = (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Message);
    Assert.areEqual(3, changes.length);
    Assert.isTrue(changes.every(t => t.payload === JSON.stringify({ id: t.entityId })), changes.map(t => t.payload).join());
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(reply.id))?.status);
  }

  @TestMethod
  public async listsTheChangesWithEachMessageAsItIsNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const first = MessagesServiceTests.userMessage(reply.chatId, 0, "First");
    const gone = MessagesServiceTests.userMessage(reply.chatId, 2, "Gone");
    const start = (await host.messages.listChangesAsync(0, 1000)).at(-1)?.sequence ?? 0;
    await host.messages.insertAsync(first);
    await host.messages.insertAsync(gone);
    const edited = first.withDetails([new MessageDetail(0, DetailKind.Text, "Edited", null, "t")]);
    await host.messages.updateAsync(edited);
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      await host.context.messageTable.deleteFromSequenceAsync(reply.chatId, 2, transaction);
      await host.context.recordDeletionAsync(ChangeEntity.Message, gone.id, transaction);
    });
    const grown = OpenReply.withText(reply, "Still growing");
    await host.messages.updateAsync(grown);
    const isStepped = (await OpenReply.readRowsAsync(host.context)).length > 0;

    const all = await host.messages.listChangesAsync(0, 1000);
    const later = await host.messages.listChangesAsync(start, 1000);
    const limited = await host.messages.listChangesAsync(start, 1);

    Assert.isTrue(isStepped);
    Assert.areEqual(await OpenReply.readStoredAsync(host.context), all.find(t => t.entityId === reply.id)?.payload);
    Assert.areEqual(JSON.stringify(grown.toJson()), JSON.stringify((await host.messages.findAsync(reply.id))?.toJson()));
    Assert.areEqual([`Insert ${first.id}`, `Update ${first.id}`, `Delete ${gone.id}`, `Update ${reply.id}`].join(), later.map(t => `${t.operation} ${t.entityId}`).join());
    Assert.areEqual([JSON.stringify(edited.toJson()), JSON.stringify(edited.toJson()), JSON.stringify({ id: gone.id }), await OpenReply.readStoredAsync(host.context)].join(),
      later.map(t => t.payload).join());
    Assert.areEqual(first.id, limited.map(t => t.entityId).join());
    const stored = await host.context.database.changeFeed.readAfterAsync(0, 1000);
    Assert.areEqual(stored.map(t => `${t.sequence} ${t.createdAt}`).join(), all.map(t => `${t.sequence} ${t.createdAt}`).join());
    Assert.areEqual(stored.filter(t => t.entity !== ChangeEntity.Message).map(t => t.payload).join(), all.filter(t => t.entity !== ChangeEntity.Message).map(t => t.payload).join());
  }

  @TestMethod
  public async listsARunningReplyAgainAfterEachSaveSinceTheLastSequenceRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const read: string[] = [];
    let last = (await host.messages.listChangesAsync(0, 1000)).at(-1)?.sequence ?? 0;
    for (const saved of [OpenReply.withText(reply, "One"), OpenReply.withText(reply, "Two"), OpenReply.withUsage(OpenReply.withText(reply, "Two"), 5)]) {
      await host.messages.updateAsync(saved);
      const changes = await host.messages.listChangesAsync(last, 1000);
      read.push(...changes.map(t => `${t.operation} ${t.payload === JSON.stringify(saved.toJson())}`));
      last = changes.at(-1)?.sequence ?? last;
    }

    Assert.areEqual("Update true,Update true,Update true", read.join());
    Assert.areEqual(1, (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entityId === reply.id && t.operation === ChangeOperation.Update).length);
  }

  @TestMethod
  public async writesOnlyThePagesOwnRunningRepliesWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(OpenReply.withText(reply, "Still growing"));
    const rows = await OpenReply.readRowsAsync(host.context);
    const last = (await host.context.database.changeFeed.readAfterAsync(0, 1000)).at(-1)?.sequence ?? 0;
    await host.messages.insertAsync(MessagesServiceTests.userMessage(reply.chatId, 5, "Another"));

    const changes = await host.messages.listChangesAsync(last, 1000);

    Assert.areEqual("msg-5", changes.map(t => t.entityId).join());
    Assert.isTrue(rows.length > 0);
    Assert.areEqual(rows, await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async addsNoUpdateAfterADeleteForAMessageSavedLate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const last = (await host.messages.listChangesAsync(0, 1000)).at(-1)?.sequence ?? 0;
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      await host.context.messageTable.deleteFromSequenceAsync(reply.chatId, 0, transaction);
      await host.context.recordDeletionAsync(ChangeEntity.Message, reply.id, transaction);
    });

    await host.messages.updateAsync(OpenReply.withText(reply, "Late step"));
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));

    Assert.areEqual("Delete", (await host.messages.listChangesAsync(last, 1000)).map(t => t.operation).join());
  }

  @TestMethod
  @TestData("{\"id\":")
  @TestData("{}")
  @TestData("{\"id\":\"another\"}")
  public async listsTheFeedsOwnCopyOfAMessageThatCannotBeRead(json: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const message = MessagesServiceTests.userMessage(chat.id, 0, "Good");
    const copy = JSON.stringify(message.toJson());
    await host.messages.insertAsync(message);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE __changes SET payload = ? WHERE entityId = ?", [copy, message.id]));
    const readable = (await host.messages.listChangesAsync(0, 1000)).at(-1)?.payload;
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [json, message.id]));

    const unreadable = (await host.messages.listChangesAsync(0, 1000)).at(-1)?.payload;

    Assert.areEqual(copy, readable);
    Assert.areEqual(copy, unreadable);
  }

  @TestMethod
  @TestData("{\"id\":")
  @TestData("")
  @TestData("null")
  @TestData("5")
  @TestData("\"oops\"")
  @TestData("[]")
  @TestData("{}")
  @TestData("{\"id\":5}")
  @TestData("{\"id\":\"another\"}")
  @TestData("{\"id\":\"ID\"}")
  @TestData("{\"id\":\"ID\",\"details\":[]}")
  @TestData("{\"id\":\"ID\",\"details\":[\"oops\"]}")
  public async listsAPageWhoseUnreadableReplyHasStepsWaitingAndKeepsThoseSteps(json: string): Promise<void> {
    await MessagesServiceTests.assertKeepsUnreadableAsync(t => json.replace("ID", t.id), 7, MessagesServiceTests.step);
  }

  @TestMethod
  @TestData("\"oops\"")
  @TestData("null")
  @TestData("5")
  @TestData("{}")
  @TestData("{\"a\":{}}")
  @TestData("[\"oops\"]")
  @TestData("[null]")
  @TestData("[5]")
  @TestData("[[]]")
  @TestData("[{}]")
  @TestData("[{\"sequence\":0}]")
  public async listsAPageWhoseReplyHasUnreadableStepsAndKeepsTheStepsWaiting(details: string): Promise<void> {
    await MessagesServiceTests.assertKeepsUnreadableAsync(t => JSON.stringify(t.withDetails([]).toJson()).replace("\"details\":[]", `"details":${details}`), 7, MessagesServiceTests.step);
  }

  @TestMethod
  @TestData(7, "{\"id\":")
  @TestData(7, "")
  @TestData(7, "null")
  @TestData(7, "5")
  @TestData(7, "\"oops\"")
  @TestData(7, "[]")
  @TestData(7, "{}")
  @TestData(7, "{\"id\":\"another\"}")
  @TestData(-1, "{\"id\":")
  @TestData(-1, "")
  @TestData(-1, "null")
  @TestData(-1, "5")
  @TestData(-1, "\"oops\"")
  @TestData(-1, "[]")
  @TestData(-1, "{}")
  @TestData(-1, "{\"id\":\"another\"}")
  public async listsAPageWhoseWaitingStepIsUnreadableAndKeepsIt(position: number, step: string): Promise<void> {
    await MessagesServiceTests.assertKeepsUnreadableAsync(t => JSON.stringify(t.toJson()), position, step);
  }

  @TestMethod
  public async listsAReplyWhoseWaitingStepNestsDeep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const step = MessagesServiceTests.step.replace("\"payload\":null", `"payload":${MessageChangeHost.DEEP}`);
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [7, step, "t", reply.id]));

    const changes = await host.messages.listChangesAsync(0, 1000);

    Assert.isTrue((changes.filter(t => t.entityId === reply.id).at(-1)?.payload ?? "").includes(MessageChangeHost.DEEP));
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async aReplyAPageCouldNotReadKeepsItsStepsForTheNextRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;
    const reply = await OpenReply.createAsync(host);
    const grown = OpenReply.withText(reply, "Grown");
    await host.messages.updateAsync(grown);
    const stored = await OpenReply.readStoredAsync(host.context);
    const update = "UPDATE messages SET json = ? WHERE id = ?";
    await connection.executeAsync(new SqlQuery(update, [JSON.stringify({ ...reply.toJson(), details: ["oops"] }), reply.id]));

    await host.messages.listChangesAsync(0, 1000);
    await connection.executeAsync(new SqlQuery(update, [stored, reply.id]));

    Assert.areEqual(JSON.stringify(grown.toJson()), JSON.stringify((await host.messages.findAsync(reply.id))?.toJson()));
  }

  @TestMethod
  public async listsAGoneMessagesChangeAndChangesWithoutAMessageAsTheFeedHoldsThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const feed = host.context.database.changeFeed;
    await feed.appendAsync(ChangeEntity.Preference, "layout", ChangeOperation.Update, "{}");
    const before = await host.messages.listChangesAsync(0, 10);
    await feed.appendAsync(ChangeEntity.Message, "gone", ChangeOperation.Insert, "{\"text\":\"last\"}");

    const after = await host.messages.listChangesAsync(0, 10);

    Assert.areEqual("{}", before.map(t => t.payload).join());
    Assert.areEqual("{},{\"text\":\"last\"}", after.map(t => t.payload).join());
  }

  @TestMethod
  public async insertsListsAndFindsMessagesInSequenceOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = MessagesServiceTests.userMessage(chat.id, 0, "First");
    const second = MessagesServiceTests.userMessage(chat.id, 1, "Second");

    Assert.areEqual(0, await host.messages.nextSequenceAsync(chat.id));
    await host.messages.insertAsync(second);
    await host.messages.insertAsync(first);

    Assert.areEqual(2, await host.messages.nextSequenceAsync(chat.id));
    Assert.areEqual("First,Second", (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.details[0]?.text).join(","));
    Assert.areEqual("Second", (await host.messages.listAsync(new MessageListParams(chat.id, 0)))[0]?.details[0]?.text);
    Assert.areEqual("First", (await host.messages.findAsync(first.id))?.details[0]?.text);
    Assert.isNull(await host.messages.findAsync("nope"));
    Assert.areEqual(2, (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Message && t.operation === ChangeOperation.Insert).length);
  }

  @TestMethod
  public async listsOnlyTheDetailsOfTheKindsAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 0, "Hi"));

    const texts = await host.messages.listAsync(new MessageListParams(chat.id, null, [DetailKind.Text]));
    const notes = await host.messages.listAsync(new MessageListParams(chat.id, null, [DetailKind.Note]));

    Assert.areEqual(1, texts[0]?.details.length);
    Assert.areEqual(0, notes[0]?.details.length);
  }

  @TestMethod
  public async listsOutlinesWithoutDetails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 0, "Hi"));
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 2, "Again"));

    const all = await host.messages.listOutlinesAsync(chat.id, null);
    const after = await host.messages.listOutlinesAsync(chat.id, 0);

    Assert.areEqual("msg-0,reply-1,msg-2", all.map(t => t.id).join(","));
    Assert.areEqual(0, all.flatMap(t => t.details).length);
    Assert.areEqual(MessageAuthor.Provider, all[1]?.author);
    Assert.areEqual("fake", all[1]?.provenance?.requested.kind);
    Assert.areEqual("reply-1,msg-2", after.map(t => t.id).join(","));
    Assert.areEqual("Hi", (await host.messages.listAsync(new MessageListParams(chat.id, null)))[0]?.details[0]?.text);
  }

  @TestMethod
  public async listsTheMessagesThatRepliesTookInWhereverTheyStandWithoutReadingThoseSavedBefore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const add = async (chatId: string, sequence: number, steeredInto: string | null): Promise<void> => host.messages.insertAsync(new Message(`${chatId}-${sequence}`, chatId, sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "\"steeredInto\"", Object.isNull(steeredInto) ? null : { steered: true, steeredInto }, "t")], null, `2026-12-24T10:0${sequence}:00.000Z`, null, "t"));
    for (const [sequence, into] of ["one", "two", null, "three", "one"].entries())
      await add(chat.id, sequence, into);
    await add(other.id, 0, "one");
    const listAsync = async (replyIds: readonly string[], since: number): Promise<string> =>
      (await host.messages.listTakenInAsync(chat.id, replyIds, `2026-12-24T10:0${since}:00.000Z`)).map(t => `${t.sequence}:${t.details.length}`).join();

    Assert.areEqual("0:1,1:1,4:1", await listAsync(["one", "two"], 0));
    Assert.areEqual("4:1", await listAsync(["one", "two"], 2));
    Assert.areEqual(String.empty, await listAsync(["four"], 0));
  }

  @TestMethod
  public async pagesTheNewestMessagesAndAroundACursor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let i = 0; i < 5; i++)
      await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, i, `M${i}`));
    const texts = (page: { messages: readonly { details: readonly { text: string }[] }[] }): string => page.messages.map(t => t.details[0]?.text).join(",");

    const newest = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 2));
    const before = await host.messages.pageAsync(new MessagePageParams(chat.id, 3, null, 2));
    const after = await host.messages.pageAsync(new MessagePageParams(chat.id, null, 1, 10));
    const all = await host.messages.pageAsync(new MessagePageParams(chat.id, null, null, 10));
    const none = await host.messages.pageAsync(new MessagePageParams(chat.id, 0, null, 10));

    Assert.areEqual("M3,M4", texts(newest));
    Assert.isTrue(newest.hasEarlier);
    Assert.isFalse(newest.hasLater);
    Assert.areEqual("M1,M2", texts(before));
    Assert.isTrue(before.hasEarlier);
    Assert.isTrue(before.hasLater);
    Assert.areEqual("M2,M3,M4", texts(after));
    Assert.isTrue(after.hasEarlier);
    Assert.isFalse(after.hasLater);
    Assert.areEqual(5, all.messages.length);
    Assert.isFalse(all.hasEarlier);
    Assert.areEqual(0, none.messages.length);
    Assert.isFalse(none.hasEarlier);
    Assert.isFalse(none.hasLater);
    Assert.areEqual("5,5,5,5,5", [newest, before, after, all, none].map(t => t.count).join(","));
    Assert.areEqual(0, (await host.messages.pageAsync(new MessagePageParams("different", null, null, 10))).count);
  }

  @TestMethod
  public async readsAPageOfLargeMessagesOnlyUpToTheReadLengthAndSaysThereAreMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const text = "x".repeat(2 * MessagesServiceTests.scaledDown(ProtocolResources.messagePageLength));
    for (let i = 0; i < 6; i++)
      await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, i, text));
    using _ = new StatementTrap(host.context.database.connection, t => MessagesServiceTests.withScaledDownBudgets(t));
    const pageOf = async (before: number | null, after: number | null, limit: number): Promise<string> => {
      const page = await host.messages.pageAsync(new MessagePageParams(chat.id, before, after, limit));
      return `${page.messages.map(t => t.sequence).join(",")} ${String(page.hasEarlier)} ${String(page.hasLater)}`;
    };
    const firstOf = async (after: number | null, kinds: readonly DetailKind[] = []): Promise<string> =>
      (await host.messages.listFirstAsync(new MessageListParams(chat.id, after, kinds))).map(t => t.sequence).join(",");

    const pages = [await pageOf(null, null, 50), await pageOf(2, null, 50), await pageOf(null, 0, 50), await pageOf(null, 4, 50), await pageOf(null, null, 2)];
    const lists = [await firstOf(null), await firstOf(3), await firstOf(5), await firstOf(null, [DetailKind.Text])];
    const all = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual("2,3,4,5 true false|0,1 false true|1,2,3,4 true true|5 true false|4,5 true false", pages.join("|"));
    Assert.areEqual("0,1,2,3|4,5||0,1,2,3,4,5", lists.join("|"));
    Assert.areEqual(6, all.length);
  }

  @TestMethod
  public async findsTheOpenReplyAndUpdatesMessages(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = MessagesServiceTests.reply(chat.id, 1, MessageStatus.Pending);
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 0, "Hi"));
    await host.messages.insertAsync(reply);

    Assert.areEqual(reply.id, (await host.messages.findOpenReplyAsync(chat.id))?.id);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));

    Assert.isNull(await host.messages.findOpenReplyAsync(chat.id));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(reply.id))?.status);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
  }

  @TestMethod
  public async findsATeammatesLastStartedReplyBeforeASequencePastOtherMessagesAndNoneWhenItHasNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 0, null, MessageStatus.Failed, "t", []));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "alice", MessageStatus.Completed, "t", []));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 2, "Hi"));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 3, null, MessageStatus.Completed, "t", []));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 4, "alice", MessageStatus.Pending, null, []));

    Assert.areEqual("reply-1", (await host.messages.findLastReplyAsync(chat.id, "alice", 5))?.id);
    Assert.areEqual("reply-0", (await host.messages.findLastReplyAsync(chat.id, null, 3))?.id);
    Assert.areEqual("reply-3", (await host.messages.findLastReplyAsync(chat.id, null, 4))?.id);
    Assert.areEqual("reply-1", (await host.messages.findLastReplyAsync(chat.id, "alice", 4))?.id);
    Assert.isNull(await host.messages.findLastReplyAsync(chat.id, "alice", 1));
    Assert.isNull(await host.messages.findLastReplyAsync(chat.id, "bob", 4));
  }

  @TestMethod
  public async findsAnAttachmentOnlyInTheChatWhoseMessageHoldsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const notes = new MessageAttachment("notes.txt", "text/plain", 5, "/data/attachments/notes.txt");
    const image = new MessageAttachment("picture.png", "image/png", 3, "/data/attachments/picture.png");
    await host.messages.insertAsync(new Message("msg-0", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t", [notes, image]));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 1, "No files"));

    Assert.areEqual(JSON.stringify(image.toJson()), JSON.stringify((await host.messages.findAttachmentAsync(chat.id, image.path))?.toJson()));
    Assert.areEqual(JSON.stringify(notes.toJson()), JSON.stringify((await host.messages.findAttachmentAsync(chat.id, notes.path))?.toJson()));
    Assert.isNull(await host.messages.findAttachmentAsync(other.id, notes.path));
    Assert.isNull(await host.messages.findAttachmentAsync(chat.id, "/data/attachments/missing.txt"));
  }

  @TestMethod
  public async listsEachTeammatesLatestReplyThatReportsUsageInItsCurrentSessionPerChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const provider = await host.createProviderAsync();
    const teammate = async (name: string): Promise<string> => (await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null))).id;
    const [ada, bob, cyd] = [await teammate("Ada"), await teammate("Bob"), await teammate("Cyd")];
    for (const [chatId, teammateId] of [[chat.id, ada], [chat.id, bob], [chat.id, cyd], [other.id, ada]] as const)
      await host.chats.addMemberAsync(new ChatMemberParams(chatId, teammateId));
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, cyd), "native-2", true);
    const first = new ReplyUsage(100, 10, 0.5, null);
    const latest = new ReplyUsage(200, null, null, new ContextUsage(5000, 200_000, null));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(chat.id, 1, ada, first));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(chat.id, 2, ada, latest));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(chat.id, 3, ada, null));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(chat.id, 4, bob, null));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(chat.id, 7, cyd, latest, "native-1"));
    const plain = MessagesServiceTests.reply(chat.id, 5, MessageStatus.Running);
    const provenance = plain.provenance;
    Assert.isNotNull(provenance);
    await host.messages.insertAsync(plain.withProvenance(provenance.withUsage(first)));
    await host.messages.insertAsync(MessagesServiceTests.teammateReply(other.id, 6, ada, first).withStatus(MessageStatus.Running, null));

    const listed = await host.messages.listTeammateUsageAsync();
    const [mine, theirs] = [listed.find(t => t.chatId === chat.id), listed.find(t => t.chatId === other.id)];

    Assert.areEqual(2, listed.length);
    Assert.areEqual(JSON.stringify({ teammateId: ada, chatId: chat.id, messageId: "reply-2", startedAt: "t", endedAt: "t2",
      usage: latest.toJson() }), JSON.stringify(mine?.toJson()));
    Assert.areEqual(JSON.stringify(first.toJson()), JSON.stringify(theirs?.usage.toJson()));
    Assert.isNull(theirs?.endedAt);
  }

  @TestMethod
  public async listsEachTeammatesLatestCompletedReplyWithTextInAnyChatAndSkipsRepliesWithoutText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const provider = await host.createProviderAsync();
    const names = new Map<string, string>();
    const teammate = async (name: string): Promise<string> => {
      const id = (await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null))).id;
      names.set(id, name);
      return id;
    };
    const [ada, bob, cyd, dee] = [await teammate("Ada"), await teammate("Bob"), await teammate("Cyd"), await teammate("Dee")];
    const text = (value: string): MessageDetail => new MessageDetail(0, DetailKind.Text, value, null, "t");
    const reasoning = new MessageDetail(1, DetailKind.Reasoning, "thinking", null, "t");
    for (const message of [
      MessagesServiceTests.said(chat.id, 1, ada, MessageStatus.Completed, "2026-11-20T10:00:00.000Z", [text("Old")]),
      MessagesServiceTests.said(other.id, 2, ada, MessageStatus.Completed, "2026-11-20T11:00:00.000Z", [text("Shipped"), reasoning, text("it.")]),
      MessagesServiceTests.said(chat.id, 3, ada, MessageStatus.Completed, "2026-11-20T12:00:00.000Z", [reasoning]),
      MessagesServiceTests.said(chat.id, 4, ada, MessageStatus.Completed, "2026-11-20T12:30:00.000Z", [text(" ")]),
      MessagesServiceTests.said(chat.id, 5, ada, MessageStatus.Completed, "2026-11-20T12:40:00.000Z", [text("\n\n")]),
      MessagesServiceTests.said(chat.id, 6, ada, MessageStatus.Completed, "2026-11-20T12:50:00.000Z", [text("\u00a0\t\r\n\u3000")]),
      MessagesServiceTests.said(chat.id, 7, ada, MessageStatus.Failed, "2026-11-20T13:00:00.000Z", [text("Broke")]),
      MessagesServiceTests.said(chat.id, 8, bob, MessageStatus.Completed, "2026-11-20T09:00:00.000Z", [text("First")]),
      MessagesServiceTests.said(other.id, 9, bob, MessageStatus.Completed, "2026-11-20T09:00:00.000Z", [text("Second")]),
      MessagesServiceTests.said(chat.id, 10, cyd, MessageStatus.Running, null, [text("Working")]),
      MessagesServiceTests.said(chat.id, 11, dee, MessageStatus.Completed, "2026-11-20T14:00:00.000Z", [text("\t")]),
      MessagesServiceTests.said(chat.id, 12, "gone", MessageStatus.Completed, "2026-11-20T14:00:00.000Z", [text("Deleted teammate")]),
      MessagesServiceTests.said(chat.id, 13, null, MessageStatus.Completed, "2026-11-20T14:00:00.000Z", [text("No teammate")]),
      MessagesServiceTests.userMessage(chat.id, 14, "Hello")
    ])
      await host.messages.insertAsync(message);

    const listed = await host.messages.listTeammateLastRepliesAsync();

    Assert.areEqual(`Ada ${other.id} reply-2 Shipped it. 2026-11-20T11:00:00.000Z|Bob ${other.id} reply-9 Second 2026-11-20T09:00:00.000Z`,
      listed.map(t => `${names.get(t.teammateId)} ${t.chatId} ${t.messageId} ${t.text} ${t.endedAt}`).sort().join("|"));
  }

  @TestMethod
  public async savesMessagesAndListsTheRightLastRepliesWhenTheDiskFillsBetweenAVacuumAndTheSearchIndexItRenumbered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies = new LastReplies(host, chat.id, (await host.createProviderAsync()).id);
    const connection = host.context.database.connection;
    const ada = await replies.createTeammateAsync("Ada");
    const bob = await replies.createTeammateAsync("Bob");
    await replies.saveAsync(1, ada, "2026-11-20T10:00:00.000Z", "Ada dug a tunnel");
    await replies.saveAsync(2, bob, "2026-11-20T11:00:00.000Z", "Bob built a bridge");
    await replies.saveAsync(3, ada, "2026-11-20T11:30:00.000Z", " ");
    await connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await connection.executeAsync(new SqlQuery(Resources.indexMessageText.replace("SELECT m.rowid,", "SELECT m.rowid + 1,")));
    await connection.executeAsync(new SqlQuery("CREATE TABLE filler (text TEXT)"));
    await connection.executeAsync(new SqlQuery("INSERT INTO filler (text) VALUES (?)", ["x".repeat(Resources.vacuumStepPages * 2 * 4096)]));
    await connection.executeAsync(new SqlQuery("DROP TABLE filler"));
    await connection.runInTransactionAsync(t => host.context.oweReclaimAsync(t));
    const trap = new StatementTrap(connection, t => {
      if (t.text === Resources.indexMessageTextRange)
        throw new DataException("The disk is full.");
      return t.text === Resources.selectMessageRowidGaps ? new SqlQuery("SELECT -1 AS count") : t;
    });

    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const owed = (await connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).join(",");
    const before = await replies.listAsync();
    await host.messages.insertAsync(MessagesServiceTests.userMessage(chat.id, 4, "Is the tunnel done?"));
    await replies.saveAsync(5, ada, "2026-11-20T12:00:00.000Z", "The tunnel is done");
    const after = await replies.listAsync();
    const refused = await Assert.throwsAsync(() => host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 10)), ServiceException);
    await host.context.whenReclaimedAsync();
    const vacuums = trap.count(Resources.vacuumStatement);
    trap[Symbol.dispose]();
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const found = await host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 10));

    Assert.areEqual(1, vacuums);
    Assert.areEqual(Resources.indexWork, owed);
    Assert.areEqual("reply-1 Ada dug a tunnel|reply-2 Bob built a bridge", before);
    Assert.areEqual("reply-2 Bob built a bridge|reply-5 The tunnel is done", after);
    Assert.areEqual(`${ErrorCode.Unavailable} ${Resources.searchNotReady}`, `${refused.info.name} ${refused.message}`);
    Assert.areEqual("5,4,1", found.hits.map(t => t.sequence).join(","));
    Assert.areEqual(after, await replies.listAsync());
  }

  @TestMethod
  public async readsAChatsSubAgentRepliesThroughTheirIndexInEitherOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;

    for (const ascending of [false, true]) {
      const plan = await MessagesServiceTests.planOfAsync(connection, Resources.formatReplyPageQuery(ReplyPanel.SubAgents, ascending), ["c", 100, -1, 51]);
      Assert.isTrue(plan.some(t => t.startsWith("SEARCH messageFacts USING INDEX IX_messageFacts_chatId_sequence_subAgents (chatId=?")), plan.join("; "));
    }
  }

  @TestMethod
  public async readsAChatsPlanRepliesAndAPlansLaterReplyThroughThePlanIndex(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;

    const pages = [
      await MessagesServiceTests.planOfAsync(connection, Resources.formatReplyPageQuery(ReplyPanel.Plan, false), ["c", 100, -1, 51]),
      await MessagesServiceTests.planOfAsync(connection, Resources.formatReplyPageQuery(ReplyPanel.Plan, true), ["c", 100, -1, 51]),
      await MessagesServiceTests.planOfAsync(connection, Resources.selectPlanReplies, ["c"])
    ];
    const later = await MessagesServiceTests.planOfAsync(connection, Resources.selectLaterPlanReply, ["c", 1, "tm-ada", "p1"]);

    for (const plan of pages) {
      Assert.isTrue(plan.some(t => /^SEARCH (?:f|messageFacts) USING INDEX IX_messageFacts_chatId_sequence_plans \(chatId=\?/u.test(t)), plan.join("; "));
      Assert.isTrue(plan.some(t => t.includes("SEARCH k USING INDEX IX_messageFacts_chatId_sequence_plans (chatId=? AND sequence>?)")), plan.join("; "));
    }
    Assert.isTrue(later.some(t => t.startsWith("SEARCH k USING INDEX IX_messageFacts_chatId_sequence_plans (chatId=? AND sequence>?)")), later.join("; "));
  }

  @TestMethod
  public async walksTheLastReplyIndexForEachTeammateWithoutScanningMessages(): Promise<void> {
    await using host = await CoreHost.createAsync();

    for (const statement of [Resources.selectTeammateLastReplies, Resources.selectTeammateLastRepliesUnindexed]) {
      const plan = (await host.context.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${statement}`, [Resources.textBlanks]))).map(t => t.readString("detail"));

      Assert.isTrue(plan.includes("SEARCH f USING INDEX IX_messageFacts_teammateId_endedAt (teammateId=? AND endedAt>?)"), plan.join("; "));
      Assert.isTrue(plan.some(t => t.startsWith("SEARCH m USING INTEGER PRIMARY KEY")), plan.join("; "));
      Assert.isFalse(plan.some(t => /^SCAN (messages|m|r)\b/u.test(t) || t.includes("TEMP B-TREE")), plan.join("; "));
    }
  }

  @TestMethod
  public async readsTheFoldersAndTheDocumentsOfATeammatesCompletedRepliesNewestFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("beta");
    const inProject = await host.createChatAsync(project);
    const ownFolder = await host.chats.createAsync(new ChatCreateParams(null, null));
    const attached = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = join(host.directory.path, "site");
    mkdirSync(site, { recursive: true });
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(attached.id, site), async () => FolderState.Present);
    const [ada, bob] = ["tm-ada", "tm-bob"];
    const own = host.context.chatFolders.pathOf(ownFolder.id);
    const readme = join(project.rootPath, "README.md");
    const reply = (chatId: string, sequence: number, teammateId: string, endedAt: string | null, ...details: MessageDetail[]): Message =>
      new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, "msg-0", Object.isNull(endedAt) ? MessageStatus.Running : MessageStatus.Completed,
        details, MessagesServiceTests.provenance(), "t", "t", endedAt, [], teammateId, teammateId);
    const written = (file: string): MessageDetail => new MessageDetail(0, DetailKind.Command, "Write", { tool: "Write", input: { file_path: file, content: "x" } }, "t");
    const changed = (...changes: [string, string][]): MessageDetail => new MessageDetail(1, DetailKind.FileChange, "Changed files",
      { changes: changes.map(([path, kind]) => ({ path, kind, diff: null })), source: "workingTree" }, "t");
    await host.messages.insertAsync(reply(inProject.id, 1, ada, "2026-11-20T09:00:00.000Z", written(readme)));
    await host.messages.insertAsync(reply(ownFolder.id, 2, ada, "2026-11-20T10:00:00.000Z",
      changed(["notes/plan.md", "add"], ["src/app.ts", "update"], ["old.txt", "delete"], ["NOTES.TXT", "update"])));
    await host.messages.insertAsync(reply(inProject.id, 3, ada, "2026-11-20T11:00:00.000Z", written(readme), changed(["docs/guide.markdown", "update"])));
    await host.messages.insertAsync(reply(attached.id, 4, ada, "2026-11-20T08:00:00.000Z"));
    await host.messages.insertAsync(reply(attached.id, 5, ada, null, written(join(site, "draft.md"))));
    await host.messages.insertAsync(reply(attached.id, 6, bob, "2026-11-20T12:00:00.000Z", written(join(site, "bob.md"))));
    await host.messages.insertAsync(MessagesServiceTests.userMessage(attached.id, 7, "see index.md\""));
    await host.messages.insertAsync(new Message("reply-8", attached.id, 8, MessageAuthor.Provider, "msg-0", MessageStatus.Interrupted,
      [written(join(site, "stopped.md"))], MessagesServiceTests.provenance(), "t", "t", "2026-11-20T13:00:00.000Z", [], ada, ada));

    const work = await host.messages.readTeammateWorkAsync(ada);
    const none = await host.messages.readTeammateWorkAsync("tm-cyd");

    Assert.areEqual(JSON.stringify({
      teammateId: ada, folder: project.rootPath, folders: [project.rootPath, own, site],
      documents: [
        { path: readme, chatId: inProject.id, changedAt: "2026-11-20T11:00:00.000Z" },
        { path: join(project.rootPath, "docs", "guide.markdown"), chatId: inProject.id, changedAt: "2026-11-20T11:00:00.000Z" },
        { path: join(own, "notes", "plan.md"), chatId: ownFolder.id, changedAt: "2026-11-20T10:00:00.000Z" },
        { path: join(own, "NOTES.TXT"), chatId: ownFolder.id, changedAt: "2026-11-20T10:00:00.000Z" }
      ]
    }), JSON.stringify(work.toJson()));
    Assert.areEqual(JSON.stringify({ teammateId: "tm-cyd", folder: null, folders: [], documents: [] }), JSON.stringify(none.toJson()));
  }

  @TestMethod
  public async leavesOutADocumentANewerReplyDeletedOrMovedAndListsAMovedDocumentAtItsNewPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const reply = (sequence: number, endedAt: string, changes: JsonObject[]): Message => new Message(`reply-${sequence}`, chat.id, sequence, MessageAuthor.Provider,
      "msg-0", MessageStatus.Completed, [new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes }, "t")], MessagesServiceTests.provenance(), "t", "t",
      endedAt, [], "tm-ada", "Ada");
    await host.messages.insertAsync(reply(1, "2026-11-20T09:00:00.000Z",
      [{ path: "PLAN.md", kind: "add", diff: null }, { path: "DRAFT.md", kind: "add", diff: null }, { path: "KEPT.md", kind: "add", diff: null }]));
    await host.messages.insertAsync(reply(2, "2026-11-20T10:00:00.000Z", [{ path: "PLAN.md", kind: "delete", diff: null },
      { path: "DRAFT.md", kind: { type: "update", move_path: "docs/DRAFT.md" }, diff: null }]));

    const work = await host.messages.readTeammateWorkAsync("tm-ada");

    Assert.areEqual(`${join(project.rootPath, "docs", "DRAFT.md")} 2026-11-20T10:00:00.000Z|${join(project.rootPath, "KEPT.md")} 2026-11-20T09:00:00.000Z`,
      work.documents.map(t => `${t.path} ${t.changedAt}`).join("|"));
  }

  @TestMethod
  public async listsADocumentMovedTwiceOnlyAtItsLastPathAndANewOneAtItsOldPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const move = (path: string, to: string): JsonObject => ({ path, kind: { type: "update", move_path: to }, diff: null });
    const steps = [move("A.md", "B.md"), move("B.md", "C.md"), { path: "A.md", kind: "add", diff: null }]
      .map((change, index) => new MessageDetail(index, DetailKind.FileChange, "Changed files", { changes: [change] }, "t"));
    await host.messages.insertAsync(new Message("reply-1", chat.id, 1, MessageAuthor.Provider, "msg-0", MessageStatus.Completed, steps,
      MessagesServiceTests.provenance(), "t", "t", "2026-11-20T09:00:00.000Z", [], "tm-ada", "Ada"));

    const work = await host.messages.readTeammateWorkAsync("tm-ada");

    Assert.areEqual([join(project.rootPath, "C.md"), join(project.rootPath, "A.md")].join("|"), work.documents.map(t => t.path).join("|"));
  }

  @TestMethod
  public async keepsATeammatesNewestTwentyDocumentsLeavingOutAnOlderReplysOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const changes = Array.from({ length: 25 }, (_, index) => ({ path: `doc-${String(index).padStart(2, "0")}.md`, kind: "add", diff: null }));
    await host.messages.insertAsync(new Message("reply-1", chat.id, 1, MessageAuthor.Provider, "msg-0", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes }, "t")], MessagesServiceTests.provenance(), "t", "t", "2026-11-20T09:00:00.000Z", [], "tm-ada", "Ada"));
    await host.messages.insertAsync(new Message("reply-0", chat.id, 0, MessageAuthor.Provider, "msg-0", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes: [{ path: "older.md", kind: "add", diff: null }] }, "t")],
      MessagesServiceTests.provenance(), "t", "t", "2026-11-20T08:00:00.000Z", [], "tm-ada", "Ada"));

    const work = await host.messages.readTeammateWorkAsync("tm-ada");

    Assert.areEqual(20, work.documents.length);
    Assert.areEqual(join(project.rootPath, "doc-19.md"), work.documents.at(-1)?.path);
  }

  @TestMethod
  public async readsATeammatesWorkThroughTheFinishedReplyIndexWithoutScanningMessagesOrSorting(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const plans = await Promise.all([Resources.selectTeammateChatFolders, Resources.selectTeammateDocumentReplies].map(async query =>
      (await host.context.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${query}`, ["tm-ada"]))).map(t => t.readString("detail"))));

    Assert.areEqual(2, plans.filter(plan => plan.some(t => t.startsWith("SEARCH f USING INDEX IX_messageFacts_teammateId_endedAt (teammateId=?"))).length,
      plans.map(t => t.join("; ")).join(" | "));
    Assert.isFalse(plans.flat().some(t => /^SCAN (messages|m)\b/u.test(t) || t.includes("TEMP B-TREE")), plans.map(t => t.join("; ")).join(" | "));
  }

  @TestMethod
  public async listsTheFoldersOfTheFilesAChatsRepliesChangedEachOnceInTheOrderLastWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const own = host.context.chatFolders.pathOf(chat.id);
    const elsewhere = join(host.directory.path, "elsewhere", "api");
    const tool = (name: string, file: string): MessageDetail => new MessageDetail(0, DetailKind.Command, name, { tool: name, input: { file_path: file, content: "x" } }, "t");
    const changed = (changes: JsonObject[]): MessageDetail => new MessageDetail(1, DetailKind.FileChange, "Changed files", { changes }, "t");
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2",
      [changed([{ path: "src/app.ts", kind: "update", diff: null }, { path: "README.md", kind: "add", diff: null }])]));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 2, "tm-ada", MessageStatus.Running, null,
      [tool("Read", join(host.directory.path, "read", "only.ts")), tool("Write", join(elsewhere, "index.ts")),
        changed([{ path: "src/main.ts", kind: { type: "update", move_path: "lib/main.ts" }, diff: null }])]));
    await host.messages.insertAsync(MessagesServiceTests.said(other.id, 3, "tm-ada", MessageStatus.Completed, "t2", [tool("Write", join(host.directory.path, "other", "x.ts"))]));

    const folders = await host.messages.listWrittenFoldersAsync(chat.id, null);
    const none = await host.messages.listWrittenFoldersAsync("chat-unknown", null);
    const running = await host.messages.listWrittenFoldersAsync(chat.id, "reply-2");
    const othersReply = await host.messages.listWrittenFoldersAsync(chat.id, "reply-3");

    Assert.areEqual([own, elsewhere, join(own, "src"), join(own, "lib")].join("|"), folders.folders.join("|"));
    Assert.areEqual(0, none.folders.length);
    Assert.areEqual([elsewhere, join(own, "src"), join(own, "lib")].join("|"), running.folders.join("|"));
    Assert.areEqual(0, othersReply.folders.length);
  }

  @TestMethod
  public async movesAFoldersPlaceToTheEndWhenOneReplyChangesAFileInItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const own = host.context.chatFolders.pathOf(chat.id);
    const changed = (index: number, file: string): MessageDetail => new MessageDetail(index, DetailKind.FileChange, "Changed files", { changes: [{ path: file, kind: "update", diff: null }] }, "t");
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Running, null, [changed(0, "api/a.ts"), changed(1, "web/b.ts"), changed(2, "api/a.ts")]));

    const folders = await host.messages.listWrittenFoldersAsync(chat.id, null);
    const running = await host.messages.listWrittenFoldersAsync(chat.id, "reply-1");

    Assert.areEqual([join(own, "web"), join(own, "api")].join("|"), folders.folders.join("|"));
    Assert.areEqual([join(own, "web"), join(own, "api")].join("|"), running.folders.join("|"));
  }

  @TestMethod
  public async listsTheFolderOfANotebookAReplyEditedByItsNotebookPathAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const own = host.context.chatFolders.pathOf(chat.id);
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [
      new MessageDetail(0, DetailKind.Command, "NotebookEdit", { tool: "NotebookEdit", input: { notebook_path: "notes/plan.ipynb", new_source: "x" } }, "t")]));

    const folders = await host.messages.listWrittenFoldersAsync(chat.id, null);
    const reply = await host.messages.listWrittenFoldersAsync(chat.id, "reply-1");

    Assert.areEqual(join(own, "notes"), folders.folders.join("|"));
    Assert.areEqual(join(own, "notes"), reply.folders.join("|"));
  }

  @TestMethod
  public async leavesOutTheFilesAChatsRepliesChangedInItsScratchFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const own = host.context.chatFolders.pathOf(chat.id);
    const scratch = host.context.chatScratch.pathOf(chat.id);
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [
      new MessageDetail(0, DetailKind.Command, "Write", { tool: "Write", input: { file_path: join(scratch, "probe.js"), content: "x" }, scratchRoot: scratch }, "t"),
      new MessageDetail(1, DetailKind.FileChange, "Changed files", { changes: [{ path: join(scratch, "notes", "a.md"), kind: "add", diff: null },
        { path: "src/app.ts", kind: "update", diff: null }], scratchRoot: scratch }, "t")]));

    const folders = await host.messages.listWrittenFoldersAsync(chat.id, null);

    Assert.areEqual(join(own, "src"), folders.folders.join("|"));
  }

  @TestMethod
  public async savesTheFoldersOfOlderRepliesAStepOfEachChatInTurnSoALargeChatHoldsUpNoOtherAndTheShownChatGoesFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chats: string[] = [];
    let sequence = 0;
    for (const replies of [40, 4, 4, 4]) {
      const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
      chats.push(chat.id);
      for (let j = 0; j < replies; j++)
        await host.messages.insertAsync(MessagesServiceTests.said(chat.id, ++sequence, "tm-ada", MessageStatus.Completed, "t2",
          [MessagesServiceTests.wrote(`part-${j % 3}/a.ts`)]));
    }
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    const turns: number[] = [];
    let isReading = true;
    let yields = 0;
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (t.text === Resources.selectChatWrittenReplies)
        turns.push(chats.findIndex(id => t.parameters.includes(id)));
      return t;
    });

    const reads = chats.map(async (chatId, i) => (await host.messages.listWrittenFoldersAsync(chatId, null, i === 3)).folders.map(t => basename(t)).join(" "));
    const reading = Promise.all(reads).finally(() => { isReading = false; });
    while (isReading) {
      await StepPace.yieldAsync();
      yields++;
    }

    Assert.areEqual(Array.from(chats, () => "part-1 part-2 part-0").join("|"), (await reading).join("|"));
    Assert.isTrue(yields >= 6, String(yields));
    const shown = turns.flatMap((t, at) => t === 3 ? [at] : []);
    const others = turns.filter(t => t !== 3);
    const early = others.filter((chat, at) => {
      const before = others.slice(0, at);
      const taken = before.filter(t => t === chat).length;
      return others.slice(at).some(t => before.filter(u => u === t).length < taken);
    });
    Assert.isTrue(shown.length >= 3 && shown.every((at, turn) => at <= 2 * turn + 1), turns.join(" "));
    Assert.areEqual(String.empty, early.join(" "), turns.join(" "));
    Assert.areEqual(0, others.at(-1), turns.join(" "));
  }

  @TestMethod
  public async savesOlderRepliesFoldersInOneQueryAStepAndReadsNoTextThatOnlyStandsBesideAPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const text = "a line of the file\n".repeat(400);
    const long = `${"deep/".repeat(500)}a.ts`;
    const tool = (index: number, name: string, input: JsonObject): MessageDetail => new MessageDetail(index, DetailKind.Command, name, { tool: name, input }, "t");
    const files = Array.from({ length: 60 }, (_, i) => ({ path: `listed-${i}/a.ts`, kind: "add", diff: text }));
    const beside = [tool(0, "Write", { file_path: "written/a.ts", content: text }), tool(1, "Read", { file_path: "read/a.ts", note: text })];
    const stored = [tool(0, "Edit", { file_path: long, old_string: text, new_string: "x" }), tool(1, "Write", { file_path: "cut…", content: text }),
      new MessageDetail(2, DetailKind.FileChange, "Changed files", { changes: files }, "t")];
    const found: string[] = [];

    for (const [index, details] of [beside, stored].entries()) {
      const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
      const own = host.context.chatFolders.pathOf(chat.id);
      await host.messages.insertAsync(MessagesServiceTests.said(chat.id, index + 1, "tm-ada", MessageStatus.Completed, "t2", details));
      await host.context.messageShortening.whenEndedAsync();
      await StoredFacts.forgetFoldersAsync(host.context.database.connection);
      using trap = new StatementTrap(host.context.database.connection);
      const { folders } = await host.messages.listWrittenFoldersAsync(chat.id, null);
      found.push(folders.map(t => relative(own, t)).join("|"));
      Assert.areEqual(2, trap.count(Resources.selectChatWrittenReplies));
      Assert.areEqual(index, trap.count(Resources.selectMessageContentData));
    }

    Assert.areEqual("written", found[0]);
    Assert.areEqual([join(dirname(long)), "", ...files.map(t => dirname(t.path))].join("|"), found[1]);
  }

  @TestMethod
  public async leavesOtherWorkAsMuchTimeAfterEachStepOfAChatsWrittenFoldersAsTheStepTook(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const timer = new ManualTimer();
    const messages = new MessagesService(host.context, new StepPace(timer));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("src/a.ts")]));
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    const stepCost = 20;
    using _ = new StatementTrap(host.context.database.connection, t => {
      const start = performance.now();
      while (t.text === Resources.selectChatWrittenReplies && performance.now() - start < stepCost);
      return t;
    });
    let isRead = false;

    const reading = messages.listWrittenFoldersAsync(chat.id, null).then(t => {
      isRead = true;
      return t;
    });
    const waits: boolean[] = [];
    for (let step = 0; step < 2; step++) {
      while (timer.pending === 0)
        await StepPace.yieldAsync();
      waits.push(isRead || timer.pendingWithin(stepCost - 1) > 0);
      timer.advance(Resources.sharedPauseLimit);
    }
    const { folders } = await reading;

    Assert.areEqual("false,false", waits.join());
    Assert.areEqual("src", folders.map(t => basename(t)).join("|"));
  }

  @TestMethod
  public async countsNoWaitForTheDatabaseAsAStepOfAChatsWrittenFolders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const timer = new ManualTimer();
    const messages = new MessagesService(host.context, new StepPace(timer));
    const held = 200;
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("src/a.ts")]));
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    let isRead = false;
    const asked = performance.now();

    const holding = host.context.database.connection.runInTransactionAsync(async () => {
      await StepPace.yieldAsync();
      const start = performance.now();
      while (performance.now() - start < held);
    });
    const reading = messages.listWrittenFoldersAsync(chat.id, null).then(() => { isRead = true; });
    await holding;
    await timer.delayed;
    const shorter = timer.pendingWithin(Math.ceil(performance.now() - asked - held));
    while (!isRead) {
      timer.advance(Resources.sharedPauseLimit);
      await StepPace.yieldAsync();
    }
    await reading;

    Assert.areEqual(1, shorter);
  }

  @TestMethod
  public async readsTheNextChatsWrittenFoldersAfterAReadFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("src/a.ts")]));
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    let failures = 0;
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (t.text === Resources.selectChatWrittenReplies && failures++ === 0)
        throw new Error("The disk is gone.");
      return t;
    });

    const failed = Assert.throwsAsync(() => host.messages.listWrittenFoldersAsync(chat.id, null), Error);
    const { folders } = await host.messages.listWrittenFoldersAsync(chat.id, null);

    Assert.areEqual("The disk is gone.", (await failed).message);
    Assert.areEqual("src", folders.map(t => basename(t)).join("|"));
  }

  @TestMethod
  public async readsAChatsWrittenFoldersThroughItsWrittenRepliesIndexWithoutSorting(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const query = new SqlQuery(`EXPLAIN QUERY PLAN ${Resources.selectChatWrittenReplies}`, ["chat-1", -1, 1]);

    const plan = (await host.context.database.connection.queryAsync(query)).map(t => t.readString("detail"));

    Assert.isTrue(plan.some(t => t.startsWith("SEARCH f USING INDEX IX_messageFacts_chatId_sequence_written (chatId=? AND sequence>?)")), plan.join("; "));
    Assert.isFalse(plan.some(t => /^SCAN (messages|m)\b/u.test(t) || t.includes("TEMP B-TREE")), plan.join("; "));
  }

  @TestMethod
  @TestData(null)
  @TestData("reply-1")
  public async readsSavedFoldersThroughTheWrittenRepliesIndexWithoutSortingOrReadingAMessage(messageId: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();

    const query = new SqlQuery(`EXPLAIN QUERY PLAN ${Resources.selectWrittenFolders}`, ["chat-1", messageId]);
    const plan = (await host.context.database.connection.queryAsync(query)).map(t => t.readString("detail"));

    Assert.isTrue(plan.some(t => t.startsWith("SEARCH f USING INDEX IX_messageFacts_chatId_sequence_written (chatId=?")), plan.join("; "));
    Assert.isFalse(plan.some(t => /^(SCAN|SEARCH) (messages|m)\b/u.test(t) || t.startsWith("SCAN") || t.includes("TEMP B-TREE")), plan.join("; "));
  }

  @TestMethod
  public async answersSavedFoldersWithoutReadingAMessageOrWaitingForAChatWhoseOlderRepliesAreRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;
    const older = await host.chats.createAsync(new ChatCreateParams(null, null));
    const known = await host.chats.createAsync(new ChatCreateParams(null, null));
    const timer = new ManualTimer();
    const messages = new MessagesService(host.context, new StepPace(timer));
    await host.messages.insertAsync(MessagesServiceTests.said(older.id, 1, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("old/a.ts")]));
    await StoredFacts.forgetFoldersAsync(connection);
    await host.messages.insertAsync(MessagesServiceTests.said(known.id, 2, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("src/a.ts")]));
    let isRead = false;

    const reading = messages.listWrittenFoldersAsync(older.id, null).then(t => {
      isRead = true;
      return t;
    });
    await timer.delayed;
    using trap = new StatementTrap(connection);
    const { folders } = await messages.listWrittenFoldersAsync(known.id, null);
    const waited = isRead;
    const reads = [trap.count(Resources.selectChatWrittenReplies), trap.count(Resources.selectWrittenFolders)].join();
    while (!isRead) {
      timer.advance(Resources.sharedPauseLimit);
      await StepPace.yieldAsync();
    }
    const first = (await reading).folders;
    const counted = trap.count(Resources.selectChatWrittenReplies);
    const again = (await messages.listWrittenFoldersAsync(older.id, null)).folders;

    Assert.isFalse(waited);
    Assert.areEqual("0,1", reads);
    Assert.areEqual("src|old|old", [...folders, ...first, ...again].map(t => basename(t)).join("|"));
    Assert.areEqual(counted, trap.count(Resources.selectChatWrittenReplies));
  }

  @TestMethod
  public async savesTheSameFoldersForAnOlderReplyAsForANewOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const scratch = host.context.chatScratch.pathOf(chat.id);
    const tool = (name: string, input: JsonObject): MessageDetail =>
      new MessageDetail(0, DetailKind.Command, name, { tool: name, input, scratchRoot: scratch }, "t");
    const all = [tool("Write", { file_path: join(host.directory.path, "far", "a.ts"), content: "x" }),
      tool("Edit", { file_path: "web/../api/b.ts", old_string: "x", new_string: "y" }),
      tool("NotebookEdit", { notebook_path: "notes/c.ipynb", new_source: "x" }), tool("Read", { file_path: "read/d.ts" }),
      tool("Write", { file_path: join(scratch, "e.ts"), content: "x" }),
      new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes: [{ path: "f.ts", kind: { type: "update", move_path: "lib/f.ts" }, diff: null },
        { path: "api/g.ts", kind: "delete", diff: null }] }, "t")];
    for (const [index, details] of [all, all.slice(0, 1), all.slice(3, 4), [], all.toReversed()].entries())
      await host.messages.insertAsync(MessagesServiceTests.said(chat.id, index + 1, "tm-ada", index === 4 ? MessageStatus.Running : MessageStatus.Completed,
        index === 4 ? null : "t2", details));
    await host.messages.updateAsync(MessagesServiceTests.said(chat.id, 5, "tm-ada", MessageStatus.Running, null,
      [...all.toReversed(), MessagesServiceTests.wrote("last/h.ts")]));
    const saved = await StoredFacts.readFoldersAsync(connection);
    const before = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    await host.messages.findAsync("reply-5");
    await StoredFacts.forgetFoldersAsync(connection);

    const after = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    const own = host.context.chatFolders.pathOf(chat.id);

    Assert.areEqual(saved, await StoredFacts.readFoldersAsync(connection));
    Assert.areEqual(before.join("|"), after.join("|"));
    Assert.areEqual([join(host.directory.path, "far"), ...["api", "", "lib", "notes", "last"].map(t => join(own, t))].toSorted().join("|"),
      after.map(t => join(t)).toSorted().join("|"));
    Assert.areEqual("last", basename(after.at(-1) ?? ""));
  }

  @TestMethod
  public async keepsTheSavedFoldersAfterARewindAndFollowsTheChatsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    for (const [index, file] of ["api/a.ts", "web/b.ts", "api/c.ts"].entries())
      await host.messages.insertAsync(MessagesServiceTests.said(chat.id, index + 1, "tm-ada", MessageStatus.Completed, "t2",
        [MessagesServiceTests.wrote(file)]));
    const all = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    const elsewhere = join(host.directory.path, "elsewhere");

    await host.chats.removeFromAsync(chat.id, 3);
    const rewound = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;
    const attach = new SqlQuery("UPDATE chats SET json = json_set(json, '$.attachedFolder', ?) WHERE id = ?", [elsewhere, chat.id]);
    await host.context.database.connection.executeAsync(attach);
    const moved = (await host.messages.listWrittenFoldersAsync(chat.id, null)).folders;

    Assert.areEqual("web,api|api,web", [all, rewound].map(t => t.map(u => basename(u)).join()).join("|"));
    Assert.areEqual([join(elsewhere, "api"), join(elsewhere, "web")].join("|"), moved.join("|"));
  }

  @TestMethod
  public async listsTheOtherFoldersWhenAReplysMessageIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, "tm-ada", MessageStatus.Completed, "t2", [MessagesServiceTests.wrote("src/a.ts")]));
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO messageFacts "
      + "(messageId, chatId, sequence, isFinished, hasUsage, hasAttachments, hasPlan, hasSubAgent, hasRunningSubAgent, "
      + "hasWrites) VALUES ('gone', ?, 2, 0, 0, 0, 0, 0, 0, 1)", [chat.id]));

    const { folders } = await host.messages.listWrittenFoldersAsync(chat.id, null);

    Assert.areEqual("src", folders.map(t => basename(t)).join("|"));
  }

  @TestMethod
  public async readsWhyTheChatsLatestEarlierReplyThatTriedTookNoCheckpointAndListsNoReplyWhoseOnlyNoteRepeats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const plain = new MessageDetail(0, DetailKind.Note, "Plain", { changesNote: true }, "t");
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 1, null, MessageStatus.Completed, "t", []));
    await host.messages.setCheckpointAsync("reply-1", "checkpoint-1");
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 2, null, MessageStatus.Completed, "t", [plain, MessagesServiceTests.refused("TooLarge")]));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 3, null, MessageStatus.Completed, "t", [plain]));
    await host.messages.insertAsync(MessagesServiceTests.said(other.id, 4, null, MessageStatus.Completed, "t", [MessagesServiceTests.refused("HeldUp")]));
    await host.messages.insertAsync(MessagesServiceTests.said(chat.id, 5, null, MessageStatus.Completed, "t",
      [new MessageDetail(0, DetailKind.Note, "No checkpoint", { changesNote: true, checkpointReason: "LowDiskSpace", repeated: true }, "t")]));

    const found = [
      await host.messages.findEarlierCheckpointRefusalAsync(chat.id, 1),
      await host.messages.findEarlierCheckpointRefusalAsync(chat.id, 2),
      await host.messages.findEarlierCheckpointRefusalAsync(chat.id, 3),
      await host.messages.findEarlierCheckpointRefusalAsync(chat.id, 9),
      await host.messages.findEarlierCheckpointRefusalAsync(other.id, 4),
      await host.messages.findEarlierCheckpointRefusalAsync(other.id, 5)
    ];

    Assert.areEqual(JSON.stringify([null, null, "TooLarge", "LowDiskSpace", null, "HeldUp"]), JSON.stringify(found));
    Assert.areEqual("reply-2,reply-3", (await host.messages.replyPageAsync(new MessagePageParams(chat.id, null, null, 50), ReplyPanel.Changes)).replies
      .map(t => t.preview.id).sort().join(","));
  }

  @TestMethod
  public async findsTheEarlierCheckpointAttemptThroughTheChatsSequenceWithoutSorting(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const plan = (await host.context.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${Resources.selectEarlierCheckpointAttempt}`, ["chat-1", 5])))
      .map(t => t.readString("detail"));

    Assert.isTrue(plan.some(t => t.startsWith("SEARCH m USING ") && t.includes("chatId=? AND sequence<?")), plan.join("; "));
    Assert.isFalse(plan.some(t => /^SCAN (messages|m)/u.test(t) || t.includes("TEMP B-TREE")), plan.join("; "));
  }

  private static async assertKeepsUnreadableAsync(change: (message: Message) => string, position: number, step: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const connection = host.context.database.connection;
    const reply = await OpenReply.createAsync(host);
    const grown = OpenReply.withText(reply, "Grown");
    await host.messages.updateAsync(grown);
    const broken = MessagesServiceTests.userMessage(reply.chatId, 5, "Good");
    const copy = JSON.stringify(broken.toJson()).replace("Good", "Saved in the feed");
    const json = change(broken);
    await host.messages.insertAsync(broken);
    await connection.executeAsync(new SqlQuery("UPDATE __changes SET payload = ? WHERE entityId = ?", [copy, broken.id]));
    await connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [json, broken.id]));
    await connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [position, step, "t", broken.id]));

    const changes = await host.messages.listChangesAsync(0, 1000);

    Assert.areEqual(JSON.stringify(grown.toJson()), changes.filter(t => t.entityId === reply.id).at(-1)?.payload);
    Assert.areEqual(copy, changes.filter(t => t.entityId === broken.id).at(-1)?.payload);
    Assert.areEqual(`${position}`, await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(json, await OpenReply.readStoredAsync(host.context, broken.id));
  }

  private static refused(reason: string): MessageDetail {
    return new MessageDetail(0, DetailKind.Note, "No checkpoint", { changesNote: true, checkpointReason: reason }, "t");
  }

  private static provenance(): Provenance {
    return new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
  }

  private static wrote(file: string): MessageDetail {
    return new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes: [{ path: file, kind: "update", diff: null }] }, "t");
  }

  private static said(chatId: string, sequence: number, teammateId: string | null, status: MessageStatus, endedAt: string | null,
    details: readonly MessageDetail[]): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, status, details, provenance, "t",
      status === MessageStatus.Pending ? null : "t", endedAt, [], teammateId, teammateId);
  }

  private static teammateReply(chatId: string, sequence: number, teammateId: string, usage: ReplyUsage | null,
    nativeSessionId: string | null = null): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null),
      nativeSessionId, false, null, null, usage);
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, "msg-0", MessageStatus.Completed, [], provenance, "t",
      "t", "t2", [], teammateId, teammateId.toUpperCase());
  }

  private static detailsOf(message: Message | null): string {
    return `${String(message?.hasEarlierDetails)} [${message?.details.map(t => t.sequence).join(",") ?? String.empty}]`;
  }

  private static longCells(length: number, fill: string): readonly JsonValue[] {
    return Array.from({ length }, (_, index) => [index, fill.repeat(100)]);
  }

  private static scaledDown(budget: number): number {
    return budget / MessagesServiceTests.budgetScale;
  }

  private static withScaledDownBudgets(statement: SqlQuery): SqlQuery {
    const budgets = [ProtocolResources.messagePageLength, Resources.messageReadLength, Resources.shortenedReadLength];
    return new SqlQuery(statement.text, statement.parameters.map(t => budgets.some(u => u === t) ? MessagesServiceTests.scaledDown(Number(t)) : t));
  }

  private static userMessage(chatId: string, sequence: number, text: string): Message {
    const detail = new MessageDetail(0, DetailKind.Text, text, null, "t");
    return new Message(`msg-${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, "t", null, "t");
  }

  @TestMethod
  public async readsAStoredValueInRangesUpToTheRangeLength(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const output = "0123456789".repeat(ProtocolResources.contentRangeLength / 4);
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Text, "answer", null, "t"),
      new MessageDetail(1, DetailKind.Command, "$ run", { output: ["first", output] }, "t")]));
    const parts: string[] = [];
    const nexts: number[] = [];
    let offset = 0;
    for (;;) {
      const range = await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 1, "$.\"payload\".\"output\"[1]", offset));
      parts.push(range.text);
      nexts.push(range.next);
      if (range.isEnd)
        break;
      offset = range.next;
    }

    Assert.areEqual(output.length, parts.join(String.empty).length);
    Assert.isTrue(parts.join(String.empty) === output);
    Assert.areEqual(JSON.stringify([1, 2, 3].map(t => Math.min(output.length, t * ProtocolResources.contentRangeLength))), JSON.stringify(nexts));
    Assert.isTrue(parts.every(t => t.length <= ProtocolResources.contentRangeLength));
    Assert.areEqual("answer", (await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, "$.\"text\"", 0))).text);
  }

  @TestMethod
  public async readsALongValueToItsEndTakingItFromTheStoredRowOnceAndAgainOnceAMessageIsWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const output = "0123456789".repeat(ProtocolResources.contentRangeLength / 2);
    const changed = "abcdefghij".repeat(ProtocolResources.contentRangeLength / 2);
    const reply = MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { output }, "t")]);
    await host.messages.insertAsync(reply);
    using trap = new StatementTrap(host.context.database.connection);
    const read = (offset: number): Promise<ContentRange> => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, "$.\"payload\".\"output\"", offset));

    const first = await read(0);
    const second = await read(first.next);
    const before = trap.count(Resources.selectMessageContent);
    await host.messages.updateAsync(reply.withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { output: changed }, "t")]));
    const third = await read(second.next);
    const fourth = await read(third.next);
    const after = trap.count(Resources.selectMessageContent);

    Assert.isTrue(first.text + second.text === output.slice(0, 2 * ProtocolResources.contentRangeLength));
    Assert.isTrue(third.text + fourth.text === changed.slice(2 * ProtocolResources.contentRangeLength, 4 * ProtocolResources.contentRangeLength));
    Assert.areEqual(JSON.stringify([1, 2, false]), JSON.stringify([before, after, fourth.isEnd]));
  }

  @TestMethod
  public async keepsNoValueItReadWhileTheMessageWasWrittenInTheSameMillisecond(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const output = "0123456789".repeat(ProtocolResources.contentRangeLength / 5);
    const changed = "abcdefghij".repeat(ProtocolResources.contentRangeLength / 5);
    const reply = MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { output }, "t")]);
    await host.messages.insertAsync(reply);
    const connection = host.context.database.connection;
    const stamp = new SqlQuery("UPDATE messages SET updatedAt = ? WHERE id = ?", ["2026-12-10T03:00:00.000Z", reply.id]);
    await connection.executeAsync(stamp);
    const updated = reply.withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { output: changed }, "t")]);
    const writes: Promise<number>[] = [];
    using trap = new StatementTrap(connection, statement => {
      if (statement.text === Resources.selectMessageContent && writes.length === 0)
        writes.push(host.messages.updateAsync(updated).then(() => connection.executeAsync(stamp)));
      return statement;
    });
    const read = (offset: number): Promise<ContentRange> => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, "$.\"payload\".\"output\"", offset));

    const first = await read(0);
    await Promise.all(writes);
    const second = await read(first.next);

    Assert.areEqual(2, trap.count(Resources.selectMessageContent));
    Assert.isTrue(first.text === output.slice(0, ProtocolResources.contentRangeLength));
    Assert.isTrue(second.text === changed.slice(ProtocolResources.contentRangeLength, 2 * ProtocolResources.contentRangeLength));
  }

  @TestMethod
  public async readsAValueUnderAKeyWithAQuoteOrABackslashInRanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const output = "0123456789".repeat(ProtocolResources.contentRangeLength / 8);
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Command, "$ run", { ["a\"b\\c"]: output }, "t")]));
    const path = ContentClip.pathOf(["payload", "a\"b\\c"]);
    const first = await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, path, 0));
    const second = await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, path, first.next));
    const missing = ContentClip.pathOf(["payload", "a\"b"]);

    Assert.areEqual(JSON.stringify([ProtocolResources.contentRangeLength, false, output.length, true]), JSON.stringify([first.next, first.isEnd, second.next, second.isEnd]));
    Assert.isTrue(first.text + second.text === output);
    await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, missing, 0)), ServiceException);
  }

  @TestMethod
  public async walksAnEscapedPathThroughArraysAndObjectsAndRefusesOneThatLeavesThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Command, "$ run", { ["a\"b"]: [{ c: "x" }, null], ["q\""]: "s" }, "t")]));
    const misses = [["payload", "a\"b", "c"], ["payload", "a\"b", 1, "c"], ["payload", 0, "a\"b"], ["payload", "q\"", 0], ["payload", "a\"b"]];

    const found = await host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, ContentClip.pathOf(["payload", "a\"b", 0, "c"]), 0));

    Assert.areEqual("x", found.text);
    for (const segments of misses)
      await Assert.throwsAsync(() => host.messages.readContentAsync(new MessageContentReadParams("reply-1", 0, ContentClip.pathOf(segments), 0)), ServiceException);
  }

  @TestMethod
  public async refusesAContentReadThatFindsNoValue(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Command, "$ run", { output: "x" }, "t")]));
    const cases: readonly MessageContentReadParams[] = [
      new MessageContentReadParams("missing", 0, "$.\"payload\".\"output\"", 0),
      new MessageContentReadParams("reply-1", 1, "$.\"payload\".\"output\"", 0),
      new MessageContentReadParams("reply-1", 0, "$.\"payload\".\"other\"", 0)
    ];

    for (const params of cases) {
      const failure = await Assert.throwsAsync(() => host.messages.readContentAsync(params), ServiceException);

      Assert.areEqual(ErrorCode.NotFound, failure.info.name, params.path);
      Assert.areEqual(Resources.formatContentNotFound(params.messageId, params.sequence, params.path), failure.message);
    }
  }

  @TestMethod
  public async readsACutArrayOrObjectInRangesOfEntriesUpToTheRangeLengthAndAtLeastOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const cells = Array.from({ length: 180_000 }, (_, index) => index);
    const keys = Object.fromEntries(Array.from({ length: 80_000 }, (_, index) => [`k${String(index)}`, index]));
    const large = ["x".repeat(ProtocolResources.contentRangeLength + 1), "y"];
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Command, "$ run", { cells, keys, large }, "t")]));

    const read = async (path: string): Promise<readonly CutRange[]> => {
      const ranges: CutRange[] = [];
      for (let offset = 0; ;) {
        const range = await host.messages.readCutAsync(new MessageContentReadParams("reply-1", 0, path, offset));
        ranges.push(range);
        if (range.isEnd)
          return ranges;
        offset = range.next;
      }
    };
    const arrays = await read(ContentClip.pathOf(["payload", "cells"]));
    const fields = await read(ContentClip.pathOf(["payload", "keys"]));
    const longs = await read(ContentClip.pathOf(["payload", "large"]));

    Assert.isTrue(arrays.length > 1 && arrays.every(t => JSON.stringify(t.value).length <= ProtocolResources.contentRangeLength));
    Assert.areEqual(JSON.stringify(cells), JSON.stringify(arrays.flatMap(t => MessagesServiceTests.arrayOf(t.value))));
    Assert.isTrue(fields.length > 1 && fields.every(t => JSON.stringify(t.value).length <= ProtocolResources.contentRangeLength));
    Assert.areEqual(JSON.stringify(keys), JSON.stringify(Object.assign({}, ...fields.map(t => t.value))));
    Assert.areEqual(JSON.stringify([[1, false], [2, true]]), JSON.stringify(longs.map(t => [t.next, t.isEnd])));
  }

  @TestMethod
  public async readsALongCutToItsEndTakingItFromTheStoredRowOnceAndAgainOnceAMessageIsWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const cells = MessagesServiceTests.longCells(60_000, "a");
    const changed = MessagesServiceTests.longCells(60_000, "b");
    const reply = MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running)
      .withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { cells }, "t")]);
    await host.messages.insertAsync(reply);
    using trap = new StatementTrap(host.context.database.connection);
    const path = ContentClip.pathOf(["payload", "cells"]);
    const read = (offset: number): Promise<CutRange> => host.messages.readCutAsync(new MessageContentReadParams("reply-1", 0, path, offset));

    const first = await read(0);
    const second = await read(first.next);
    const third = await read(second.next);
    const before = trap.count(Resources.selectMessageCut);
    await host.messages.updateAsync(reply.withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { cells: changed }, "t")]));
    const fourth = await read(third.next);
    const fifth = await read(fourth.next);
    const after = trap.count(Resources.selectMessageCut);

    Assert.areEqual(JSON.stringify(cells.slice(0, third.next)), JSON.stringify([first, second, third].flatMap(t => MessagesServiceTests.arrayOf(t.value))));
    Assert.areEqual(JSON.stringify(changed.slice(third.next, fifth.next)), JSON.stringify([fourth, fifth].flatMap(t => MessagesServiceTests.arrayOf(t.value))));
    Assert.areEqual(JSON.stringify([1, 2, false]), JSON.stringify([before, after, fifth.isEnd]));
  }

  @TestMethod
  public async keepsALongCutWhileAShortOneIsReadBetweenItsRanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const cells = MessagesServiceTests.longCells(25_000, "a");
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running)
      .withDetails([new MessageDetail(0, DetailKind.Command, "$ run", { cells, few: [1, 2] }, "t")]));
    using trap = new StatementTrap(host.context.database.connection);
    const read = (name: string, offset: number): Promise<CutRange> =>
      host.messages.readCutAsync(new MessageContentReadParams("reply-1", 0, ContentClip.pathOf(["payload", name]), offset));

    const first = await read("cells", 0);
    const short = await read("few", 0);
    const second = await read("cells", first.next);
    const taken = trap.count(Resources.selectMessageCut);

    Assert.areEqual(JSON.stringify([[1, 2], true, 2]), JSON.stringify([short.value, short.isEnd, taken]));
    Assert.areEqual(JSON.stringify(cells.slice(0, second.next)), JSON.stringify([first, second].flatMap(t => MessagesServiceTests.arrayOf(t.value))));
  }

  @TestMethod
  public async readsACutObjectUnderAKeyWithAQuoteAndRefusesAPathWithNoArrayOrObject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(MessagesServiceTests.reply(chat.id, 1, MessageStatus.Running).withDetails([
      new MessageDetail(0, DetailKind.Command, "$ run", { ["a\"b"]: { c: 1, d: 2 }, output: "x" }, "t")]));
    const cases: readonly MessageContentReadParams[] = [
      new MessageContentReadParams("missing", 0, "$.\"payload\"", 0),
      new MessageContentReadParams("reply-1", 1, "$.\"payload\"", 0),
      new MessageContentReadParams("reply-1", 0, "$.\"payload\".\"output\"", 0),
      new MessageContentReadParams("reply-1", 0, "$.\"payload\".\"other\"", 0),
      new MessageContentReadParams("reply-1", 0, ContentClip.pathOf(["payload", "a\"c"]), 0)
    ];

    const found = await host.messages.readCutAsync(new MessageContentReadParams("reply-1", 0, ContentClip.pathOf(["payload", "a\"b"]), 1));

    Assert.areEqual(JSON.stringify({ value: { d: 2 }, next: 2, isEnd: true }), JSON.stringify(found.toJson()));
    for (const params of cases) {
      const failure = await Assert.throwsAsync(() => host.messages.readCutAsync(params), ServiceException);

      Assert.areEqual(ErrorCode.NotFound, failure.info.name, params.path);
      Assert.areEqual(Resources.formatCutNotFound(params.messageId, params.sequence, params.path), failure.message);
    }
  }

  private static arrayOf(value: JsonValue): readonly JsonValue[] {
    return Array.isArray(value) ? value : [];
  }

  private static reply(chatId: string, sequence: number, status: MessageStatus): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, "msg-0", status, [], provenance, "t",
      status === MessageStatus.Pending ? null : "t", null);
  }

  private static async planOfAsync(connection: SqlConnection, query: string, values: readonly (string | number)[]): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${query}`, values))).map(t => t.readString("detail"));
  }
}
