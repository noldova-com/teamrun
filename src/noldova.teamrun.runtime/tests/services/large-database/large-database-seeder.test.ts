/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, statSync } from "node:fs";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { DataDirectory, ModuleDatabase, OwnershipLock } from "@noldova/desktop.runtime";
import { ChatsService, DatabaseContext, MessagesService, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatSearchParams, DetailKind, type Message, MessageListParams } from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseProvider, RuntimePartException } from "@noldova/teamrun.runtime";
import { LargeChatShape, LargeDatabaseSeeder } from "@noldova/teamrun.runtime/development";

import { RecordingOutput } from "../../fixtures/recording-output.fixture.js";
import { SeededChat } from "../../fixtures/seeded-chat.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LargeDatabaseSeederTests {
  private static readonly BYTES: number = 20_000_000;

  @TestMethod
  public async growsTheDatabaseToTheSizeWithChatsThatReadAndSearchLikeTheOnesTheServicesWrote(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    const output = new RecordingOutput();

    await new LargeDatabaseSeeder(directory, output, [new LargeChatShape(2, 10, 1), new LargeChatShape(1, 30, 3)]).seedAsync(LargeDatabaseSeederTests.BYTES);

    const file = directory.locateModuleDatabase("teamrun");
    const seeded = await SeededChat.readAsync(directory);
    const [copy] = seeded.chats;
    const template = seeded.chats.findLast(t => t.projectId === copy?.projectId);
    Assert.isDefined(template);
    Assert.isDefined(copy);
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), output);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder);
    const messages = await new MessagesService(context).listAsync(new MessageListParams(copy.id, null));
    const approvals = await context.database.connection.queryAsync(new SqlQuery("SELECT m.sequence FROM approvals a JOIN messages m ON m.id = a.messageId AND m.chatId = a.chatId "
      + "AND m.id = json_extract(a.json, '$.messageId') WHERE a.chatId = ? ORDER BY m.sequence", [copy.id]));
    const woken = await context.database.connection.queryAsync(new SqlQuery("SELECT m.sequence FROM chatWakes w JOIN backgroundTasks b ON b.id = json_extract(w.json, '$.watchedIds[0]') "
      + "AND b.chatId = w.chatId JOIN messages m ON m.id = json_extract(w.json, '$.sourceMessageId') AND m.id = json_extract(b.json, '$.messageId') AND m.chatId = w.chatId "
      + "WHERE w.chatId = ? AND json_extract(w.json, '$.id') = w.id AND json_extract(b.json, '$.id') = b.id ORDER BY m.sequence", [copy.id]));
    const found = await new ChatsService(context).searchMessagesAsync(new ChatSearchParams(copy.id.slice(-12), 50));
    const rows = await context.database.connection.queryAsync(new SqlQuery("SELECT (SELECT count(*) FROM messages) AS messages, (SELECT count(*) FROM messageText) AS texts, "
      + "(SELECT count(*) FROM messageFacts f JOIN messages m ON m.id = f.messageId AND m.chatId = f.chatId AND m.sequence = f.sequence "
      + `AND f.isFinished = coalesce(${CoreResources.formatFinishedReply("m")}, 0)) AS facts, `
      + "(SELECT count(*) FROM pages) AS pages, (SELECT count(*) FROM pageVersions v JOIN pages p ON p.id = v.pageId AND p.chatId = v.chatId) AS versions, "
      + "(SELECT count(*) FROM chats) AS chats, (SELECT count(*) FROM __changes WHERE entity = 'Message') AS changes, (SELECT count(*) FROM pragma_foreign_key_check()) AS broken"));
    const [counts] = rows;
    Assert.isDefined(counts);

    Assert.isTrue(statSync(file).size >= LargeDatabaseSeederTests.BYTES, `${statSync(file).size} bytes`);
    Assert.isTrue(statSync(file).size < LargeDatabaseSeederTests.BYTES * 1.5, `${statSync(file).size} bytes`);
    Assert.areEqual(3, seeded.projects.length);
    Assert.areEqual(Array.from(messages, (_, index) => index).join(), messages.map(t => t.sequence).join());
    Assert.isTrue(messages.every(t => t.chatId === copy.id && t.id.endsWith(copy.id.slice(-12))));
    Assert.areEqual(messages[0]?.id, messages[1]?.inReplyTo);
    Assert.areNotEqual(template.id, copy.id);
    Assert.areEqual(messages.filter(t => t.sequence % 20 === 1).map(t => t.sequence).join(), approvals.map(t => t.readInteger("sequence")).join());
    Assert.areEqual(approvals.map(t => t.readInteger("sequence")).join(), woken.map(t => t.readInteger("sequence")).join());
    Assert.isTrue(found.hits.length > 0 && found.hits.every(t => t.chatId === copy.id));
    Assert.isTrue(LargeDatabaseSeederTests.kindsOf(messages).isSupersetOf(new Set([DetailKind.Command, DetailKind.FileChange, DetailKind.Note, DetailKind.Reasoning, DetailKind.Text])));
    Assert.areEqual(counts.readInteger("messages"), counts.readInteger("texts"));
    Assert.areEqual(counts.readInteger("messages"), counts.readInteger("facts"));
    Assert.areEqual(counts.readInteger("messages"), counts.readInteger("changes"));
    Assert.areEqual(counts.readInteger("chats"), counts.readInteger("pages"));
    Assert.areEqual(counts.readInteger("chats"), counts.readInteger("versions"));
    Assert.areEqual(0, counts.readInteger("broken"));
    Assert.isTrue(output.text.includes(`Wrote ${file}: 0.0`));
  }

  @TestMethod
  public async writesAChangeOf24000LinesInEveryHundredthReply(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);

    await new LargeDatabaseSeeder(directory, new RecordingOutput(), [new LargeChatShape(1, 100, 1)]).seedAsync(1);

    const { messages } = await SeededChat.readAsync(directory);
    const large = messages.filter(t => JSON.stringify(t.toJson()).includes("@@ -1,24000 +1,24000 @@"));
    Assert.areEqual("199", large.map(t => t.sequence).join());
  }

  @TestMethod
  public async writesTheChatsWholeAndTheFirstReclaimKeepsTheirLongValuesApartWithEveryMessageReadingTheSame(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new LargeDatabaseSeeder(directory, new RecordingOutput(), [new LargeChatShape(1, 50, 1)]).seedAsync(1);
    const before = (await SeededChat.readAsync(directory)).messages.map(t => JSON.stringify(t.toJson()));
    const moduleFolder = directory.locateModuleFolder("teamrun");
    const counts = "SELECT (SELECT group_concat(work) FROM owedReclaims) AS owed, (SELECT count(*) FROM messageContents) AS contents, "
      + "(SELECT sum(octet_length(json)) FROM messages) AS bytes";
    {
      using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
      const options = new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder));
      await using context = DatabaseContext.attach(options, moduleFolder);
      const [seeded] = await context.database.connection.queryAsync(new SqlQuery(counts));
      Assert.isDefined(seeded);
      context.reclaimOwedSpace();
      await context.whenReclaimedAsync();
      const [reclaimed] = await context.database.connection.queryAsync(new SqlQuery(counts));
      Assert.isDefined(reclaimed);

      Assert.areEqual("compact", seeded.readString("owed"));
      Assert.areEqual(0, seeded.readInteger("contents"));
      Assert.isTrue(reclaimed.readInteger("contents") > 0);
      Assert.isTrue(reclaimed.readInteger("bytes") < seeded.readInteger("bytes") / 3, `${reclaimed.readInteger("bytes")} of ${seeded.readInteger("bytes")}`);
      Assert.isNull(reclaimed.readNullableString("owed"));
    }

    const after = (await SeededChat.readAsync(directory)).messages.map(t => JSON.stringify(t.toJson()));
    Assert.areEqual(before.length, after.length);
    Assert.isTrue(before.every((t, i) => t === after[i]));
    const kinds = ["\"tool\":\"Write\"", "\"source\":\"workingTree\"", "teamrun_send_message", "\"changesNote\":true"];
    Assert.isTrue(kinds.every(t => before.some(u => u.includes(t))));
  }

  @TestMethod
  public async refusesAFolderThatAlreadyHasATeamRunDatabase(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    const seeder = new LargeDatabaseSeeder(directory, new RecordingOutput(), [new LargeChatShape(1, 1, 1)]);
    await seeder.seedAsync(1);
    const before = (await SeededChat.readAsync(directory)).chats.length;

    const refusal = await Assert.throwsAsync(() => seeder.seedAsync(LargeDatabaseSeederTests.BYTES), RuntimePartException);

    Assert.areEqual(`${directory.locateModuleDatabase("teamrun")} already exists; name a data folder without a TeamRun database.`, refusal.message);
    Assert.areEqual(before, (await SeededChat.readAsync(directory)).chats.length);
  }

  @TestMethod
  public async refusesADiskWithoutRoomForTheChatsItWritesFirst(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    const seeder = new LargeDatabaseSeeder(directory, new RecordingOutput(), [new LargeChatShape(1, 10_000_000_000, 1)]);

    const refusal = await Assert.throwsAsync(() => seeder.seedAsync(1), RuntimePartException);

    Assert.isTrue(refusal.message.startsWith("The database needs 1650000.00 GB on the disk, and "), refusal.message);
    Assert.isFalse(existsSync(directory.locateModuleDatabase("teamrun")));
  }

  @TestMethod
  public async refusesAFolderTeamRunIsRunningOn(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    using lock = OwnershipLock.acquire(directory);

    const refusal = await Assert.throwsAsync(() => new LargeDatabaseSeeder(directory, new RecordingOutput()).seedAsync(1), RuntimePartException);

    Assert.areEqual(`TeamRun is running on ${folder.path}; quit it and run the command again.`, refusal.message);
    Assert.isTrue(lock.isHeld);
  }

  private static kindsOf(messages: readonly Message[]): ReadonlySet<DetailKind> {
    return new Set(messages.flatMap(t => t.details.map(u => u.kind)));
  }
}
