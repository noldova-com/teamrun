/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { DeleteFolderOutcome, FilesNotPutBack, FinishRestoreOutcome, FinishRestoreResult, FolderUsage } from "@noldova/checkpoints.protocol";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { FolderState, OwedRemovalKind, ProjectActivity, RealPlaces, RequestDispatcher, Resources, ScratchMeter, UnusedFilesService,
  WorkFolder } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ServiceException } from "@noldova/teamrun.services";
import { AttachmentInput, ChatCreateParams, ChatFolderAttachParams, ChatScratchCleanResult, DraftSaveParams, Message, MessageAuthor, MessageSendParams,
  MessageStatus, MethodName,
  OrganizationCreateParams, ProjectOpenParams, Request, RequestedSettings, UnusedCheckpoints, UnusedCheckpointsDeleteParams,
  UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishParams, UnusedCheckpointsOutcome,
  UnusedFiles, UnusedFilesCleanParams, UnusedFilesKind,
  UnusedFilesParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class UnusedFilesServiceTests {
  private static readonly GONE_ID: string = "0193f2c4-7a51-7d3e-9b10-5c2f8e6a4d01";
  private static readonly GONE_FOLDER_ID: string = `folder-${"0a1b2c3d".repeat(4)}`;
  private static readonly GIT_ID: string = `git-${"0a1b2c3d".repeat(4)}`;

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
    UnusedFilesServiceTests.write(join(root, UnusedFilesServiceTests.fileOf("f")), "left by a crash");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "c.txt"), "123");
    UnusedFilesServiceTests.write(join(root, "waiting-files", "gone", "w1", "d.txt"), "1234");
    UnusedFilesServiceTests.write(join(root, "waiting-files", chat.id, "w2", "e.txt"), "1");
    symlinkSync(join(root, "draft-files"), join(root, "link"), "junction");

    const read = UnusedFiles.fromJson(await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedFilesRead,
      new UnusedFilesParams(UnusedFilesKind.Attachments).toJson()));

    Assert.areEqual(1, draft.attachments.length);
    Assert.areEqual(join(host.context.dataDirectory, "attachments"), read.path);
    Assert.areEqual(`${UnusedFilesServiceTests.fileOf("f")}:File:15:1,draft-files/gone:Folder:3:1,waiting-files/gone:Folder:4:1`,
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
    UnusedFilesServiceTests.write(join(root, UnusedFilesServiceTests.fileOf("f")), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "c.txt"), "1");
    const before = await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments);
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE chatId = ?`, [chat.id]));

    const cleaned = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Attachments, [UnusedFilesServiceTests.fileOf("f")]));

    Assert.areEqual(`${UnusedFilesServiceTests.fileOf("f")},draft-files/gone`, before);
    Assert.areEqual("draft-files/gone", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
    Assert.areEqual(0, cleaned.moved.length + cleaned.refused.length + host.trash.asked.length);
  }

  @TestMethod
  public async leavesOutEverySentFileWhileNothingSaysWhatAMessageHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const root = dirname(await UnusedFilesServiceTests.sendAsync(host, chat.id, "a.txt"));
    UnusedFilesServiceTests.write(join(root, UnusedFilesServiceTests.fileOf("f")), "1");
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
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, null, 5));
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
    const a = UnusedFilesServiceTests.fileOf("a");
    const b = UnusedFilesServiceTests.fileOf("b");
    const c = UnusedFilesServiceTests.fileOf("c");
    const d = UnusedFilesServiceTests.fileOf("d");
    for (const name of [a, b, c, d])
      UnusedFilesServiceTests.write(join(root, name), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", "gone", "e.txt"), "1");
    UnusedFilesServiceTests.write(join(root, "draft-files", chat.id, "f.txt"), "1");
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "outside.txt"), "1");
    host.trash.refused.add(b);
    host.trash.onMove = (name: string): Promise<void> => name === c ? Promise.reject(new Error("The disk is gone.")) : Promise.resolve();

    const result = ChatScratchCleanResult.fromJson(await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedFilesClean,
      new UnusedFilesCleanParams(UnusedFilesKind.Attachments,
        [a, a, b, c, "draft-files/gone", `draft-files/${chat.id}`, "../outside.txt", UnusedFilesServiceTests.fileOf("e")]).toJson()));

    Assert.areEqual(`${a},draft-files/gone`, result.moved.join());
    Assert.areEqual(`${b},${c}`, result.refused.join());
    Assert.areEqual(`${a},${b},${c},gone`, host.trash.asked.join());
    Assert.isTrue(existsSync(join(root, d)));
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
    UnusedFilesServiceTests.write(join(root, UnusedFilesServiceTests.fileOf("a")), "1");
    UnusedFilesServiceTests.write(join(outside, "gone", "b.txt"), "1");
    symlinkSync(outside, join(root, "draft-files"), "junction");

    Assert.areEqual(UnusedFilesServiceTests.fileOf("a"), await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
  }

  @TestMethod
  public async leavesAFileThatGoesBeforeItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "attachments");
    const a = UnusedFilesServiceTests.fileOf("a");
    const b = UnusedFilesServiceTests.fileOf("b");
    UnusedFilesServiceTests.write(join(root, a), "1");
    UnusedFilesServiceTests.write(join(root, b), "1");
    host.trash.onMove = (): Promise<void> => {
      rmSync(join(root, b));
      return Promise.resolve();
    };

    const { moved, refused } = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.Attachments, [a, b]));

    Assert.areEqual(`${a}:0:${a}`, `${moved.join()}:${refused.length}:${host.trash.asked.join()}`);
  }

  @TestMethod
  public async listsTheCheckpointsOfNothingTeamRunKnows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const owed = "0193f2c4-7a51-7d3e-9b10-5c2f8e6a4d02";
    const folder = join(host.directory.path, "attached");
    mkdirSync(folder);
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, folder), () => Promise.resolve(FolderState.Present));
    await host.context.database.connection.runInTransactionAsync(t => host.context.owedRemovals.addAsync(OwedRemovalKind.ChatFolder, [owed], t));
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, "/work/shop", 300, true), new FolderUsage(project.id, project.rootPath, 200),
      new FolderUsage(chat.id, null, 100), new FolderUsage(WorkFolder.attached(folder).id, folder, 90), new FolderUsage(owed, null, 80),
      new FolderUsage(UnusedFilesServiceTests.GONE_FOLDER_ID, null, 70), new FolderUsage(UnusedFilesServiceTests.GIT_ID, project.rootPath, 60),
      new FolderUsage("other", null, 50));

    const listed = await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedCheckpointsList, null);

    Assert.areEqual(JSON.stringify([new UnusedCheckpoints(UnusedFilesServiceTests.GONE_ID, "/work/shop", 300, true).toJson(),
      new UnusedCheckpoints(UnusedFilesServiceTests.GONE_FOLDER_ID, null, 70).toJson()]),
      JSON.stringify(listed));
  }

  @TestMethod
  public async deletesTheCheckpointsOfNothingTeamRunKnowsAndTellsWhenARestoreHoldsThemUp(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const deleted = await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedCheckpointsDelete, new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_ID).toJson());
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.HeldUp;
    const heldUp = await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_FOLDER_ID));

    Assert.areEqual(JSON.stringify({ outcome: "Deleted", notPutBack: [], leftFolders: [] }), JSON.stringify(deleted));
    Assert.areEqual(UnusedCheckpointsOutcome.HeldUp, heldUp.outcome);
    Assert.areEqual([UnusedFilesServiceTests.GONE_ID, UnusedFilesServiceTests.GONE_FOLDER_ID].join(), host.checkpoints.storageDeletes.map(t => t.identity).join());
  }

  @TestMethod
  public async finishesAStoppedRestoreAndTellsHowItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.directory.path, "trail-site");
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, folder, 300, true));
    host.checkpoints.finished = new FinishRestoreResult(FinishRestoreOutcome.Restored, [], [new FilesNotPutBack("Files not put back", ["menu.html"])]);

    const answer = await UnusedFilesServiceTests.answerAsync(host, MethodName.UnusedCheckpointsFinish,
      new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_ID).toJson());
    const outcomes: string[] = [];
    for (const outcome of [FinishRestoreOutcome.RolledBack, FinishRestoreOutcome.NoRestore, FinishRestoreOutcome.HeldUp, FinishRestoreOutcome.CleanupHeldUp,
      FinishRestoreOutcome.FolderMissing, FinishRestoreOutcome.OtherFolder, FinishRestoreOutcome.RecordUnreadable]) {
      host.checkpoints.finished = new FinishRestoreResult(outcome, ["a.txt"], []);
      const finished = await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_ID));
      outcomes.push(`${finished.outcome}:${finished.paths.join()}`);
    }

    Assert.areEqual(JSON.stringify({ outcome: "Finished", paths: [], notPutBack: [{ folder: "Files not put back", paths: ["menu.html"] }] }),
      JSON.stringify(answer));
    Assert.areEqual("Undone:a.txt,NotStopped:a.txt,Blocked:a.txt,OwnFolderLeft:a.txt,FolderMissing:a.txt,OtherFolder:a.txt,Unreadable:a.txt", outcomes.join());
    Assert.areEqual(JSON.stringify({ folder: { identity: UnusedFilesServiceTests.GONE_ID, path: folder } }),
      JSON.stringify(host.checkpoints.finishes[0]?.toJson()));
  }

  @TestMethod
  public async failsForAnEndOfAStoppedRestoreItDoesNotKnow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, join(host.directory.path, "trail-site"), 300, true));
    const later: FinishRestoreOutcome = Object.create(FinishRestoreOutcome.prototype, { value: { value: "Later" } });
    host.checkpoints.finished = new FinishRestoreResult(later, [], []);

    const error = await Assert.throwsAsync(() => host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_ID)),
      ServiceException);

    Assert.areEqual("Checkpoints ended the stopped restore in a way TeamRun doesn't know: Later.", error.message);
  }

  @TestMethod
  public async finishesNoRestoreOfAFolderInUseOrWithoutAKnownPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    host.checkpoints.stored.push(new FolderUsage(project.id, project.rootPath, 300, true), new FolderUsage(UnusedFilesServiceTests.GONE_ID, null, 200, true));

    const used = await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(project.id));
    const unknown = await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_ID));
    const deleted = await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_FOLDER_ID));

    Assert.areEqual(UnusedCheckpointsFinishOutcome.Kept, used.outcome);
    Assert.areEqual(UnusedCheckpointsFinishOutcome.Unreadable, unknown.outcome);
    Assert.areEqual(UnusedCheckpointsFinishOutcome.NotStopped, deleted.outcome);
    Assert.areEqual(0, host.checkpoints.finishes.length);
  }

  @TestMethod
  public async keepsRepliesOutOfTheFolderWhileItFinishesARestoreAndWaitsForNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const folder = join(host.directory.path, "trail-site");
    mkdirSync(folder);
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, folder, 300, true));
    const finishing = new UnusedCheckpointsFinishParams(UnusedFilesServiceTests.GONE_ID);
    const givingUp = new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_ID, true);
    const during: (string | null)[] = [];
    host.checkpoints.onFinish = (): Promise<void> => {
      during.push(activity.tryEnterTurn(folder));
      return Promise.reject(new Error("The disk is gone."));
    };

    const turn = activity.enterTurn(folder);
    const busy = await Assert.throwsAsync(() => host.unusedFiles.finishCheckpointsAsync(finishing), ServiceException);
    const busyDelete = await Assert.throwsAsync(() => host.unusedFiles.deleteCheckpointsAsync(givingUp), ServiceException);
    activity.leave(turn);
    await Assert.throwsAsync(() => host.unusedFiles.finishCheckpointsAsync(finishing), Error);
    const after = activity.tryEnterTurn(folder);

    Assert.areEqual(Resources.formatProjectBusy(ProjectActivity.rootOf(folder)), busy.message);
    Assert.areEqual(busy.message, busyDelete.message);
    Assert.areEqual(JSON.stringify([null]), JSON.stringify(during));
    Assert.isNotNull(after);
    Assert.areEqual(0, host.checkpoints.deletes.length);
  }

  @TestMethod
  public async givesAStoppedRestoreUpOnlyWhenToldTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.directory.path, "trail-site");
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, folder, 300, true),
      new FolderUsage(UnusedFilesServiceTests.GONE_FOLDER_ID, null, 200, true));
    host.checkpoints.notPutBack = [new FilesNotPutBack("Files not put back", ["menu.html"])];
    host.checkpoints.leftFolders = [".~0123456789abcdef"];

    await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_ID));
    const givenUp = await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_ID, true));
    const unknown = await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_FOLDER_ID, true));

    Assert.areEqual(1, host.checkpoints.storageDeletes.length);
    Assert.areEqual(
      JSON.stringify({ outcome: "Deleted", notPutBack: [{ folder: "Files not put back", paths: ["menu.html"] }], leftFolders: [".~0123456789abcdef"] }),
      JSON.stringify(givenUp.toJson()));
    Assert.areEqual(UnusedCheckpointsOutcome.Deleted, unknown.outcome);
    Assert.areEqual([folder, host.context.dataDirectory].join(), host.checkpoints.deletes.map(t => t.folder.path).join());
    Assert.isTrue(host.checkpoints.deletes.every(t => t.givesUpRestore));
  }

  @TestMethod
  public async keepsTheCheckpointsOfAFolderThatIsInUseAgainAndAllWhileAChatCantBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = join(host.directory.path, "attached");
    mkdirSync(folder);
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, folder), () => Promise.resolve(FolderState.Present));

    const outcomes: UnusedCheckpointsOutcome[] = [];
    for (const id of [project.id, chat.id, WorkFolder.attached(folder).id])
      outcomes.push((await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(id))).outcome);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = 'not json' WHERE id = ?", [chat.id]));
    outcomes.push((await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GONE_ID))).outcome);

    Assert.areEqual("Kept,Kept,Kept,Kept", outcomes.join());
    Assert.areEqual(0, host.checkpoints.storageDeletes.length);
  }

  @TestMethod
  public async keepsTheCheckpointsOfAnotherModuleWhoseFolderAProjectHas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GIT_ID, project.rootPath, 60));

    const listed = await host.unusedFiles.listCheckpointsAsync();
    const { outcome } = await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(UnusedFilesServiceTests.GIT_ID));

    Assert.areEqual(0, listed.length);
    Assert.areEqual(UnusedCheckpointsOutcome.Kept, outcome);
    Assert.areEqual(0, host.checkpoints.storageDeletes.length);
  }

  @TestMethod
  public async keepsTheCheckpointsOfADetachedFolderWhileAReplyCanGoBackToThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(new Message("m1", chat.id, 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    const folder = WorkFolder.attached(join(host.directory.path, "detached")).id;
    host.checkpoints.stored.push(new FolderUsage(folder, null, 60), new FolderUsage(UnusedFilesServiceTests.GONE_FOLDER_ID, null, 70));
    const listAsync = async (): Promise<string> => (await host.unusedFiles.listCheckpointsAsync()).map(t => t.id).join();
    await host.messages.setCheckpointFolderAsync("m1", folder);

    const withoutOne = await listAsync();
    await host.messages.setCheckpointAsync("m1", "checkpoint-1");
    const listed = await listAsync();
    const { outcome } = await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(folder));

    Assert.areEqual([folder, UnusedFilesServiceTests.GONE_FOLDER_ID].join(), withoutOne);
    Assert.areEqual(UnusedFilesServiceTests.GONE_FOLDER_ID, listed);
    Assert.areEqual(UnusedCheckpointsOutcome.Kept, outcome);
    Assert.areEqual(0, host.checkpoints.storageDeletes.length);
  }

  @TestMethod
  public async leavesAFolderAProjectOpensInWhileItsFilesAreCounted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.context.dataDirectory, "chats", "gone");
    UnusedFilesServiceTests.write(join(folder, "a.txt"), "1");
    const statAsync = ScratchMeter.statAsync.bind(ScratchMeter);
    const stats = mock.method(ScratchMeter, "statAsync", async (path: string) => {
      if (path === folder)
        await host.projects.openAsync(new ProjectOpenParams(folder));
      return await statAsync(path);
    });

    try {
      const { moved, refused } = await host.unusedFiles.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["gone"]));

      Assert.areEqual(1, (await host.projects.listProjectsAsync()).length);
      Assert.areEqual(0, moved.length + refused.length + host.trash.asked.length);
    }
    finally {
      stats.mock.restore();
    }
  }

  @TestMethod
  public async leavesOutTheCheckpointsOfAFolderAttachedWhileTheirStorageIsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = join(host.directory.path, "attached");
    mkdirSync(folder);
    host.checkpoints.stored.push(new FolderUsage(UnusedFilesServiceTests.GONE_ID, null, 2), new FolderUsage(WorkFolder.attached(folder).id, folder, 1));
    host.checkpoints.onStorage = async (): Promise<void> => {
      await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, folder), () => Promise.resolve(FolderState.Present));
    };

    Assert.areEqual(UnusedFilesServiceTests.GONE_ID, (await host.unusedFiles.listCheckpointsAsync()).map(t => t.id).join());
  }

  @TestMethod
  public async stopsWhenAskedAndRefusesACleaningWithoutATrash(): Promise<void> {
    await using host = await CoreHost.createAsync();
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "pages", "gone", "a.html"), "1");
    const without = new UnusedFilesService(host.context, null, null, Number.POSITIVE_INFINITY);

    await Assert.throwsAsync(() => without.readAsync(new UnusedFilesParams(UnusedFilesKind.Pages), AbortSignal.abort()), Error);
    Assert.areEqual(0, (await without.listCheckpointsAsync()).length);
    Assert.areEqual(UnusedCheckpointsOutcome.Kept, (await without.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams("gone"))).outcome);
    Assert.areEqual(UnusedCheckpointsFinishOutcome.Kept, (await without.finishCheckpointsAsync(new UnusedCheckpointsFinishParams("gone"))).outcome);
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

    for (const method of [MethodName.UnusedFilesRead, MethodName.UnusedFilesClean, MethodName.UnusedCheckpointsList, MethodName.UnusedCheckpointsDelete,
      MethodName.UnusedCheckpointsFinish])
      Assert.areEqual("UnknownMethod", (await without.dispatch(new Request("r", method, null))).info?.name);
  }

  @TestMethod
  public async listsOnlyMessageFilesUnderANameTeamRunGave(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "attachments");
    const id = UnusedFilesServiceTests.fileOf("a").slice(0, -4);
    for (const name of [".DS_Store", "Thumbs.db", "desktop.ini", "notes.txt", `${id}.a-b`, `${id}.txt`, id])
      UnusedFilesServiceTests.write(join(root, name), "1");

    Assert.areEqual(`${id},${id}.txt`, await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Attachments));
  }

  @TestMethod
  public async listsNoFolderWhileAChatWorksInTheFolderThatHoldsThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const root = join(host.context.dataDirectory, "chats");
    UnusedFilesServiceTests.write(join(root, "gone", "a.txt"), "1");

    await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, root), () => Promise.resolve(FolderState.Present));

    Assert.areEqual("", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.ChatFolders));
  }

  @TestMethod
  public async leavesOutAFolderWithSomethingInItThatCannotBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = join(host.context.dataDirectory, "pages");
    UnusedFilesServiceTests.write(join(root, "gone", "a.html"), "1");
    UnusedFilesServiceTests.write(join(root, "closed", "a.html"), "1");
    UnusedFilesServiceTests.write(join(root, "closed", "b.html"), "1");
    const statAsync = ScratchMeter.statAsync.bind(ScratchMeter);
    const stats = mock.method(ScratchMeter, "statAsync", (path: string) => path === join(root, "closed", "b.html") ? Promise.resolve(null) : statAsync(path));

    try {
      Assert.areEqual("gone", await UnusedFilesServiceTests.namesAsync(host, UnusedFilesKind.Pages));
    }
    finally {
      stats.mock.restore();
    }
  }

  @TestMethod
  public async asksAFolderThatNeverAnswersOnlyOnceForAWholeMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const root = join(host.context.dataDirectory, "chats");
    for (const name of ["one", "two"])
      UnusedFilesServiceTests.write(join(root, name, "a.txt"), "1");
    const timer = new ManualTimer();
    const held = Promise.withResolvers<string>();
    const asked: string[] = [];
    const followAsync = (path: string): Promise<string> => {
      asked.push(path);
      return path === project.rootPath ? held.promise : Promise.resolve(path);
    };
    const files = new UnusedFilesService(host.context, host.trash, null, Number.POSITIVE_INFINITY, null, new RealPlaces(followAsync, timer));

    const cleaning = files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["one", "two"]));
    while (!asked.includes(project.rootPath))
      await new Promise<void>(resolve => setImmediate(resolve));
    timer.advance(Resources.folderCheckDeadline);
    const { moved } = await cleaning;

    Assert.areEqual("one,two", moved.join());
    Assert.areEqual(1, asked.filter(t => t === project.rootPath).length);
  }

  @TestMethod
  public async leavesAFolderAProjectOpensThroughALinkWhileAnotherProjectDoesNotAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const away = await host.openProjectAsync();
    const root = join(host.context.dataDirectory, "chats");
    for (const name of ["gone", "left"])
      UnusedFilesServiceTests.write(join(root, name, "a.txt"), "1");
    const link = join(host.directory.path, "link");
    symlinkSync(join(root, "gone"), link, "junction");
    await host.projects.openAsync(new ProjectOpenParams(link));
    const timer = new ManualTimer();
    const asked: string[] = [];
    const followAsync = (path: string): Promise<string> => {
      asked.push(path);
      return path === away.rootPath ? new Promise<string>(() => undefined) : realpath(path);
    };
    const files = new UnusedFilesService(host.context, host.trash, null, Number.POSITIVE_INFINITY, null, new RealPlaces(followAsync, timer));

    const listing = files.readAsync(new UnusedFilesParams(UnusedFilesKind.ChatFolders));
    while (!asked.includes(away.rootPath))
      await new Promise<void>(resolve => setImmediate(resolve));
    timer.advance(Resources.folderCheckDeadline);

    Assert.areEqual("left", (await listing).items.map(t => t.name).join());
    const { moved, refused } = await files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["gone", "left"]));
    Assert.areEqual("left", moved.join());
    Assert.areEqual(0, refused.length);
  }

  @TestMethod
  public async listsAndMovesNoFolderWhileAUsedFolderIsLeftUnread(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.openProjectAsync();
    UnusedFilesServiceTests.write(join(host.context.dataDirectory, "chats", "left", "a.txt"), "1");
    const timer = new ManualTimer();
    const places = new RealPlaces(() => new Promise<string>(() => undefined), timer);
    for (let i = 0; i < Resources.maximumUnansweredPlaces; i++) {
      const begun = timer.delayed;
      const reading = places.readAsync(`/away${i}`);
      await begun;
      timer.advance(Resources.folderCheckDeadline);
      await reading;
    }
    const files = new UnusedFilesService(host.context, host.trash, null, Number.POSITIVE_INFINITY, null, places);

    Assert.areEqual(0, (await files.readAsync(new UnusedFilesParams(UnusedFilesKind.ChatFolders))).items.length);
    const { moved, refused } = await files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["left"]));
    Assert.areEqual(0, moved.length + refused.length + host.trash.asked.length);
  }

  @TestMethod
  public async leavesAFolderAProjectOpensInWhileAMoveWaitsForAnotherFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const away = await host.openProjectAsync();
    const folder = join(host.context.dataDirectory, "chats", "gone");
    UnusedFilesServiceTests.write(join(folder, "a.txt"), "1");
    const timer = new ManualTimer();
    const asked: string[] = [];
    const followAsync = (path: string): Promise<string> => {
      asked.push(path);
      return path === away.rootPath ? new Promise<string>(() => undefined) : Promise.resolve(path);
    };
    const files = new UnusedFilesService(host.context, host.trash, null, Number.POSITIVE_INFINITY, null, new RealPlaces(followAsync, timer));

    const cleaning = files.cleanAsync(new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["gone"]));
    while (!asked.includes(away.rootPath))
      await new Promise<void>(resolve => setImmediate(resolve));
    await host.projects.openAsync(new ProjectOpenParams(folder));
    timer.advance(Resources.folderCheckDeadline);

    const { moved, refused } = await cleaning;
    Assert.areEqual(0, moved.length + refused.length + host.trash.asked.length);
  }

  private static fileOf(digit: string): string {
    return `0192f5c0-0000-7000-8000-00000000000${digit}.txt`;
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
