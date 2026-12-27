/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";

import { FrameWriter, Response as WireResponse } from "@noldova/desktop.protocol";
import { MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, MessagesService, ProviderKindRegistry, Resources as CoreResources } from "@noldova/teamrun.core";
import {
  Chat,
  ChatSearchParams,
  ContentRange,
  Department,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessageDetailsAfterParams,
  MessageShapeListParams,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageListParams,
  MessagePage,
  MessagePageParams,
  MessageStatus,
  MethodName,
  NodeType,
  ObservedSettings,
  Organization,
  OrganizationParent,
  Project,
  Provenance,
  RequestedSettings,
  Resources as ProtocolResources,
  Teammate,
  TeammatePlacement
} from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseProvider, Resources, RuntimePart } from "@noldova/teamrun.runtime";

import { CheckpointsModule } from "../fixtures/checkpoints-module.fixture.js";
import { GivenRegistries } from "../fixtures/given-registries.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class OversizedChatTests {
  private static readonly OUTPUT_LENGTH: number = 17_000_000;
  private static readonly REPLIES: number = 28;
  private static readonly STEPS: number = 600;
  private static readonly UNITS: number = 2_000;
  private static readonly WRITTEN_AT: string = "2026-12-22T20:00:00.000Z";

  @TestMethod
  public async opensAChatWithAnOutputOverTheFrameCapAtItsEndAndReadsTheWholeOutputInRanges(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    try {
      const chatId = await OversizedChatTests.createChatAsync(context, directory.path);
      const output = "0123456789".repeat(OversizedChatTests.OUTPUT_LENGTH / 10);
      await OversizedChatTests.seedAsync(database, directory.path, [OversizedChatTests.user(chatId, 0),
        OversizedChatTests.reply(chatId, 1, [new MessageDetail(0, DetailKind.Command, "$ build", { output }, "t")])]);

      const page = MessagePage.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessagePage, new MessagePageParams(chatId, null, null, 50).toJson()));
      const clip = page.messages.at(-1)?.details[0]?.clips[0];
      Assert.isDefined(clip);
      const full = await OversizedChatTests.readAsync(context, "r1", 0, clip.path);

      Assert.isTrue(OversizedChatTests.OUTPUT_LENGTH > ProtocolResources.frameLength);
      Assert.areEqual("[0,1]", JSON.stringify(page.messages.map(t => t.sequence)));
      Assert.isFalse(page.hasEarlier);
      Assert.areEqual("$.\"payload\".\"output\"", clip.path);
      Assert.areEqual(OversizedChatTests.OUTPUT_LENGTH, clip.length);
      Assert.areEqual(output.length, full.length);
      Assert.isTrue(full === output);
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async scrollsAChatOfManyLargeItemsBackToItsStartAndServesEveryContentMethodUnderTheFrameCap(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    try {
      const chatId = await OversizedChatTests.createChatAsync(context, directory.path);
      const text = "answer ".repeat(50_000);
      const replies = Array.from({ length: OversizedChatTests.REPLIES }, (_, index) => OversizedChatTests.reply(chatId, index, [
        new MessageDetail(0, DetailKind.Text, text, null, "t"),
        ...[1, 2, 3, 4].map(t => new MessageDetail(t, DetailKind.Command, "$ run", { output: `output ${index} `.repeat(20_000) }, "t"))]));
      await OversizedChatTests.seedAsync(database, directory.path, replies);

      const pages: MessagePage[] = [MessagePage.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessagePage,
        new MessagePageParams(chatId, null, null, 50).toJson()))];
      for (let page = pages[0]; !Object.isUndefined(page) && page.hasEarlier; page = pages.at(-1))
        pages.push(MessagePage.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessagePage,
          new MessagePageParams(chatId, page.messages[0]?.sequence ?? 0, null, 50).toJson())));
      const shown = pages.toReversed().flatMap(t => t.messages);
      const newest = shown.at(-1);
      const clip = newest?.details[0]?.clips[0];
      Assert.isDefined(clip);
      const outcomes = await OversizedChatTests.outcomesAsync(context, chatId, `r${OversizedChatTests.REPLIES - 1}`);
      const lists = await OversizedChatTests.listsAsync(context, chatId);

      Assert.areEqual(JSON.stringify(replies.map(t => t.sequence)), JSON.stringify(shown.map(t => t.sequence)));
      Assert.isTrue(pages.length > 1);
      Assert.areEqual(JSON.stringify(replies.map(t => t.sequence)), JSON.stringify(lists.flat().map(t => t.sequence)));
      Assert.isTrue(lists.length > 2);
      Assert.areEqual(text, await OversizedChatTests.readAsync(context, `r${OversizedChatTests.REPLIES - 1}`, 0, clip.path));
      Assert.areEqual(JSON.stringify([
        "MessageList served", "MessageListOpen served", "MessageSearch served", "MessageSummary served", "MessageDetails served",
        "MessageDetailsAfter served", "MessageDetailsPage served", "MessageActivityPage served", "MessageChangesPage served", "MessagePlanPage served",
        "MessageSubAgentsPage served", "MessageShapeList served", "TeammateLastReplyList served"
      ]), JSON.stringify(outcomes));
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async answersATeammatesToolsWithLongMessagesAndPagesWithinNoldovaDesktopsLimits(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    try {
      const chatId = await OversizedChatTests.createChatAsync(context, directory.path);
      const text = "answer ".repeat(50_000);
      const whole = "word ".repeat(40_000);
      await OversizedChatTests.seedAsync(database, directory.path, [text, whole, whole].map((t, index) =>
        OversizedChatTests.reply(chatId, index, [new MessageDetail(0, DetailKind.Text, t, null, "t")])));
      const page = MessagePage.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessagePage, new MessagePageParams(chatId, null, null, 50).toJson()));
      const clip = page.messages[0]?.details[0]?.clips[0];
      Assert.isDefined(clip);
      writeFileSync(directory.resolve("page.html"), `<p>${"words ".repeat(500_000)}</p>`);
      const session = context.tools.openSession(`${chatId}/default`, { [Resources.terminalFolderBinding]: directory.path, [Resources.browserAgentBinding]: "Bob" });

      const listed = await session.callAsync("teamrun_list_messages", { chat_id: chatId });
      const read = await session.callAsync("teamrun_read_content", { message_id: "r0", path: clip.path, detail: 0, length: 1_048_576 });
      const shown = await session.callAsync("teamrun_show_page", { path: "page.html", title: "Words" });
      Assert.isFalse(shown.isFailure);
      const opened = await session.callAsync("teamrun_read_page", { page_id: JsonReader.parse(String(shown.content[0]?.value)).readString("id") });
      session.end();

      for (const result of [listed, read, opened]) {
        Assert.isFalse(result.isFailure);
        Assert.isTrue(result.content.length > 1);
      }
      Assert.isTrue(read.content.map(t => t.value).join(String.empty).includes(text));
      Assert.areEqual(Resources.toolAnswerCut, opened.content.at(-1)?.value);
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async givesATeammateTheFirstAndTheLastWordsOfAReplyWithMoreStepsThanOnePageHolds(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    try {
      const chatId = await OversizedChatTests.createChatAsync(context, directory.path);
      const steps = Array.from({ length: OversizedChatTests.STEPS }, (_, index) =>
        new MessageDetail(index + 1, DetailKind.Command, "$ run", { output: "o".repeat(3_500) }, "t"));
      await OversizedChatTests.seedAsync(database, directory.path, [OversizedChatTests.reply(chatId, 0,
        [new MessageDetail(0, DetailKind.Text, "I start here.", null, "t"), ...steps, new MessageDetail(OversizedChatTests.STEPS + 1, DetailKind.Text, "I end here.", null, "t")])]);
      const page = MessagePage.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessagePage,
        new MessagePageParams(chatId, null, null, 1).toJson()));
      const session = context.tools.openSession(`${chatId}/default`, {});

      const listed = await session.callAsync("teamrun_list_messages", { chat_id: chatId, limit: 1 });
      session.end();

      Assert.isTrue(page.messages[0]?.hasEarlierDetails === true);
      Assert.isFalse(listed.isFailure);
      const text = listed.content.map(t => t.value).join(String.empty);
      Assert.isTrue(text.includes("I start here.\n\nI end here."), text.slice(0, 500));
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async answersATeammatesOrganizationToolWithALongTreeWithinNoldovaDesktopsLimits(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    try {
      await OversizedChatTests.seedOrganizationAsync(database, directory.path, "t1");
      const session = context.tools.openSession("c1/t1", {});

      const result = await session.callAsync(Resources.readOrganizationTool, {});
      session.end();

      Assert.isFalse(result.isFailure, result.isFailure ? result.message : String.empty);
      Assert.isTrue(result.content.length > 1);
      const [tree] = JsonReader.parse(`{"trees":${result.content.map(t => t.value).join(String.empty)}}`).readObjectArray("trees");
      Assert.areEqual(OversizedChatTests.UNITS, tree?.readObjectArray(Resources.unitsField).length);
    }
    finally {
      await part.deactivateAsync();
    }
  }

  private static async outcomesAsync(context: RecordingPartContext, chatId: string, messageId: string): Promise<string[]> {
    const calls: readonly [MethodName, JsonValue][] = [
      [MethodName.MessageList, new MessageListParams(chatId, null).toJson()],
      [MethodName.MessageListOpen, null],
      [MethodName.MessageSearch, new ChatSearchParams("output", 50).toJson()],
      [MethodName.MessageSummary, new MessageIdParams(messageId).toJson()],
      [MethodName.MessageDetails, new MessageIdParams(messageId).toJson()],
      [MethodName.MessageDetailsAfter, new MessageDetailsAfterParams(messageId, 0, [0]).toJson()],
      [MethodName.MessageDetailsPage, new MessageDetailsPageParams(messageId, null).toJson()],
      [MethodName.MessageActivityPage, new MessagePageParams(chatId, null, null, 50).toJson()],
      [MethodName.MessageChangesPage, new MessagePageParams(chatId, null, null, 50).toJson()],
      [MethodName.MessagePlanPage, new MessagePageParams(chatId, null, null, 50).toJson()],
      [MethodName.MessageSubAgentsPage, new MessagePageParams(chatId, null, null, 50).toJson()],
      [MethodName.MessageShapeList, new MessageShapeListParams(chatId, 50, 50).toJson()],
      [MethodName.TeammateLastReplyList, null]
    ];
    const outcomes: string[] = [];
    for (const [method, payload] of calls)
      outcomes.push(`${method} ${await OversizedChatTests.outcomeAsync(context, method, payload)}`);
    return outcomes;
  }

  private static async listsAsync(context: RecordingPartContext, chatId: string): Promise<Message[][]> {
    const lists: Message[][] = [];
    for (let after: number | null = null; ;) {
      const reply: unknown = await OversizedChatTests.callAsync(context, MethodName.MessageList, new MessageListParams(chatId, after).toJson());
      const listed = Array.isArray(reply) ? reply.map((t: unknown) => Message.fromJson(t)) : [];
      if (listed.length === 0)
        return lists;
      lists.push([...listed]);
      after = listed.at(-1)?.sequence ?? null;
    }
  }

  private static async outcomeAsync(context: RecordingPartContext, method: MethodName, payload: JsonValue): Promise<string> {
    try {
      await OversizedChatTests.callAsync(context, method, payload);
      return "served";
    }
    catch (error) {
      if (!(error instanceof MethodFailureException) || !error.failure.message.includes(method))
        throw error;
      return String(error.failure.code);
    }
  }

  private static async readAsync(context: RecordingPartContext, messageId: string, sequence: number, path: string): Promise<string> {
    const parts: string[] = [];
    let offset = 0;
    for (;;) {
      const range = ContentRange.fromJson(await OversizedChatTests.callAsync(context, MethodName.MessageContentRead,
        new MessageContentReadParams(messageId, sequence, path, offset).toJson()));
      parts.push(range.text);
      if (range.isEnd)
        return parts.join(String.empty);
      offset = range.next;
    }
  }

  private static async callAsync(context: RecordingPartContext, method: MethodName, payload: JsonValue): Promise<JsonValue> {
    const handler = context.methods.get(Resources.formatQualifiedName(context.moduleId, method));
    Assert.isDefined(handler);
    const reply = await handler.handleAsync(new RequestContext("tests", payload, new AbortController().signal, 1));
    new FrameWriter().write(WireResponse.success("r1", reply));
    return reply;
  }

  private static async createChatAsync(context: RecordingPartContext, rootPath: string): Promise<string> {
    const project = Project.fromJson(await OversizedChatTests.callAsync(context, MethodName.ProjectOpen, { rootPath }));
    return Chat.fromJson(await OversizedChatTests.callAsync(context, MethodName.ChatCreate, { projectId: project.id, title: null })).id;
  }

  private static async seedAsync(database: MemoryModuleDatabase, folder: string, messages: readonly Message[]): Promise<void> {
    await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", folder)), folder);
    const service = new MessagesService(seeding);
    for (const message of messages)
      await service.insertAsync(message);
  }

  private static async seedOrganizationAsync(database: MemoryModuleDatabase, folder: string, teammateId: string): Promise<void> {
    const organization = new Organization("o1", "Studio", null, 0, "t", "t", [new NodeType("team", "Team", null, null, "t", "t")], [], []);
    const teammate = new Teammate(teammateId, "Ada", null, "v1", Harness.Provider, null, null, "t", "t");
    const placement = new TeammatePlacement(teammateId, OrganizationParent.person, 0);
    await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", folder)), folder);
    await seeding.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(CoreResources.insertOrganization, [organization.id, JSON.stringify(organization.toJson()), "t", "t"]));
      await transaction.executeAsync(new SqlQuery(CoreResources.insertTeammate, [teammate.id, "ada", JSON.stringify(teammate.toJson()), "t", "t"]));
      await transaction.executeAsync(
        new SqlQuery(CoreResources.insertTeammatePlacement, [organization.id, placement.teammateId, JSON.stringify(placement.toJson())]));
      for (let index = 0; index < OversizedChatTests.UNITS; index++) {
        const unit = new Department(`d${index}`, `${"Studio ".repeat(12)}${index}`, "team", OrganizationParent.person, null, index, "t", "t");
        await transaction.executeAsync(
          new SqlQuery(CoreResources.insertDepartment, [unit.id, organization.id, unit.parentId, JSON.stringify(unit.toJson()), "t", "t"]));
      }
    });
  }

  private static user(chatId: string, sequence: number): Message {
    return new Message(`u${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null,
      OversizedChatTests.WRITTEN_AT, null, OversizedChatTests.WRITTEN_AT);
  }

  private static reply(chatId: string, sequence: number, details: readonly MessageDetail[]): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed, details, provenance,
      OversizedChatTests.WRITTEN_AT, OversizedChatTests.WRITTEN_AT, OversizedChatTests.WRITTEN_AT);
  }
}
