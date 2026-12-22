/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { DeleteFolderOutcome, DeleteFolderResult } from "@noldova/checkpoints.protocol";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AttachmentNames, AttachmentRemovals, OwedRemovalKind, Resources } from "@noldova/teamrun.core";
import {
  AttachmentInput, ChatCreateParams, ChatIdParams, ChatMoveParams, DraftSaveParams, MessageSendParams, ProjectIdParams, RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class OwedRemovalsTests {
  @TestMethod
  @TestData(false)
  @TestData(true)
  public async finishesAtTheNextStartADeleteOrAForgetCutShortRightAfterItsTransaction(forgets: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = forgets ? await host.createChatAsync(project) : await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const files = await OwedRemovalsTests.filesAsync(host, chat.id);
    const kept = await OwedRemovalsTests.filesAsync(host, other.id);

    await host.context.database.connection.runInTransactionAsync(async t => {
      if (forgets)
        await host.projects.forgetAsync(new ProjectIdParams(project.id), t);
      else
        await host.chats.deleteAsync(new ChatIdParams(chat.id), t);
    });
    const cutShort = files.every(t => existsSync(t));
    await OwedRemovalsTests.startAsync(host);

    Assert.isTrue(cutShort);
    Assert.areEqual("", files.filter(t => existsSync(t)).join());
    Assert.areEqual("", kept.filter(t => !existsSync(t)).join());
    Assert.areEqual(OwedRemovalKind.Pages, await OwedRemovalsTests.owedAsync(host));
    Assert.areEqual(forgets ? [chat.id, project.id].join() : chat.id, host.checkpoints.deletes.map(t => t.folder.identity).join());
    Assert.areEqual(0, host.log.lines.length);
  }

  @TestMethod
  public async finishesAtTheNextStartTheFolderOfAMoveCutShortAndKeepsOneTheChatStillUses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const moved = await host.chats.createAsync(new ChatCreateParams(null, null));
    const used = await host.chats.createAsync(new ChatCreateParams(null, null));
    for (const chat of [moved, used])
      host.context.chatFolders.prepare(chat.id);
    await host.chats.moveAsync(new ChatMoveParams(moved.id, project.id));
    await host.context.database.connection.runInTransactionAsync(t => host.context.owedRemovals.addAsync(OwedRemovalKind.ChatFolder, [used.id], t));

    await OwedRemovalsTests.startAsync(host);

    Assert.areEqual(used.id, readdirSync(join(host.directory.path, "chats")).join());
    Assert.areEqual("", await OwedRemovalsTests.owedAsync(host));
  }

  @TestMethod
  public async removesNothingAtAStartWhoseDatabaseDoesNotKnowTheChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const files = await OwedRemovalsTests.filesAsync(host, chat.id);
    for (const table of ["messages", "drafts", "chats"])
      await host.context.database.connection.executeAsync(new SqlQuery(`DELETE FROM ${table}`));

    await OwedRemovalsTests.startAsync(host);

    Assert.areEqual("", files.filter(t => !existsSync(t)).join());
    Assert.areEqual(0, host.checkpoints.deletes.length + host.log.lines.length);
  }

  @TestMethod
  public async keepsAFileOwedWhenItCannotForgetItAndLogsWhy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.context.owedRemovals.settleAsync = () => Promise.reject(new TypeError("closed"));

    await new AttachmentRemovals(host.context, host.attachments, host.log).finishAsync(["gone.txt"], t => t instanceof Error ? t.message : String.empty);
    await new AttachmentRemovals(host.context, host.attachments, null).finishAsync(["gone.txt"], () => "unread");
    await new AttachmentRemovals(host.context, host.attachments, null).finishOwedAsync();

    Assert.areEqual("closed", host.log.lines.join());
  }

  @TestMethod
  public async keepsAndForgetsAtAStartWhatIsInUseAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const files = await OwedRemovalsTests.filesAsync(host, chat.id);
    const waiting = JSON.stringify({ message: { attachments: [{ path: files.at(-1) }] } });
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES ('w1', ?, ?, 't')",
      [chat.id, waiting]));
    const names = [...AttachmentNames.ofChat(chat.id, files.slice(0, 1)), ...AttachmentNames.draft(chat.id, files.slice(1, 2)),
      AttachmentNames.waitingFolder(chat.id, "w1"), ...AttachmentNames.waiting(chat.id, "w1", files.slice(-1))];
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Attachment, names);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.ChatFolder, [chat.id]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Scratch, [chat.id]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Project, [project.id], project.rootPath);

    await OwedRemovalsTests.sweepAsync(host);

    Assert.areEqual(6, names.length);
    Assert.areEqual("", files.filter(t => !existsSync(t)).join());
    Assert.areEqual("", await OwedRemovalsTests.owedAsync(host));
    Assert.areEqual(0, host.checkpoints.deletes.length + host.log.lines.length);
  }

  @TestMethod
  public async keepsAChatsFolderThatIsInUseAgainOnceItsCheckpointsAreDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = host.context.chatFolders.prepare(chat.id);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    const findAsync = host.chats.findAsync;
    host.checkpoints.deleteFolderAsync = async () => {
      host.chats.findAsync = () => Promise.resolve(chat);
      return new DeleteFolderResult(DeleteFolderOutcome.Deleted);
    };

    await host.engine.releaseFolderAsync(chat.id);
    host.chats.findAsync = findAsync;

    Assert.isTrue(existsSync(folder));
    Assert.areEqual(0, (await host.context.owedRemovals.listAsync(OwedRemovalKind.ChatFolder)).length);
  }

  @TestMethod
  public async leavesAloneAndLogsARowThatNamesAPlaceOutsideTheDataFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    writeFileSync(join(host.directory.path, "loose.txt"), "a");
    for (const folder of ["chats", "scratch", "attachments"])
      mkdirSync(join(host.directory.path, folder), { recursive: true });
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Attachment, ["../loose.txt", "draft-files/../../chats"]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.ChatFolder, [".."]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Scratch, ["../chats"]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Project, [".."], host.directory.path);

    await OwedRemovalsTests.sweepAsync(host);

    const reason = "OutsideDataFolderException";
    Assert.areEqual([Resources.formatOwedFilesNotRemoved(reason), Resources.formatChatFolderKept("..", reason),
      Resources.formatProjectCheckpointsKept("..", reason), Resources.formatScratchFolderKept("../chats", reason)].join("\n"), host.log.lines.join("\n"));
    Assert.areEqual("true,true,true", ["loose.txt", "chats", "scratch"].map(t => existsSync(join(host.directory.path, t))).join());
    Assert.areEqual(0, host.checkpoints.deletes.length);
    Assert.areEqual("ChatFolder,Scratch,Project,Attachment", await OwedRemovalsTests.owedAsync(host));
  }

  @TestMethod
  public async removesADeletedChatsFilesFromTopFoldersThePersonLinkedElsewhere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    using outside = new TemporaryDataDirectory();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const files = await OwedRemovalsTests.filesAsync(host, chat.id);
    const kept = await OwedRemovalsTests.filesAsync(host, other.id);
    for (const folder of ["attachments", "chats", "scratch"]) {
      renameSync(join(host.directory.path, folder), join(outside.path, folder));
      symlinkSync(join(outside.path, folder), join(host.directory.path, folder), "junction");
    }
    const linked = files.every(t => existsSync(t));

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await OwedRemovalsTests.sweepAsync(host);

    Assert.isTrue(linked);
    Assert.areEqual("", files.filter(t => existsSync(t)).join());
    Assert.areEqual("", kept.filter(t => !existsSync(t)).join());
    Assert.areEqual(0, host.log.lines.length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async leavesAloneAndLogsAFolderReachedThroughALink(): Promise<void> {
    await using host = await CoreHost.createAsync();
    using outside = new TemporaryDataDirectory();
    for (const name of ["chat", "scratch", "drafts"]) {
      mkdirSync(join(outside.path, name));
      writeFileSync(join(outside.path, name, "keep.txt"), "a");
    }
    for (const folder of ["chats", "scratch", join("attachments", "draft-files")])
      mkdirSync(join(host.directory.path, folder), { recursive: true });
    symlinkSync(join(outside.path, "chat"), join(host.directory.path, "chats", "c"), "junction");
    symlinkSync(join(outside.path, "scratch"), join(host.directory.path, "scratch", "c"), "junction");
    symlinkSync(join(outside.path, "drafts"), join(host.directory.path, "attachments", "draft-files", "c"), "junction");
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Attachment, [AttachmentNames.draftFolder("c"), "draft-files/c/keep.txt"]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.ChatFolder, ["c"]);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Scratch, ["c"]);

    await OwedRemovalsTests.sweepAsync(host);

    Assert.areEqual("true,true,true", ["chat", "scratch", "drafts"].map(t => existsSync(join(outside.path, t, "keep.txt"))).join());
    Assert.areEqual(3, host.log.lines.filter(t => t.includes("OutsideDataFolderException")).length, host.log.lines.join("\n"));
    Assert.areEqual("ChatFolder,Scratch,Attachment", await OwedRemovalsTests.owedAsync(host));
  }

  @TestMethod
  public async keepsWhatCannotBeRemovedForTheNextStartAndRemovesTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chats = [await host.chats.createAsync(new ChatCreateParams(null, null)), await host.chats.createAsync(new ChatCreateParams(null, null))];
    const files: string[] = [];
    for (const chat of chats)
      files.push(...await OwedRemovalsTests.filesAsync(host, chat.id));
    const held = chats[0]?.id ?? String.empty;
    await host.context.database.connection.runInTransactionAsync(async t => {
      for (const chat of chats)
        await host.chats.deleteAsync(new ChatIdParams(chat.id), t);
    });
    const stores = [host.attachments, host.context.chatFolders, host.context.chatScratch];
    const removes = stores.map(t => t.remove);
    for (const store of stores) {
      const remove = store.remove.bind(store);
      store.remove = name => {
        if (name.includes(held) || name === basename(files[0] ?? String.empty))
          throw Object.assign(new Error("busy"), { code: "EBUSY" });
        remove(name);
      };
    }

    await OwedRemovalsTests.sweepAsync(host);
    const left = files.filter(t => existsSync(t));
    const lines = host.log.lines.length;
    stores.forEach((store, index) => store.remove = removes[index] ?? store.remove);
    await OwedRemovalsTests.sweepAsync(host);

    Assert.areEqual(files.slice(0, 5).join(), left.join());
    Assert.areEqual(3, lines, host.log.lines.join("\n"));
    Assert.areEqual("", files.filter(t => existsSync(t)).join());
    Assert.areEqual(OwedRemovalKind.Pages, await OwedRemovalsTests.owedAsync(host));
  }

  @TestMethod
  public async removesNoAttachmentWhenItCannotReadWhatIsInUse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const [sent] = await OwedRemovalsTests.filesAsync(host, chat.id);
    await OwedRemovalsTests.oweAsync(host, OwedRemovalKind.Attachment, AttachmentNames.sent([sent ?? String.empty]));
    host.context.messageTable.queryAsync = () => Promise.reject(new TypeError("closed"));

    await host.drafts.sweepAsync();

    Assert.isTrue(existsSync(sent ?? String.empty));
    Assert.areEqual(Resources.formatOwedFilesNotRemoved("TypeError"), host.log.lines.join("\n"));
    Assert.areEqual(OwedRemovalKind.Attachment, await OwedRemovalsTests.owedAsync(host));
  }

  @TestMethod
  public namesAttachmentsByTheirPlaceInTheStoreAndLeavesOutWhatIsNoPlainName(): void {
    Assert.areEqual("draft-files/c,waiting-files/c,a.txt", AttachmentNames.ofChat("c", [join("moved", "a.txt"), "a.txt", "", " ", ".", ".."]).join());
    Assert.areEqual("draft-files/c/a.txt", AttachmentNames.draft("c", [join("x", "a.txt")]).join());
    Assert.areEqual("waiting-files/c/w/a.txt", AttachmentNames.waiting("c", "w", [join("x", "a.txt")]).join());
    Assert.areEqual("waiting-files,waiting-files/c,waiting-files/c/a.txt", AttachmentNames.withFolders("waiting-files/c/a.txt").join());
  }

  private static async filesAsync(host: CoreHost, chatId: string): Promise<readonly string[]> {
    const upload = new AttachmentInput("a.txt", "text/plain", "YQ==", null);
    const sent = await host.engine.sendAsync(new MessageSendParams(chatId, "Look", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id, [upload]));
    await host.engine.waitForIdle();
    const draft = await host.drafts.saveAsync(new DraftSaveParams(chatId, "Later", [upload]));
    const work = join(host.context.chatFolders.prepare(chatId), "work.txt");
    const note = join(host.context.chatScratch.prepare(chatId), "note.txt");
    const waiting = join(host.directory.path, "attachments", "waiting-files", chatId, "w1", "a.txt");
    mkdirSync(dirname(waiting), { recursive: true });
    for (const file of [work, note, waiting])
      writeFileSync(file, "a");
    return [...sent.sent.attachments, ...draft.attachments].map(t => t.path).concat(work, note, waiting);
  }

  private static async oweAsync(host: CoreHost, kind: OwedRemovalKind, names: readonly string[], path: string | null = null): Promise<void> {
    await host.context.database.connection.runInTransactionAsync(t => host.context.owedRemovals.addAsync(kind, names, t, path));
  }

  private static async sweepAsync(host: CoreHost): Promise<void> {
    await host.drafts.sweepAsync();
    await host.engine.sweepFoldersAsync(new AbortController().signal);
  }

  private static async startAsync(host: CoreHost): Promise<void> {
    await host.drafts.sweepAsync();
    await host.engine.reconcileAsync();
    await host.engine.sweepFoldersAsync(new AbortController().signal);
  }

  private static async owedAsync(host: CoreHost): Promise<string> {
    const kinds: string[] = [];
    for (const kind of Object.values(OwedRemovalKind))
      if ((await host.context.owedRemovals.listAsync(kind)).length > 0)
        kinds.push(kind);
    return kinds.join();
  }
}
