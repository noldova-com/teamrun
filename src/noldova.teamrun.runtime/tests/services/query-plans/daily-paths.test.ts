/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { ShellClients } from "@noldova/desktop.protocol";
import { RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  ChangeRecordMove, DatabaseContext, DiskRoom, MessagesService, NodeTimer, ProviderKindRegistry, QuietTime, Resources as CoreResources, SpaceMover
} from "@noldova/teamrun.core";
import {
  ApprovalListParams,
  ApprovalPendingParams,
  BackgroundTaskListParams,
  ChatDeleteParams,
  ChatFindParams,
  ChatIdParams,
  DraftReadParams,
  ChatListPartParams,
  ChatSearchParams,
  ChatWrittenFoldersParams,
  Harness,
  MessageContentReadParams,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageListParams,
  MessagePage,
  MessagePageParams,
  MessageSendParams,
  MessageShapeListParams,
  MessageStatus,
  MethodName,
  PageMethodName,
  TeammateCreateParams,
  TeammateIdParams,
  WaitingListParams
} from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseProvider, PageVersionMove, Resources, RuntimePart } from "@noldova/teamrun.runtime";
import { QueryPlanCheck, StatementRecorder, StressChatComposer } from "@noldova/teamrun.runtime/development";

import { AllowedRead } from "../../fixtures/allowed-read.fixture.js";
import { CheckpointsModule } from "../../fixtures/checkpoints-module.fixture.js";
import { GivenRegistries } from "../../fixtures/given-registries.fixture.js";
import { IdentifiedResult } from "../../fixtures/identified-result.fixture.js";
import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";
import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { RecordingPartContext } from "../../fixtures/recording-part-context.fixture.js";
import { ReportingAdapter } from "../../fixtures/reporting-adapter.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class DailyPathsTests {
  private static readonly PAIRS: number = 100;
  private static readonly PAGE: number = 50;
  private static readonly WHOLE: readonly AllowedRead[] = [
    new AllowedRead("messageText", CoreResources.selectChatsContaining, null)
  ];

  private static readonly SMALL: readonly AllowedRead[] = [
    new AllowedRead("messages", CoreResources.selectOpenReplies, "IX_messages_chatId_sequence_open"),
    new AllowedRead("messages", CoreResources.endUnreadReplies, "IX_messages_chatId_sequence_open"),
    new AllowedRead("messages", CoreResources.selectChatsMatching, "IX_messages_chatId_sequence_open"),
    new AllowedRead("messages", CoreResources.selectChatsContaining, "IX_messages_chatId_sequence_open"),
    new AllowedRead("messageFacts", CoreResources.selectRepliesWithRunningSubAgents, "IX_messageFacts_chatId_sequence_runningSubAgents"),
    new AllowedRead("approvals", CoreResources.selectUnsentAnswers, "IX_approvals_id_unsent")
  ];

  @TestMethod
  public async readNoLargeTableWholeButWhereTheListSays(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const recorder = new StatementRecorder(database);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new ReportingAdapter());
    const first = new RuntimePart(new GivenRegistries(registry), "1.2.3");
    await first.activateAsync(context);
    const project = await DailyPathsTests.createAsync(context, MethodName.ProjectOpen, { rootPath: directory.path });
    const chat = await DailyPathsTests.createAsync(context, MethodName.ChatCreate, { projectId: project, title: null });
    const provider = await DailyPathsTests.createAsync(context, MethodName.ProviderCreate,
      { kind: ReportingAdapter.id, label: "Work", profileDir: join(directory.path, "profile") });
    const teammate = await DailyPathsTests.createAsync(context, MethodName.TeammateCreate,
      new TeammateCreateParams("Alice", "Alice", provider, Harness.Provider, null, null).toJson());
    await first.deactivateAsync();
    await DailyPathsTests.seedAsync(database, directory.path, chat);
    const daily = new RecordingPartContext(directory.path, recorder, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(registry), "1.2.3");
    try {
      recorder.startPath("Starting TeamRun");
      await part.activateAsync(daily);
      await daily.giveWindowKeysAsync(new Set(["main"]));
      await DailyPathsTests.readCatalogAsync(daily, project);
      recorder.startPath("Opening a chat");
      const reply = await DailyPathsTests.openChatAsync(daily, chat);
      recorder.startPath("Scrolling a chat to its start");
      await DailyPathsTests.scrollAsync(daily, chat);
      recorder.startPath("Opening a reply's steps");
      await DailyPathsTests.openReplyAsync(daily, reply);
      recorder.startPath("Opening a teammate's profile");
      await DailyPathsTests.callAsync(daily, MethodName.TeammateWorkRead, new TeammateIdParams(teammate).toJson());
      await DailyPathsTests.callAsync(daily, PageMethodName.PageEditedList, new TeammateIdParams(teammate).toJson());
      recorder.startPath("Searching");
      await DailyPathsTests.searchAsync(daily);
      recorder.startPath("Sending a message and streaming its reply");
      const ended = daily.whenAwakeEnds();
      await DailyPathsTests.callAsync(daily, MethodName.MessageSend,
        new MessageSendParams(chat, `@Alice ${ReportingAdapter.task}`, null, null, [], [teammate]).toJson());
      await ended;
      const answered = MessagePage.fromJson(await DailyPathsTests.callAsync(daily, MethodName.MessagePage,
        new MessagePageParams(chat, null, null, DailyPathsTests.PAGE).toJson())).messages.at(-1);
      Assert.areEqual(`${MessageStatus.Completed} ${ReportingAdapter.answer}`, `${answered?.status} ${answered?.details.map(t => t.text).join()}`);
      recorder.startPath("Deleting a chat");
      await DailyPathsTests.callAsync(daily, MethodName.ChatDelete, new ChatDeleteParams(chat).toJson());
    }
    finally {
      await part.deactivateAsync();
    }

    const scans = new QueryPlanCheck(database).findFullScans(recorder.statements);

    Assert.areEqual(AllowedRead.describe([...DailyPathsTests.WHOLE, ...DailyPathsTests.SMALL]), AllowedRead.describe(scans.map(t => AllowedRead.ofScan(t))),
      scans.join("\n"));
    for (const statement of [CoreResources.selectSearchStep, CoreResources.selectEdgeStep, CoreResources.selectPhraseStep]) {
      Assert.isTrue(recorder.statements.some(t => t.text === statement), statement);
      Assert.isTrue(statement.includes("rowid < CAST(? AS INTEGER) ORDER BY rowid DESC LIMIT ?"), statement);
    }
    for (const statement of [CoreResources.selectSearchHits, CoreResources.selectTitleStep])
      Assert.isTrue(recorder.statements.some(t => t.text === statement), statement);
  }

  @TestMethod
  public async moveOlderDataWithoutReadingALargeTableWhole(): Promise<void> {
    using pages = new PagesHarness();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    database.run("INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES ('Chat', 'c1', 'Update', '{}', '2026-12-27T00:00:00.000Z')");
    const recorder = new StatementRecorder(database);
    database.run("INSERT INTO pages (id, chatId, json, updatedAt) VALUES ('p1', 'c1', '{}', '2026-12-27T00:00:00.000Z')");
    database.run("INSERT INTO pageVersions (pageId, version, chatId, json, html, createdAt) "
      + "VALUES ('p1', 1, 'c1', '{}', 'one', '2026-12-27T00:00:00.000Z'), ('p1', 2, 'c1', '{}', 'two', '2026-12-27T00:00:00.000Z')");
    recorder.startPath("Moving older data into its smaller form");
    const moved = pages.restart(recorder);
    const timer = new NodeTimer();

    await using mover = new SpaceMover(pages.connection, [new ChangeRecordMove(pages.connection), new PageVersionMove(pages.connection, moved)],
      () => Promise.resolve(new Date()), new Date(0), new QuietTime(timer), new DiskRoom(pages.directory.path), pages, timer);
    mover.start();
    await mover.whenEndedAsync();

    const scans = new QueryPlanCheck(database).findFullScans(recorder.statements);
    Assert.areEqual("", pages.lines.join("\n"));
    Assert.isTrue(recorder.statements.some(t => t.text.startsWith("UPDATE pageVersions SET html = '', packed")));
    Assert.areEqual("__changes null,messages IX_messages_chatId_sequence_open,pageVersions null",
      scans.map(t => AllowedRead.ofScan(t)).map(t => `${t.table} ${t.index}`).sort().join(), scans.join("\n"));
    for (const scan of scans.filter(t => t.table !== "messages"))
      Assert.isTrue(/ WHERE (?:rowid|sequence) > \? .*LIMIT \?$/.test(scan.statement.text), scan.statement.text);
  }

  private static async readCatalogAsync(context: RecordingPartContext, project: string): Promise<void> {
    for (const method of [MethodName.ProjectList, MethodName.ProviderList, MethodName.TeammateList, MethodName.MessageListOpen, MethodName.TeammateUsageList,
      MethodName.TeammateLastReplyList, MethodName.ReadingPositionList, MethodName.CreatedPullRequestList])
      await DailyPathsTests.callAsync(context, method, null);
    await DailyPathsTests.callAsync(context, MethodName.ChatListPart, new ChatListPartParams(project).toJson());
    await DailyPathsTests.callAsync(context, MethodName.ApprovalListPending, new ApprovalPendingParams(null).toJson());
    await DailyPathsTests.callAsync(context, MethodName.ProviderKindInstallationList, null);
  }

  private static async openChatAsync(context: RecordingPartContext, chat: string): Promise<string> {
    const params = new MessagePageParams(chat, null, null, DailyPathsTests.PAGE).toJson();
    const page = MessagePage.fromJson(await DailyPathsTests.callAsync(context, MethodName.MessagePage, params));
    for (const method of [MethodName.MessageActivityPage, MethodName.MessageChangesPage, MethodName.MessagePlanPage, MethodName.MessageSubAgentsPage])
      await DailyPathsTests.callAsync(context, method, params);
    for (const method of [MethodName.ChatListMembers, MethodName.RunOutputList, PageMethodName.PageList])
      await DailyPathsTests.callAsync(context, method, new ChatIdParams(chat).toJson());
    await DailyPathsTests.callAsync(context, MethodName.DraftRead, new DraftReadParams(chat, "main").toJson());
    await DailyPathsTests.callAsync(context, MethodName.ApprovalList, new ApprovalListParams(chat).toJson());
    await DailyPathsTests.callAsync(context, MethodName.BackgroundTaskList, new BackgroundTaskListParams(chat, null, DailyPathsTests.PAGE).toJson());
    await DailyPathsTests.callAsync(context, MethodName.WaitingMessageList, new WaitingListParams(chat).toJson());
    await DailyPathsTests.callAsync(context, MethodName.ChatWrittenFolders, new ChatWrittenFoldersParams(chat, null).toJson());
    await DailyPathsTests.callAsync(context, MethodName.MessageList, new MessageListParams(chat, null).toJson());
    await DailyPathsTests.callAsync(context, MethodName.MessageShapeList, new MessageShapeListParams(chat, page.count, DailyPathsTests.PAGE).toJson());
    const reply = page.messages.at(-1);
    Assert.isDefined(reply);
    await DailyPathsTests.callAsync(context, MethodName.ApprovalList, new ApprovalListParams(chat, null, reply.id).toJson());
    return reply.id;
  }

  private static async scrollAsync(context: RecordingPartContext, chat: string): Promise<void> {
    let before: number | null = null;
    let hasEarlier = true;
    while (hasEarlier) {
      const page: MessagePage = MessagePage.fromJson(await DailyPathsTests.callAsync(context, MethodName.MessagePage,
        new MessagePageParams(chat, before, null, DailyPathsTests.PAGE).toJson()));
      before = page.messages[0]?.sequence ?? null;
      hasEarlier = page.hasEarlier;
    }
  }

  private static async openReplyAsync(context: RecordingPartContext, reply: string): Promise<void> {
    for (const method of [MethodName.MessageSummary, MethodName.MessageDetails])
      await DailyPathsTests.callAsync(context, method, new MessageIdParams(reply).toJson());
    await DailyPathsTests.callAsync(context, MethodName.MessageDetailsPage, new MessageDetailsPageParams(reply, null).toJson());
    await DailyPathsTests.callAsync(context, MethodName.MessageContentRead, new MessageContentReadParams(reply, 0, "$.\"text\"", 0).toJson());
  }

  private static async searchAsync(context: RecordingPartContext): Promise<void> {
    for (const query of ["TURN-00001", "TU", " TU", " the "]) {
      await DailyPathsTests.callAsync(context, MethodName.MessageSearch, new ChatSearchParams(query, DailyPathsTests.PAGE).toJson());
      await DailyPathsTests.callAsync(context, MethodName.ChatSearch, new ChatSearchParams(query, DailyPathsTests.PAGE).toJson());
      await DailyPathsTests.callAsync(context, MethodName.ChatFind, new ChatFindParams(query, DailyPathsTests.PAGE).toJson());
    }
  }

  private static async createAsync(context: RecordingPartContext, method: MethodName, payload: JsonValue): Promise<string> {
    return IdentifiedResult.fromJson(await DailyPathsTests.callAsync(context, method, payload)).id;
  }

  private static async callAsync(context: RecordingPartContext, method: MethodName | PageMethodName, payload: JsonValue): Promise<JsonValue> {
    const handler = context.methods.get(Resources.formatQualifiedName(context.moduleId, method));
    Assert.isDefined(handler, `The part did not register ${method}.`);
    return await handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1));
  }

  private static async seedAsync(database: MemoryModuleDatabase, folder: string, chat: string): Promise<void> {
    await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", folder)), folder);
    const messages = new MessagesService(seeding);
    for (const message of new StressChatComposer(chat, folder, []).compose(DailyPathsTests.PAIRS, new Date()))
      await messages.insertAsync(message);
  }
}
