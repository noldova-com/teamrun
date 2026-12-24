/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { FolderUsage } from "@noldova/checkpoints.protocol";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { FolderState, OwedRemovalKind, RequestDispatcher, Resources, UnusedFilesService, WorkFolder } from "@noldova/teamrun.core";
import { AttachmentInput, ChatCreateParams, ChatFolderAttachParams, ChatScratchCleanResult, DraftSaveParams, MessageSendParams, MethodName,
  OrganizationCreateParams, ProjectOpenParams, Request, RequestedSettings, UnusedCheckpoints, UnusedFiles, UnusedFilesCleanParams, UnusedFilesKind,
  UnusedFilesParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class UnusedFilesServiceTests {
  @TestMethod
  public async listsNothingWhereNothingWasEverKept(): Promise<void> {
    await using host = await CoreHost.createAsync();

    for (const kind of Object.values(UnusedFilesKind))
      Assert.areEqual("", await UnusedFilesServiceTests.namesAsync(host, kind));
    Assert.areEqual(0, (await host.unusedFiles.listCheckpointsAsync()).length);
  }

  @TestMethod
  public async listsTheFilesOfNoMessageAndTheDraftsAndWaitingFilesOfNoChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await UnusedFilesServiceTests.sendAsync(host, chat.id, "a.txt");
    const draft = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Later", [UnusedFilesServiceTests.upload("b.txt")]));
    const root = dirname(sent);
    UnusedFilesServiceTests.write(join(root, "stray.txt"), "left by a crash");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "c.txt"), "123");
    UnusedFilesServiceTests.write(join(root, "waiting-files", "gone", "w1", "d.txt"), "1234");
    UnusedFilesServiceTests.write(join(root, "waiting-files", chat.id, "w2", "e.txt"), "1");
    symlinkSync(join(root, "draft-files"), join(root, "link"), "junction");

    const read = UnusedFiles.fromJson(await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedFilesRead,
      new UnusedFilesParams(UnusedFilesKind.Attachments).toJson()));

    Assert.areEqual(1, draft.attachments.length);
    Assert.areEqual(join(host.context.dataDirectory, "attachments"), read.path);
    Assert.areEqual("draft-files/gone:Folder:3:1,stray.txt:File:15:1,waiting-files/gone:Folder:4:1",
      read.items.map(t => `${t.name}:${t.kind}:${t.size}:${t.files}`).sort().join());
    Assert.isTrue(read.items.every(t => !Number.isNaN(Date.parse(t.changedAt))));
  }

  @TestMethod
  @TestData("'not json'")
  @TestData("json_remove(json, '$.attachments[0].path')")
  @TestData("json_set(json, '$.attachments[0].path', '')")
  @TestData("json_set(json, '$.attachments[0].path', ' ' || char(9))")
  @TestData("json_set(json, '$.attachments[0].path', '/work/')")
  public async leavesOutEverySentFileWhileAMessageNoLongerNamesItsOwn(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const root = dirname(await UnusedFilesServiceTests.sendAsync(host, chat.id, "a.txt"));
    UnusedFilesServiceTests.write(join(root, "stray.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "c.txt"), "1");
    const before = await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments);
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE chatId = ?`, [chat.id]));

    const cleaned = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Attachments, ["stray.txt"]));

    Assert.areEqual("draft-files/gone,stray.txt", before);
    Assert.areEqual("draft-files/gone", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
    Assert.areEqual(0, cleaned.moved.length + cleaned.refused.length + host.trash.asked.length);
  }

  @TestMethod
  public async leavesOutEverySentFileWhileNothingSaysWhatAMessageHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const root = dirname(await UnusedFilesServiceTests.sendAsync(host, chat.id, "a.txt"));
    UnusedFilesServiceTests.write(join(root, "stray.txt"), "1");
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageFacts WHERE chatId = ?", [chat.id]));

    Assert.areEqual("", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
  }

  @TestMethod
  @TestData(UnusedFilesKind.ChatFolders, "chats", OwedRemovalKind.ChatFolder)
  @TestData(UnusedFilesKind.Scratch, "scratch", OwedRemovalKind.Scratch)
  @TestData(UnusedFilesKind.Pages, "pages", OwedRemovalKind.Pages)
  public async listsTheFoldersOfNoChatThatHoldFilesAndNoneTeamRunRemovesItself(kind: UnusedFilesKind, name: string, owed: OwedRemovalKind): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const root = join(host.context.dataDirectory, name);
    UnusedFilesServiceTests.write(join(root, chat.id, "a.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "gone", "deep", "b.txt"), "12345");
    UnusedFilesServiceTests.write(join(root, "gone", "c.txt"), "12");
    UnusedFilesServiceTests.write(join(root, "owed", "d.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "loose.txt"), "1");
    mkdirSync(join(root, "empty"));
    symlinkSync(join(root, "gone"), join(root, "link"), "junction");
    await host.context.database.connection.runInTransactionAsync(t => host.context.owedRemovals.addAsync(owed, ["owed"], t));

    const { path, items } = await host.unusedFiles.readAsync(new UnusedFilesParams(kind));

    Assert.areEqual(root, path);
    Assert.areEqual("gone:Folder:7:2", items.map(t => `${t.name}:${t.kind}:${t.size}:${t.files}`).join());
  }

  @TestMethod
  public async leavesOutAFolderAProjectAChatOrAnOrganizationWorksIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const root = join(host.context.dataDirectory, "chats");
    for (const name of ["project", "extra", "organization", "free"])
      UnusedFilesServiceTests.write(join(root, name, "sub", "a.txt"), "1");
    const before = await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.ChatFolders);

    await host.projects.openAsync(new ProjectOpenParams(join(root, "project", "sub")));
    await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, join(root, "extra")), () => Promise.resolve(FolderState.Present));
    await host.organization.createOrganizationAsync(new OrganizationCreateParams("Shop", join(root, "organization")));

    Assert.areEqual("extra,free,organization,project", before);
    Assert.areEqual("free", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.ChatFolders));
    const cleaned = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["project", "extra", "free"]));
    Assert.areEqual("free", cleaned.moved.join());
    Assert.isTrue(existsSync(join(root, "project", "sub", "a.txt")));
  }

  @TestMethod
  public async listsNoFolderAndNoCheckpointsWhileAChatCantBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "chats", "gone", "a.txt"), "1");
    host.checkpoints.stored.push(new FolderUsage("gone", null, 5));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = 'not json' WHERE id = ?", [chat.id]));

    Assert.areEqual("", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.ChatFolders));
    Assert.areEqual(0, (await host.unusedFiles.listCheckpointsAsync()).length);
  }

  @TestMethod
  public async leavesOutWhatWasWrittenSinceTeamRunStarted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "scratch");
    const later = new Date("2100-01-01T00:00:00.000Z");
    UnusedFilesServiceTests.write(join(root, "before", "a.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "since", "deep", "b.txt"), "1");
    utimesSync(join(root, "since", "deep", "b.txt"), later, later);
    const files = new UnusedFilesService(host.context, host.trash, null, Date.parse("2090-01-01T00:00:00.000Z"));

    const { items } = await files.readAsync(new UnusedFilesParams(UnusedFilesKind.Scratch));
    const cleaned = await files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Scratch, ["since", "before"]));

    Assert.areEqual("before", items.map(t => t.name).join());
    Assert.areEqual("before", cleaned.moved.join());
    Assert.isTrue(existsSync(join(root, "since", "deep", "b.txt")));
  }

  @TestMethod
  public async movesOnlyWhatStillBelongsToNoChatAndTellsWhatTheTrashRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const root = join(host.context.dataDirectory, "attachments");
    for (const name of ["a.txt", "b.txt", "c.txt", "d.txt"])
      UnusedFilesServiceTests.write(join(root, name), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "e.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", chat.id, "f.txt"), "1");
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "outside.txt"), "1");
    host.trash.refused.add("b.txt");
    host.trash.onMove = (name: string): Promise<void> => name === "c.txt" ? Promise.reject(new Error("The disk is gone.")) : Promise.resolve();

    const result = ChatScratchCleanResult.fromJson(await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedFilesClean,
      new UnusedFilesCleanParams(UnusedFilesKind.Attachments,
        ["a.txt", "a.txt", "b.txt", "c.txt", "draft-files/gone", `draft-files/${chat.id}`, "../outside.txt", "never.txt"]).toJson()));

    Assert.areEqual("a.txt,draft-files/gone", result.moved.join());
    Assert.areEqual("b.txt,c.txt", result.refused.join());
    Assert.areEqual("a.txt,b.txt,c.txt,gone", host.trash.asked.join());
    Assert.isTrue(existsSync(join(root, "d.txt")));
    Assert.areEqual(Resources.formatUnusedItemNotMoved("attachments", "Error"), host.log.lines.join());
  }

  @TestMethod
  public async tellsNothingOfAnItemThatGoesAsItMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "pages");
    UnusedFilesServiceTests.write(join(root, "gone", "a.html"), "1");
    host.trash.onMove = async (): Promise<void> => {
      host.trash.onMove = null;
      await host.trash.moveAsync(root, "gone");
    };

    const { moved, refused } = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Pages, ["gone"]));

    Assert.areEqual(0, moved.length + refused.length);
  }

  @TestMethod
  public async looksIntoNoFolderThatALinkReplaced(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "attachments");
    const outside = join(host.directory.path, "outside");
    UnusedFilesServiceTests.write(join(root, "a.txt"), "1");
    UnusedFilesServiceTests.write(join(outside, "gone", "b.txt"), "1");
    symlinkSync(outside, join(root, "draft-files"), "junction");

    Assert.areEqual("a.txt", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
  }

  @TestMethod
  public async leavesAFileThatGoesBeforeItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "attachments");
    UnusedFilesServiceTests.write(join(root, "a.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "b.txt"), "1");
    host.trash.onMove = (): Promise<void> => {
      rmSync(join(root, "b.txt"));
      return Promise.resolve();
    };

    const { moved, refused } = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Attachments, ["a.txt", "b.txt"]));

    Assert.areEqual("a.txt:0:a.txt", `${moved.join()}:${refused.length}:${host.trash.asked.join()}`);
  }

  @TestMethod
  public async listsTheCheckpointsOfNothingTeamRunKnows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = join(host.directory.path, "attached");
    mkdirSync(folder);
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, folder), () => Promise.resolve(FolderState.Present));
    await host.context.database.connection.runInTransactionAsync(t => host.context.owedRemovals.addAsync(OwedRemovalKind.ChatFolder, ["owed"], t));
    host.checkpoints.stored.push(new FolderUsage("p-gone", "/work/shop", 300), new FolderUsage(project.id, project.rootPath, 200),
      new FolderUsage(chat.id, null, 100), new FolderUsage(WorkFolder.attached(folder).id, folder, 90), new FolderUsage("owed", null, 80),
      new FolderUsage("old", null, 70));

    const listed = await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedCheckpointsList, null);

    Assert.areEqual(JSON.stringify([new UnusedCheckpoints("p-gone", "/work/shop", 300).toJson(), new UnusedCheckpoints("old", null, 70).toJson()]),
      JSON.stringify(listed));
  }

  @TestMethod
  public async stopsWhenAskedAndRefusesACleaningWithoutATrash(): Promise<void> {
    await using host = await CoreHost.createAsync();
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "pages", "gone", "a.html"), "1");
    const without = new UnusedFilesService(host.context, null, null, Number.POSITIVE_INFINITY);

    await Assert.throwsAsync(() => without.readAsync(new UnusedFilesParams(UnusedFilesKind.Pages), AbortSignal.abort()), Error);
    Assert.areEqual(0, (await without.listCheckpointsAsync()).length);
    Assert.areEqual(Resources.scratchTrashUnavailable,
      (await Assert.throwsAsync(() => without.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Pages, ["gone"])), Error)).message);
  }

  @TestMethod
  public async countsAnItemTheTrashFailsOnAsRefusedWithoutALog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "pages", "gone", "a.html"), "1");
    host.trash.onMove = (): Promise<void> => Promise.reject(new Error("The disk is gone."));
    const files = new UnusedFilesService(host.context, host.trash, null, Number.POSITIVE_INFINITY);

    Assert.areEqual("gone", (await files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Pages, ["gone"]))).refused.join());
  }

  @TestMethod
  public async knowsNoneOfItsMethodsWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine, host.teammates);

    for (const method of [MethodName.UnusedFilesRead, MethodName.UnusedFilesClean, MethodName.UnusedCheckpointsList])
      Assert.areEqual("UnknownMethod", (await without.dispatch(new Request("r", method, null))).info?.name);
  }

  private static write(path: string, text: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }

  private static async namesAsync(host: CoreHost, kind: UnusedFilesKind): Promise<string> {
    return (await host.unusedFiles.readAsync(new UnusedFilesParams(kind))).items.map(t => t.name).sort().join();
  }

  private static async sendAsync(host: CoreHost, chatId: string, name: string): Promise<string> {
    const { sent } = await host.engine.sendAsync(new MessageSendParams(chatId, "Look", new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id, [UnusedFilesServiceTests.upload(name)]));
    await host.engine.waitForIdle();
    const [attachment] = sent.attachments;
    Assert.isDefined(attachment);
    return attachment.path;
  }

  private static upload(name: string): AttachmentInput {
    return new AttachmentInput(name, "text/plain", Buffer.from(name).toString("base64"), null);
  }

  private static async answerAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
