/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CaptureOutcome, CompareOutcome, RestoreOutcome } from "@noldova/checkpoints.protocol";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { JsonReader } from "@noldova/context.json";
import { type CheckpointRestore, Resources, TimeoutException, TurnOutcome, TurnResult, TurnWake, WorkFolder } from "@noldova/teamrun.core";
import {
  ChatFolderAttachParams,
  Chat,
  ChatCreateParams,
  ChatRewindParams,
  type ChatRewindResult,
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageIdParams,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Request,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { CheckpointedFolder } from "../../fixtures/checkpointed-folder.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ReplyCheckpointsTests {
  @TestMethod
  public async endsACaptureTheModuleNeverAnswersAtTwoMinutesAndAbortsTheCall(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    work.service.holds = "capture";
    work.service.isAbortIgnored = true;
    const capturing = work.checkpoints.captureAsync(work.folder, "r1");
    work.timer.advance(Resources.checkpointDeadline - 1);
    const left = `${work.timer.pendingWithin(0)} ${work.timer.pendingWithin(1)}`;

    work.timer.advance(1);

    const error = await Assert.throwsAsync(() => capturing, TimeoutException);
    Assert.areEqual(`0 1 ${Resources.captureTimedOut}`, `${left} ${error.message}`);
    Assert.areEqual("true", work.service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsAReplysEvidenceTheModuleNeverComparesAtItsDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    work.service.holds = "compare";
    work.service.isAbortIgnored = true;
    const comparing = work.checkpoints.changesSinceAsync(work.folder, checkpoint, () => false);

    work.timer.advance(Resources.checkpointDeadline);

    const error = await Assert.throwsAsync(() => comparing, TimeoutException);
    Assert.areEqual(Resources.compareTimedOut, error.message);
    Assert.areEqual(1, work.service.compares.length);
  }

  @TestMethod
  public async refusesARestoreWhosePreviewTheModuleNeverAnswersAndRestoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    work.service.holds = "preview";
    work.service.isAbortIgnored = true;
    const restoring = work.checkpoints.restoreAsync(work.folder, checkpoint, null);

    work.timer.advance(Resources.checkpointDeadline);

    const restore = await restoring;
    Assert.areEqual(`null ${Resources.previewTimedOut}`, `${restore.files} ${restore.refusal}`);
    Assert.areEqual(0, work.service.restores.length);
  }

  @TestMethod
  public async refusesARestorePastItsDeadlineAndAnotherOfTheFolderWhileTheFirstStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const late = await ReplyCheckpointsTests.leaveARestoreAsync(host, work);

    const second = await work.checkpoints.restoreAsync(work.folder, await work.captureAsync(), null);

    Assert.areEqual(`null ${Resources.restoreTimedOut}`, `${late.files} ${late.refusal}`);
    Assert.areEqual(`null ${Resources.restoreStillRunningRefusal}`, `${second.files} ${second.refusal}`);
    Assert.areEqual("1 1 true", `${work.service.previews.length} ${work.service.restores.length} ${String(work.service.signals.at(2)?.aborted)}`);
  }

  @TestMethod
  public async endsTheHoldOfARestoreLeftPastItsDeadlineOnceItRestoresAndRestoresTheFolderAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    await ReplyCheckpointsTests.leaveARestoreAsync(host, work);
    const ending = work.checkpoints.lateRestoreOf(work.folder);
    Assert.isNotNull(ending);
    work.service.holds = null;

    work.service.settleHeldRestores(null);

    const ended = await ending;
    const again = await ReplyCheckpointsTests.restoreChangedAsync(work);
    Assert.areEqual(`${RestoreOutcome.Restored.value} null 1 null`, `${ended} ${String(work.checkpoints.lateRestoreOf(work.folder))} ${again.files} ${again.refusal}`);
  }

  @TestMethod
  public async endsTheHoldOfARestoreLeftPastItsDeadlineOnceItFailsAndRestoresTheFolderAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    await ReplyCheckpointsTests.leaveARestoreAsync(host, work);
    const ending = work.checkpoints.lateRestoreOf(work.folder);
    Assert.isNotNull(ending);
    work.service.holds = null;

    work.service.settleHeldRestores(new RangeError("The disk is full."));

    const ended = await ending;
    const again = await ReplyCheckpointsTests.restoreChangedAsync(work);
    Assert.areEqual("RangeError null 1 null", `${ended} ${String(work.checkpoints.lateRestoreOf(work.folder))} ${again.files} ${again.refusal}`);
  }

  @TestMethod
  public async endsADeleteTheModuleNeverAnswersAtTenSeconds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    work.service.holds = "delete";
    work.service.isAbortIgnored = true;
    const deleting = work.checkpoints.deleteAsync(work.folder);
    work.timer.advance(Resources.checkpointDeleteDeadline - 1);
    const left = `${work.timer.pendingWithin(0)} ${work.timer.pendingWithin(1)}`;

    work.timer.advance(1);

    const error = await Assert.throwsAsync(() => deleting, TimeoutException);
    Assert.areEqual(`0 1 ${Resources.deleteTimedOut}`, `${left} ${error.message}`);
    Assert.areEqual("true", work.service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsACallWithTheCallersReasonWhenTheCallerStopsItBeforeTheDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const stop = new AbortController();
    work.service.holds = "capture";
    work.service.isAbortIgnored = true;
    const capturing = work.checkpoints.captureAsync(work.folder, "r1", stop.signal);

    stop.abort(new RangeError("Stopped."));

    const error = await Assert.throwsAsync(() => capturing, RangeError);
    Assert.areEqual("Stopped. 0", `${error.message} ${work.timer.pendingWithin(Resources.checkpointDeadline)}`);
  }

  @TestMethod
  public async restoresARewoundRepliesFilesInTheAttachedFolderThroughItsOwnCheckpoints(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "one\n" });
    await ReplyCheckpointsTests.attachAsync(host, chat.id, site);
    host.adapter.writeFiles = { "base.txt": "two\n" };
    await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.adapter.writeFiles = { "base.txt": "three\n", "new.txt": "x\n" };
    const second = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, true));

    Assert.areEqual(2, result.restoredFiles);
    Assert.areEqual("two\n", readFileSync(join(site, "base.txt"), "utf8"));
    Assert.isFalse(existsSync(join(site, "new.txt")));
    Assert.isFalse(existsSync(join(site, ".git")));
    Assert.areEqual(`${WorkFolder.attached(site).id} ${site}`, `${host.checkpoints.restores[0]?.folder.identity} ${host.checkpoints.restores[0]?.folder.path}`);
    Assert.isTrue(existsSync(chat.folder ?? String.empty));
  }

  @TestMethod
  public async restoresARepliesFilesOnceTheChatWorksAgainInTheFolderItsCheckpointWasTakenOf(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const returned = await host.chats.createAsync(new ChatCreateParams(null, null));
    const replaced = await host.chats.createAsync(new ChatCreateParams(null, null));
    const same = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "site" });
    const docs = ReplyCheckpointsTests.folder(join(host.directory.path, "docs"), { "base.txt": "docs" });
    const notes = ReplyCheckpointsTests.folder(join(host.directory.path, "notes"), { "base.txt": "notes" });
    const home = ReplyCheckpointsTests.folder(join(host.directory.path, "home"), { "base.txt": "home" });
    await ReplyCheckpointsTests.attachAsync(host, returned.id, notes);
    await ReplyCheckpointsTests.attachAsync(host, replaced.id, site);
    await ReplyCheckpointsTests.attachAsync(host, same.id, home);
    host.adapter.writeFiles = { "base.txt": "two" };
    const firsts: MessageSendResult[] = [];
    for (const chat of [returned, replaced, same]) {
      firsts.push(await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "First")));
      await host.engine.waitForIdle();
    }
    await ReplyCheckpointsTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(returned.id, notes).toJson());
    await ReplyCheckpointsTests.attachAsync(host, returned.id, notes);
    await ReplyCheckpointsTests.attachAsync(host, replaced.id, docs);
    await ReplyCheckpointsTests.attachAsync(host, replaced.id, site);
    await ReplyCheckpointsTests.attachAsync(host, same.id, home);

    const rewinds: ChatRewindResult[] = [];
    for (const [index, chat] of [returned, replaced, same].entries())
      rewinds.push(await host.engine.rewindAsync(new ChatRewindParams(chat.id, firsts[index]?.sent.id ?? String.empty, true)));

    Assert.areEqual("1 null,1 null,1 null", rewinds.map(t => `${t.restoredFiles} ${t.restoreRefusal}`).join(","));
    Assert.areEqual("notes,site,docs,home", [notes, site, docs, home].map(t => readFileSync(join(t, "base.txt"), "utf8")).join(","));
    Assert.areEqual([notes, site, home].join(","), host.checkpoints.restores.map(t => t.folder.path).join(","));
  }

  @TestMethod
  public async goesBackToTheMessageAReplyAnswersWithItsFilesAndItsMemoryWhenTheMessageWasSentIntoThatReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "one" });
    await ReplyCheckpointsTests.attachAsync(host, chat.id, site);
    host.adapter.writeFiles = { "base.txt": "two" };
    const asked = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "Do A"));
    await host.engine.waitForIdle();
    const reply = Listed.at(asked.replies, 0);
    await host.messages.insertAsync(new Message("steered", chat.id, reply.sequence + 1, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Also do B", { steeredInto: reply.id }, "t")], null, "t", null, "t"));
    host.adapter.writeFiles = {};

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, "steered", true));
    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, "steered", true));
    await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "Do C"));
    await host.engine.waitForIdle();

    Assert.areEqual(`1 null ${Resources.rewindToAskedReason}`, `${scope.replies} ${scope.noRestoreReason} ${scope.startReason}`);
    Assert.areEqual([asked.sent.id, reply.id, "steered"].join(","), rewound.removedMessageIds.join(","));
    Assert.areEqual(`1 null ${asked.sent.id}`, `${rewound.restoredFiles} ${rewound.restoreRefusal} ${rewound.draft?.id}`);
    Assert.areEqual("one", readFileSync(join(site, "base.txt"), "utf8"));
    const next = host.adapter.requests.at(-1);
    Assert.isNull(next?.resumeNativeSessionId ?? null);
    Assert.areEqual("false,false,true", ["Do A", "Also do B", "Do C"].map(t => String(next?.prompt.includes(t))).join(","));
  }

  @TestMethod
  public async restoresNoFilesWhenRewindingToAReplyCheckpointedInAFolderTheChatNoLongerWorksIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const replaced = await host.chats.createAsync(new ChatCreateParams(null, null));
    const detached = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "one" });
    const docs = ReplyCheckpointsTests.folder(join(host.directory.path, "docs"), { "base.txt": "docs" });
    const notes = ReplyCheckpointsTests.folder(join(host.directory.path, "notes"), { "base.txt": "notes" });
    await ReplyCheckpointsTests.attachAsync(host, replaced.id, site);
    await ReplyCheckpointsTests.attachAsync(host, detached.id, notes);
    host.adapter.writeFiles = { "base.txt": "two" };
    const first = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, replaced.id, "First"));
    await host.engine.waitForIdle();
    const other = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, detached.id, "Other"));
    await host.engine.waitForIdle();
    await ReplyCheckpointsTests.attachAsync(host, replaced.id, docs);
    await ReplyCheckpointsTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(detached.id, notes).toJson());

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(replaced.id, first.sent.id, true));
    const afterReplace = await host.engine.rewindAsync(new ChatRewindParams(replaced.id, first.sent.id, true));
    const afterDetach = await host.engine.rewindAsync(new ChatRewindParams(detached.id, other.sent.id, true));

    Assert.areEqual("null The chat's folder has changed since this message.", `${scope.wholeFolderReason} ${scope.noRestoreReason}`);
    Assert.areEqual(2, host.checkpoints.captures.length);
    Assert.areEqual(`null ${Resources.checkpointFolderChangedRefusal}`, `${afterReplace.restoredFiles} ${afterReplace.restoreRefusal}`);
    Assert.areEqual(`null ${Resources.checkpointFolderChangedRefusal}`, `${afterDetach.restoredFiles} ${afterDetach.restoreRefusal}`);
    Assert.areEqual(0, host.checkpoints.restores.length);
    Assert.areEqual("two,docs,two", [site, docs, notes].map(t => readFileSync(join(t, "base.txt"), "utf8")).join(","));
  }

  @TestMethod
  public async restoresOnlyTheFilesOfTheLaterRepliesThatRanInTheRestoredFolderEvenWhenOneElsewhereIsPartialHasNoCheckpointOrRanAheadOfItsReply(): Promise<void> {
    const sent = async (host: CoreHost, send: () => Promise<MessageSendResult>): Promise<void> => {
      await send();
      await host.engine.waitForIdle();
    };
    const elsewhere: readonly ((host: CoreHost, send: () => Promise<MessageSendResult>) => Promise<void>)[] = [
      sent,
      async (host, send): Promise<void> => {
        host.checkpoints.compareOutcome = CompareOutcome.CheckpointMissing;
        await sent(host, send);
      },
      async (host, send): Promise<void> => {
        host.checkpoints.captureOutcome = CaptureOutcome.FolderMissing;
        await sent(host, send);
      },
      async (host, send): Promise<void> => {
        host.folderStat.failNext(join(host.directory.path, "docs"), "EACCES");
        await sent(host, send);
      },
      async (host, send): Promise<void> => {
        host.adapter.holdUntilAbort = true;
        const running = await send();
        await host.adapter.requested(2);
        const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm test"));
        wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
        await host.engine.cancelAsync(new MessageIdParams(running.replies[0]?.id ?? String.empty));
        await host.engine.waitForIdle();
        host.adapter.holdUntilAbort = false;
      }];
    const results: string[] = [];
    for (const during of elsewhere) {
      await using host = await CoreHost.createAsync();
      const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
      const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "one" });
      const docs = ReplyCheckpointsTests.folder(join(host.directory.path, "docs"), {});
      await ReplyCheckpointsTests.attachAsync(host, chat.id, site);
      host.adapter.writeFiles = { "base.txt": "two" };
      const first = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "First"));
      await host.engine.waitForIdle();
      await ReplyCheckpointsTests.attachAsync(host, chat.id, docs);
      host.adapter.writeFiles = { "other.txt": "docs" };
      await during(host, async () => await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "Elsewhere")));
      const replies = (await host.messages.listOutlinesAsync(chat.id, null)).filter(t => t.author === MessageAuthor.Provider).length;
      host.checkpoints.compareOutcome = null;
      host.checkpoints.captureOutcome = null;
      await ReplyCheckpointsTests.attachAsync(host, chat.id, site);
      writeFileSync(join(site, "other.txt"), "mine");

      const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

      results.push(`${result.restoredFiles} ${result.restoreRefusal} ${[join(site, "base.txt"), join(site, "other.txt"), join(docs, "other.txt")]
        .map(t => existsSync(t) ? readFileSync(t, "utf8") : "none").join(",")} ${host.checkpoints.previews[0]?.paths?.join(",") ?? "whole"} ${replies}`);
    }

    Assert.areEqual(["1 null one,mine,docs base.txt 2", "1 null one,mine,docs base.txt 2", "1 null one,mine,docs base.txt 2", "1 null one,mine,none base.txt 2",
      "1 null one,mine,docs base.txt 3"].join("|"), results.join("|"));
  }

  @TestMethod
  public async saysTheFolderHasChangedRatherThanThatNoCheckpointWasTakenForAReplyWhoseCheckpointFailedInAnotherFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ReplyCheckpointsTests.folder(join(host.directory.path, "site"), { "base.txt": "one" });
    const docs = ReplyCheckpointsTests.folder(join(host.directory.path, "docs"), {});
    await ReplyCheckpointsTests.attachAsync(host, chat.id, site);
    host.checkpoints.captureOutcome = CaptureOutcome.FolderMissing;
    const first = await host.engine.sendAsync(await ReplyCheckpointsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.checkpoints.captureOutcome = null;
    await ReplyCheckpointsTests.attachAsync(host, chat.id, docs);
    const reply = first.replies[0]?.id ?? String.empty;
    const stored = `${await host.messages.findCheckpointAsync(reply)} ${await host.messages.findCheckpointFolderAsync(reply)}`;

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

    Assert.areEqual(`null ${WorkFolder.attached(site).id}`, stored);
    Assert.areEqual(`null ${Resources.checkpointFolderChangedRefusal}`, `${result.restoredFiles} ${result.restoreRefusal}`);
  }

  @TestMethod
  public namesAnAttachedFoldersCheckpointsByItsPathComparedWithoutCaseOnlyOnWindows(): void {
    const folder = WorkFolder.attached("/Site");

    Assert.areEqual("/Site", folder.path);
    Assert.isTrue(/^folder-[0-9a-f]{32}$/u.test(folder.id));
    Assert.areEqual(folder.id, WorkFolder.attached("/Site").id);
    Assert.areNotEqual(folder.id, WorkFolder.attached("/Other").id);
    Assert.areEqual(WorkFolder.attached("C:/Site", "win32").id, WorkFolder.attached("c:/site", "win32").id);
    Assert.areNotEqual(WorkFolder.attached("/Site", "linux").id, WorkFolder.attached("/site", "linux").id);
    Assert.areEqual(WorkFolder.attached("/Site", process.platform).id, folder.id);
  }

  private static async leaveARestoreAsync(host: CoreHost, work: CheckpointedFolder): Promise<CheckpointRestore> {
    const checkpoint = await work.captureAsync();
    writeFileSync(join(work.folder.path, "notes.md"), "changed\n");
    work.service.holds = "restore";
    work.service.isAbortIgnored = true;
    const restoring = work.checkpoints.restoreAsync(work.folder, checkpoint, null);
    await host.until("the restore", () => work.service.restores.length === 1);
    work.timer.advance(Resources.checkpointDeadline);
    return await restoring;
  }

  private static async restoreChangedAsync(work: CheckpointedFolder): Promise<CheckpointRestore> {
    const checkpoint = await work.captureAsync();
    writeFileSync(join(work.folder.path, "notes.md"), "again\n");
    return await work.checkpoints.restoreAsync(work.folder, checkpoint, null);
  }

  private static folder(path: string, files: Readonly<Record<string, string>>): string {
    mkdirSync(path, { recursive: true });
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(path, name), content);
    return path;
  }

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Chat> {
    return Chat.fromJson(await ReplyCheckpointsTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
