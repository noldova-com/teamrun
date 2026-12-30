/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, dirname, join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AttachmentStore, ChatsService, DraftsService, FolderCheckTimings, FolderProbe, ProjectsService, SaveUnfinishedException } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import {
  AnsweredFlag, AttachmentInput, ChatCreateParams, ChatIdParams, ChatListParams, Draft, DraftDiscardParams, DraftReadParams, DraftSaveParams,
  DraftWriteId, ErrorCode, MessageAttachment,
  ProjectIdParams, ProjectOpenParams
} from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { BusyFileError } from "../../fixtures/busy-file-error.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HeldFolderStat } from "../../fixtures/held-folder-stat.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class DraftsServiceTests {
  @TestMethod
  public async savesReadsAndDiscardsADraftWithItsFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const id = new ChatIdParams(chat.id);
    Assert.isNull(await host.drafts.readAsync(id));

    const first = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    Assert.areEqual(1, first.revision);
    Assert.areEqual(join(host.directory.path, "attachments", "draft-files", chat.id), dirname(DraftsServiceTests.pathOf(first, 0)));
    Assert.areEqual("a", readFileSync(DraftsServiceTests.pathOf(first, 0), "utf8"));
    Assert.areEqual(JSON.stringify(first.toJson()), JSON.stringify((await host.drafts.readAsync(id))?.toJson()));

    const [kept] = first.attachments;
    Assert.isDefined(kept);
    const second = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look again",
      [new AttachmentInput(kept.name, kept.mediaType, null, kept.path), DraftsServiceTests.upload("b.txt", "b")]));
    Assert.areEqual(2, second.revision);
    Assert.areEqual(kept.path, DraftsServiceTests.pathOf(second, 0));
    Assert.areEqual(2, readdirSync(dirname(kept.path)).length);

    const third = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Only b",
      [new AttachmentInput("b.txt", "text/plain", null, DraftsServiceTests.pathOf(second, 1))]));
    Assert.isFalse(existsSync(kept.path));
    Assert.areEqual(1, readdirSync(dirname(kept.path)).length);

    await host.drafts.discardAsync(new DraftDiscardParams(chat.id, third.revision));
    Assert.isNull(await host.drafts.readAsync(id));
    Assert.isFalse(existsSync(dirname(kept.path)));
    await host.drafts.discardAsync(new DraftDiscardParams(chat.id));
  }

  @TestMethod
  public async keepsTheFileOfADraftTeamRunClosedOnWhoseChangeMayBeOnTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = new HeldSave(host.context.database.connection, "INSERT INTO drafts");
    const failure = Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")])),
      SaveUnfinishedException);
    await BoundedWait.endAsync(held.reached.promise);

    held.fail(new SaveUnfinishedException("the disk is full"));
    await BoundedWait.endAsync(failure);
    const kept = await host.drafts.readAsync(new ChatIdParams(chat.id));

    Assert.isNotNull(kept);
    Assert.areEqual("a", readFileSync(DraftsServiceTests.pathOf(kept, 0), "utf8"));
  }

  @TestMethod
  public async refusesADiscardBasedOnAnOlderRevision(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "sent"));
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "typed after sending"));

    const refusal = await Assert.throwsAsync(() => host.drafts.discardAsync(new DraftDiscardParams(chat.id, 1)), ServiceException);
    Assert.areEqual(ErrorCode.Conflict, refusal.info.name);
    Assert.areEqual("typed after sending", (await host.drafts.readAsync(new ChatIdParams(chat.id)))?.text);
    const discarded = await host.drafts.discardAsync(new DraftDiscardParams(chat.id, 2));
    Assert.areEqual(JSON.stringify({ revision: 3, draft: null, lastWrite: null }), JSON.stringify(discarded.toJson()));
    Assert.isNull(await host.drafts.readAsync(new ChatIdParams(chat.id)));
  }

  @TestMethod
  public async refusesASaveBasedOnAnOlderRevisionAndKeepsTheNewerDraftAndItsFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const id = new ChatIdParams(chat.id);
    const folder = join(host.directory.path, "attachments", "draft-files", chat.id);
    const refusal = async (params: DraftSaveParams): Promise<string> => (await Assert.throwsAsync(() => host.drafts.saveAsync(params), ServiceException)).info.name;
    const opened = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Hi", [], 0));
    const attached = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Hi, see the file", [DraftsServiceTests.upload("a.txt", "a")], opened.revision));
    const files = JSON.stringify(attached.attachments.map(t => basename(t.path)));

    for (const revision of [0, opened.revision])
      Assert.areEqual(ErrorCode.Conflict, await refusal(new DraftSaveParams(chat.id, "Hi!", [DraftsServiceTests.upload("b.txt", "b")], revision)));
    Assert.areEqual(JSON.stringify(attached.toJson()), JSON.stringify((await host.drafts.readAsync(id))?.toJson()));
    Assert.areEqual(files, JSON.stringify(readdirSync(folder)));

    const typed = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Hi, see the file!",
      attached.attachments.map(t => new AttachmentInput(t.name, t.mediaType, null, t.path)), attached.revision));
    Assert.areEqual(attached.revision + 1, typed.revision);
    Assert.areEqual(files, JSON.stringify(readdirSync(folder)));

    const discarded = await host.drafts.discardAsync(new DraftDiscardParams(chat.id, typed.revision));
    for (const revision of [0, typed.revision])
      Assert.areEqual(ErrorCode.Conflict, await refusal(new DraftSaveParams(chat.id, "Late", [], revision)));
    Assert.isNull(await host.drafts.readAsync(id));
    Assert.areEqual("Again", (await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Again", [], discarded.revision))).text);
  }

  @TestMethod
  public async forgetsAChatsDraftOnItsOwnConnectionWhenGivenNoTransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    for (const [id, text] of [[chat.id, "forgotten"], [other.id, "kept"]])
      await host.drafts.saveAsync(new DraftSaveParams(String(id), String(text), [], null, new DraftWriteId("main", String(text))));

    await host.drafts.forgetAsync(chat.id);

    Assert.isNull((await host.drafts.readStateAsync(new DraftReadParams(chat.id, "main"))).lastWrite);
    Assert.areEqual("kept", (await host.drafts.readStateAsync(new DraftReadParams(other.id, "main"))).lastWrite?.id);
    Assert.isNull(await host.drafts.readAsync(new ChatIdParams(chat.id)));
    Assert.areEqual("kept", (await host.drafts.readAsync(new ChatIdParams(other.id)))?.text);
  }

  @TestMethod
  public async neverRepeatsARevisionAfterADiscard(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "sent"));
    await host.drafts.discardAsync(new DraftDiscardParams(chat.id, 1));

    const typed = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "typed after sending"));
    await Assert.throwsAsync(() => host.drafts.discardAsync(new DraftDiscardParams(chat.id, 1)), ServiceException);

    Assert.areEqual(3, typed.revision);
    Assert.areEqual("typed after sending", (await host.drafts.readAsync(new ChatIdParams(chat.id)))?.text);
  }

  @TestMethod
  public async tellsEachWindowItsOwnLastAppliedWriteWhateverAnotherWindowWritesLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const main = new DraftReadParams(chat.id, "main");
    const other = new DraftReadParams(chat.id, "window-2");
    Assert.areEqual(JSON.stringify({ revision: 0, draft: null, lastWrite: null }), JSON.stringify((await host.drafts.readStateAsync(main)).toJson()));

    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("b.txt", "b"), DraftsServiceTests.upload("a.txt", "a")], 0,
      new DraftWriteId("main", "save-1")));
    const discarded = await host.drafts.discardAsync(new DraftDiscardParams(chat.id, 1, new DraftWriteId("window-2", "discard-1")));
    const typed = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Typed", [], 2, new DraftWriteId("window-2", "save-2")));
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Unnamed", [], 3));

    const [first, second] = [await host.drafts.readStateAsync(main), await host.drafts.readStateAsync(other)];
    Assert.areEqual(JSON.stringify({ id: "save-1", revision: 1, attachments: saved.attachments.map(t => t.toJson()) }), JSON.stringify(first.lastWrite?.toJson()));
    Assert.areEqual("b.txt,a.txt", first.lastWrite?.attachments.map(t => t.name).join());
    Assert.areEqual(JSON.stringify({ revision: 2, draft: null, lastWrite: { id: "discard-1", revision: 2, attachments: [] } }), JSON.stringify(discarded.toJson()));
    Assert.areEqual(JSON.stringify({ id: "save-2", revision: typed.revision, attachments: [] }), JSON.stringify(second.lastWrite?.toJson()));
    for (const state of [first, second]) {
      Assert.areEqual(4, state.revision);
      Assert.areEqual("Unnamed", state.draft?.text);
    }
  }

  @TestMethod
  public async settlesAnUnansweredWriteWithAReadSoItIsRefusedWhenItArrivesLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = (id: string | null): DraftReadParams => new DraftReadParams(chat.id, "main", id);
    const chat = await host.createChatAsync();
    const late = async (revision: number): Promise<void> => {
      for (const write of [
        () => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Late", [], revision, new DraftWriteId("main", "late"))),
        () => host.drafts.discardAsync(new DraftDiscardParams(chat.id, revision, new DraftWriteId("main", "late")))
      ])
        Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(write, ServiceException)).info.name);
    };

    const never = await host.drafts.readStateAsync(asked("late"));
    await late(0);
    Assert.areEqual(JSON.stringify({ revision: 1, draft: null, lastWrite: null }), JSON.stringify(never.toJson()));

    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")], 1, new DraftWriteId("main", "save-1")));
    const settled = await host.drafts.readStateAsync(asked("late"));
    await late(saved.revision);
    Assert.areEqual(3, settled.revision);
    Assert.areEqual(3, settled.draft?.revision);
    Assert.areEqual("Look", settled.draft?.text);
    Assert.areEqual(DraftsServiceTests.pathOf(saved, 0), settled.draft?.attachments[0]?.path);
    Assert.areEqual("save-1", settled.lastWrite?.id);

    for (const id of ["save-1", null])
      Assert.areEqual(JSON.stringify(settled.toJson()), JSON.stringify((await host.drafts.readStateAsync(asked(id))).toJson()));
    Assert.areEqual(4, (await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Again", [], 3))).revision);
  }

  @TestMethod
  public async keepsTheDraftItsFilesAndTheLastWriteTogetherWhenEitherRowFailsToSave(): Promise<void> {
    for (const trigger of ["INSERT ON draftWrites", "UPDATE ON draftWrites", "UPDATE ON drafts"]) {
      await using host = await CoreHost.createAsync();
      const chat = await host.createChatAsync();
      const asked = new DraftReadParams(chat.id, "main");
      const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")], 0,
        trigger === "INSERT ON draftWrites" ? null : new DraftWriteId("main", "save-1")));
      const before = JSON.stringify((await host.drafts.readStateAsync(asked)).toJson());
      await host.context.database.connection.executeAsync(new SqlQuery(`CREATE TRIGGER failWrite BEFORE ${trigger} BEGIN SELECT RAISE(ABORT, 'boom'); END`));

      for (const write of [
        () => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed", [DraftsServiceTests.upload("b.txt", "b")], 1, new DraftWriteId("main", "save-2"))),
        () => host.drafts.discardAsync(new DraftDiscardParams(chat.id, 1, new DraftWriteId("main", "discard-1")))
      ])
        Assert.isTrue((await Assert.throwsAsync(write, Error)).message.includes("boom"), trigger);

      Assert.areEqual(before, JSON.stringify((await host.drafts.readStateAsync(asked)).toJson()), trigger);
      Assert.areEqual(basename(DraftsServiceTests.pathOf(saved, 0)), readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).join(","), trigger);
    }
  }

  @TestMethod
  public async namesTheSaveThatStoredTheDraftToEveryWindowAlsoOnceItsOwnIsForgotten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stored = async (unansweredId: string | null = null): Promise<string> => {
      const { revision, draft } = await host.drafts.readStateAsync(new DraftReadParams(chat.id, "window-2", unansweredId));
      return `${revision} ${draft?.writeId ?? "none"}`;
    };

    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Hello wor", [], 0, new DraftWriteId("main", "save-1")));
    const beside = await stored();
    await host.drafts.sweepWritesAsync(new Set(["window-2"]));
    const forgotten = await stored();
    const raised = await stored("save-of-window-2");
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Hello", []));

    Assert.areEqual("1 save-1,1 save-1,2 save-1,3 none", [beside, forgotten, raised, await stored()].join());
  }

  @TestMethod
  public async sweepsOnlyTheLastWritesOfWindowsDesktopHasForgottenAndKeepsTheDraft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const keys = ["main", "window-2", "window-3"];
    for (const [index, key] of keys.entries())
      await host.drafts.saveAsync(new DraftSaveParams(chat.id, key, [], index, new DraftWriteId(key, `save-${index}`)));
    const writes = async (): Promise<string> => (await Promise.all(keys.map(t => host.drafts.readStateAsync(new DraftReadParams(chat.id, t)))))
      .map(t => t.lastWrite?.id ?? "none").join();

    await host.drafts.sweepWritesAsync(new Set(keys));
    Assert.areEqual("save-0,save-1,save-2", await writes());
    await host.drafts.sweepWritesAsync(new Set(["main", "window-3", "window-4"]));
    Assert.areEqual("save-0,none,save-2", await writes());
    await host.drafts.sweepWritesAsync(new Set());

    Assert.areEqual("none,none,none", await writes());
    Assert.areEqual("window-3", (await host.drafts.readAsync(new ChatIdParams(chat.id)))?.text);
  }

  @TestMethod
  public async copiesAPreparedFileAndAMessageFileIntoTheDraft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const prepared = host.attachments.prepare(DraftsServiceTests.upload("a.txt", "a"));
    const [sent] = host.attachments.save([DraftsServiceTests.upload("b.txt", "b")]);
    Assert.isDefined(sent);

    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [
      new AttachmentInput(prepared.name, prepared.mediaType, null, prepared.path),
      new AttachmentInput(sent.name, sent.mediaType, null, sent.path)]));
    const store = new AttachmentStore(host.directory.path);
    const read = await new DraftsService(host.context, store, host.log).readAsync(new ChatIdParams(chat.id));

    const folder = join(host.directory.path, "attachments", "draft-files", chat.id);
    Assert.areEqual(folder + "," + folder, saved.attachments.map(t => dirname(t.path)).join(","));
    Assert.isFalse(existsSync(prepared.path));
    Assert.isTrue(existsSync(sent.path));
    Assert.areEqual(saved.attachments.map(t => t.path).join(","), read?.attachments.map(t => t.path).join(","));
    Assert.areEqual("a,b", read?.attachments.map(t => readFileSync(t.path, "utf8")).join(","));
    Assert.areEqual(0, read?.missing.length);
  }

  @TestMethod
  public async refusesAPathOutsideTheStoreBeforeLookingForIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    for (const path of ["a.txt", join(host.directory.path, "elsewhere.txt")])
      Assert.areEqual(ErrorCode.InvalidParams, (await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look",
        [new AttachmentInput("a.txt", "text/plain", null, path)])), ServiceException)).info.name);
  }

  @TestMethod
  public async keepsADiscardThatCannotRemoveItsFilesAndSweepsThemLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.drafts.sweepAsync();
    const chat = await host.createChatAsync();
    const kept = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const held = await host.drafts.saveAsync(new DraftSaveParams(kept.id, "Keep", [DraftsServiceTests.upload("b.txt", "b")]));
    const remove = mock.method(fs, "rmSync", (): void => {
      throw new BusyFileError("Simulated busy file", null);
    });
    syncBuiltinESMExports();
    try {
      await host.drafts.discardAsync(new DraftDiscardParams(chat.id, saved.revision));
    }
    finally {
      remove.mock.restore();
      syncBuiltinESMExports();
    }
    writeFileSync(join(dirname(DraftsServiceTests.pathOf(held, 0)), "left-by-a-crash.txt"), "c");

    Assert.isNull(await host.drafts.readAsync(new ChatIdParams(chat.id)));
    Assert.isTrue(existsSync(DraftsServiceTests.pathOf(saved, 0)));
    Assert.areEqual(`The draft files of the chat ending in "${chat.id.slice(-12)}" were not removed: EBUSY.`, host.log.lines.join("\n"));
    await host.drafts.sweepAsync();

    Assert.areEqual(1, host.log.lines.length);
    Assert.isFalse(existsSync(dirname(DraftsServiceTests.pathOf(saved, 0))));
    Assert.areEqual([basename(DraftsServiceTests.pathOf(held, 0)), "left-by-a-crash.txt"].sort().join(","),
      readdirSync(dirname(DraftsServiceTests.pathOf(held, 0))).sort().join(","));
  }

  @TestMethod
  public async logsARemovalThatFailsAfterASaveAndInTheSweep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const remove = mock.method(fs, "rmSync", (): void => {
      throw new BusyFileError("Simulated busy file", null);
    });
    try {
      syncBuiltinESMExports();
      await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed", [DraftsServiceTests.upload("b.txt", "b")]));
      remove.mock.mockImplementation((): void => {
        throw "busy";
      });
      await host.drafts.sweepAsync();
    }
    finally {
      remove.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual(`The draft files of the chat ending in "${chat.id.slice(-12)}" were not removed: EBUSY.\n`
      + "Files that go with an earlier delete were not all removed, and the next start tries again: string.", host.log.lines.join("\n"));
    Assert.isTrue(existsSync(DraftsServiceTests.pathOf(first, 0)));
  }

  @TestMethod
  public async logsARollbackRemovalThatFailsAndThrowsTheSavesOwnError(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER failDraftUpdate BEFORE UPDATE ON drafts BEGIN SELECT RAISE(ABORT, 'boom'); END"));
    const remove = mock.method(fs, "rmSync", (): void => {
      throw new BusyFileError("Simulated busy file", null);
    });
    syncBuiltinESMExports();
    try {
      const error = await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed", [DraftsServiceTests.upload("b.txt", "b")])), Error);
      Assert.isTrue(error.message.includes("boom"));
    }
    finally {
      remove.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual(`The draft files of the chat ending in "${chat.id.slice(-12)}" were not removed: EBUSY.`, host.log.lines.join("\n"));
  }

  @TestMethod
  public async discardsADraftItCannotReadAndKeepsItsFilesAndEveryFileNoDeleteWroteDown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE drafts SET json = 'not json' WHERE chatId = ?", [chat.id]));
    const stray = join(host.directory.path, "attachments", "draft-files", "gone");
    mkdirSync(stray);
    writeFileSync(join(stray, "b.txt"), "b");

    await host.drafts.discardAsync(new DraftDiscardParams(chat.id, saved.revision));
    await host.drafts.sweepAsync();

    Assert.isNull(await host.drafts.readAsync(new ChatIdParams(chat.id)));
    Assert.isTrue(existsSync(DraftsServiceTests.pathOf(saved, 0)));
    Assert.isTrue(existsSync(stray));
    Assert.areEqual(`The draft of the chat ending in "${chat.id.slice(-12)}" was not read, so its files were kept: JsonException.`, host.log.lines.join("\n"));
  }

  @TestMethod
  public async removesNothingAndLogsWhyWhenItCannotReadWhatDeletesWroteDown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE owedRemovals RENAME TO removalsGone"));

    await host.drafts.sweepAsync();

    Assert.isTrue(existsSync(DraftsServiceTests.pathOf(saved, 0)));
    Assert.areEqual("Files that go with an earlier delete were not all removed, and the next start tries again: ERR_SQLITE_ERROR.", host.log.lines.join("\n"));
  }

  @TestMethod
  public async discardsADraftsFilesAfterItsDataFolderMoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const elsewhere = join(host.directory.path + "-moved", "attachments", "draft-files", chat.id);
    const moved = new Draft(saved.chatId, saved.text,
      saved.attachments.map(t => new MessageAttachment(t.name, t.mediaType, t.size, join(elsewhere, basename(t.path)))),
      [], saved.revision, saved.updatedAt);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE drafts SET json = ? WHERE chatId = ?",
      [JSON.stringify(moved.toJson()), chat.id]));

    await host.drafts.discardAsync(new DraftDiscardParams(chat.id, saved.revision));

    Assert.isFalse(existsSync(DraftsServiceTests.pathOf(saved, 0)));
    Assert.areEqual(0, host.log.lines.length);
  }

  @TestMethod
  public async keepsADraftsFileThatAFailedRemovalLeftOnceTheDraftHoldsItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const remove = mock.method(fs, "rmSync", (): void => {
      throw new BusyFileError("Simulated busy file", null);
    });
    syncBuiltinESMExports();
    try {
      await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Without it", []));
    }
    finally {
      remove.mock.restore();
      syncBuiltinESMExports();
    }
    await host.drafts.saveAsync(new DraftSaveParams(chat.id, "With it", first.attachments.map(t => new AttachmentInput(t.name, t.mediaType, null, t.path))));

    await host.drafts.sweepAsync();

    Assert.isTrue(existsSync(DraftsServiceTests.pathOf(first, 0)));
  }

  @TestMethod
  public async leavesTheDraftsKeptFileWhenASaveFailsAndRemovesOnlyTheOneItWrote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER failDraftUpdate BEFORE UPDATE ON drafts BEGIN SELECT RAISE(ABORT, 'boom'); END"));

    await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed",
      [...saved.attachments.map(t => new AttachmentInput(t.name, t.mediaType, null, t.path)), DraftsServiceTests.upload("b.txt", "b")])), Error);

    Assert.areEqual(basename(DraftsServiceTests.pathOf(saved, 0)), readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).join(","));
  }

  @TestMethod
  public async readsASavedDraftBackAfterARestart(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const log = new RecordingLog();
    let chatId: string;
    let path: string;
    {
      await using context = await TestDatabase.openAsync(directory.path);
      const chats = new ChatsService(context);
      const folders = new FolderProbe(new HeldFolderStat().statAsync, new FolderCheckTimings(1_000, 500), new ManualTimer());
      const project = await new ProjectsService(context, chats, null, null, folders, null).openAsync(new ProjectOpenParams(join(directory.path, "alpha")));
      chatId = (await chats.createAsync(new ChatCreateParams(project.id, null))).id;
      const saved = await new DraftsService(context, new AttachmentStore(directory.path), log).saveAsync(
        new DraftSaveParams(chatId, "Keep me", [DraftsServiceTests.upload("a.txt", "a")], null, null,
          [new AnsweredFlag("f1", "Which branch?"), new AnsweredFlag("f2", "Which price?")]));
      path = DraftsServiceTests.pathOf(saved, 0);
    }
    await using reopened = await TestDatabase.openAsync(directory.path);

    const draft = await new DraftsService(reopened, new AttachmentStore(directory.path), log).readAsync(new ChatIdParams(chatId));

    Assert.areEqual("Keep me", draft?.text);
    Assert.areEqual(1, draft?.revision);
    Assert.areEqual("f1 Which branch?,f2 Which price?", draft?.answeredFlags.map(t => `${t.id} ${t.line}`).join(","));
    Assert.areEqual(path, draft?.attachments[0]?.path);
    Assert.areEqual("a", readFileSync(path, "utf8"));
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async failsForAnUnknownChat(): Promise<void> {
    await using host = await CoreHost.createAsync();

    for (const call of [
      () => host.drafts.saveAsync(new DraftSaveParams("missing", "text")),
      () => host.drafts.readAsync(new ChatIdParams("missing")),
      () => host.drafts.readStateAsync(new DraftReadParams("missing", "main")),
      () => host.drafts.discardAsync(new DraftDiscardParams("missing"))
    ])
      Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(call, ServiceException)).info.name);
    Assert.isFalse(existsSync(join(host.directory.path, "attachments", "draft-files")));
  }

  @TestMethod
  public async failsForAMissingFileAndNamesAFileThatWentMissing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const gone = join(dirname(DraftsServiceTests.pathOf(saved, 0)), "gone.txt");

    const exception = await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed",
      [DraftsServiceTests.upload("b.txt", "b"), new AttachmentInput("gone.txt", "text/plain", null, gone)])), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, exception.info.name);
    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify((await host.drafts.readAsync(new ChatIdParams(chat.id)))?.toJson()));
    Assert.areEqual(1, readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).length);
    rmSync(DraftsServiceTests.pathOf(saved, 0));
    const read = await host.drafts.readAsync(new ChatIdParams(chat.id));
    Assert.areEqual(0, read?.attachments.length);
    Assert.areEqual("a.txt", read?.missing.join(","));
  }

  @TestMethod
  public async leavesTheEarlierDraftWhenAWriteFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    const write = mock.method(fs, "writeFileSync", (): void => {
      throw new Error("Simulated disk write failure");
    });
    syncBuiltinESMExports();
    try {
      await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed",
        [DraftsServiceTests.upload("b.txt", "b"), DraftsServiceTests.upload("c.txt", "c")])), Error);
    }
    finally {
      write.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify((await host.drafts.readAsync(new ChatIdParams(chat.id)))?.toJson()));
    Assert.areEqual(1, readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).length);
  }

  @TestMethod
  public async removesTheNewFilesWhenTheDraftRowFailsToSave(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER failDraftUpdate BEFORE UPDATE ON drafts BEGIN SELECT RAISE(ABORT, 'boom'); END"));

    await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed", [DraftsServiceTests.upload("b.txt", "b")])), Error);

    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify((await host.drafts.readAsync(new ChatIdParams(chat.id)))?.toJson()));
    Assert.areEqual(basename(DraftsServiceTests.pathOf(saved, 0)), readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).join(","));
    const fresh = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER failDraftInsert BEFORE INSERT ON drafts BEGIN SELECT RAISE(ABORT, 'boom'); END"));
    await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(fresh.id, "First", [DraftsServiceTests.upload("c.txt", "c")])), Error);
    Assert.isNull(await host.drafts.readAsync(new ChatIdParams(fresh.id)));
    Assert.isFalse(existsSync(join(host.directory.path, "attachments", "draft-files", fresh.id)));
  }

  @TestMethod
  public async keepsTheEarlierDraftAndItsFilesWhenASaveFailsToCommit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await DraftsServiceTests.failDraftCommitsAsync(host);

    await Assert.throwsAsync(() => host.drafts.saveAsync(new DraftSaveParams(chat.id, "Changed", [DraftsServiceTests.upload("b.txt", "b")])), Error);

    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify((await host.drafts.readAsync(new ChatIdParams(chat.id)))?.toJson()));
    Assert.areEqual(basename(DraftsServiceTests.pathOf(saved, 0)), readdirSync(dirname(DraftsServiceTests.pathOf(saved, 0))).join(","));
  }

  @TestMethod
  public async keepsTheDraftAndItsFilesWhenADiscardFailsToCommit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await DraftsServiceTests.failDraftCommitsAsync(host);

    await Assert.throwsAsync(() => host.drafts.discardAsync(new DraftDiscardParams(chat.id, saved.revision)), Error);

    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify((await host.drafts.readAsync(new ChatIdParams(chat.id)))?.toJson()));
    Assert.areEqual("a", readFileSync(DraftsServiceTests.pathOf(saved, 0), "utf8"));
  }

  @TestMethod
  public async deletingAChatDeletesItsDraft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const saved = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(0, (await host.context.database.connection.queryAsync(new SqlQuery("SELECT chatId FROM drafts"))).length);
    Assert.isFalse(existsSync(dirname(DraftsServiceTests.pathOf(saved, 0))));
  }

  @TestMethod
  public async keepsTheDraftFilesWhenForgettingAProjectRollsBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    await host.drafts.saveAsync(new DraftSaveParams((await host.createChatAsync(project)).id, "Look", [DraftsServiceTests.upload("a.txt", "a")]));
    await host.drafts.saveAsync(new DraftSaveParams((await host.createChatAsync(project)).id, "Look", [DraftsServiceTests.upload("b.txt", "a")]));
    const [first, second] = await host.chats.listAsync(new ChatListParams(project.id));
    Assert.isDefined(first);
    Assert.isDefined(second);
    await host.context.database.connection.executeAsync(new SqlQuery(
      `CREATE TRIGGER failSecondDraft BEFORE DELETE ON drafts WHEN old.chatId = '${second.id}' BEGIN SELECT RAISE(ABORT, 'boom'); END`));

    await Assert.throwsAsync(() => host.projects.forgetAsync(new ProjectIdParams(project.id)), Error);

    for (const chat of [first, second]) {
      const draft = await host.drafts.readAsync(new ChatIdParams(chat.id));
      Assert.areEqual("a", readFileSync(DraftsServiceTests.pathOf(draft, 0), "utf8"));
    }
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TRIGGER failSecondDraft"));
    await host.projects.forgetAsync(new ProjectIdParams(project.id));
    Assert.areEqual(0, readdirSync(join(host.directory.path, "attachments", "draft-files")).length);
  }

  private static async failDraftCommitsAsync(host: CoreHost): Promise<void> {
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("CREATE TABLE commitGuards (id INTEGER PRIMARY KEY)"));
    await connection.executeAsync(new SqlQuery("CREATE TABLE commitGuarded (guardId INTEGER REFERENCES commitGuards (id) DEFERRABLE INITIALLY DEFERRED)"));
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER failDraftCommit AFTER UPDATE ON drafts BEGIN INSERT INTO commitGuarded VALUES (1); END"));
  }

  private static pathOf(draft: Draft | null, index: number): string {
    Assert.isNotNull(draft);
    const attachment = draft.attachments[index];
    Assert.isDefined(attachment);
    return attachment.path;
  }

  private static upload(name: string, text: string): AttachmentInput {
    return new AttachmentInput(name, "text/plain", Buffer.from(text).toString("base64"), null);
  }
}
