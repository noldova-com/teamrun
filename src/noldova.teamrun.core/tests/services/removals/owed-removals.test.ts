/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AttachmentNames, AttachmentRemovals, OwedRemovalKind } from "@noldova/teamrun.core";
import {
  AttachmentInput, ChatCreateParams, ChatIdParams, ChatMoveParams, DraftSaveParams, MessageSendParams, ProjectIdParams, RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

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
  public namesAttachmentsByTheirPlaceInTheStoreAndLeavesOutWhatIsNoPlainName(): void {
    Assert.areEqual("draft-files/c,waiting-files/c,a.txt", AttachmentNames.ofChat("c", [join("moved", "a.txt"), "a.txt", "", " ", ".", ".."]).join());
    Assert.areEqual("draft-files/c/a.txt", AttachmentNames.draft("c", [join("x", "a.txt")]).join());
    Assert.areEqual("waiting-files/c/w/a.txt", AttachmentNames.waiting("c", "w", [join("x", "a.txt")]).join());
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
