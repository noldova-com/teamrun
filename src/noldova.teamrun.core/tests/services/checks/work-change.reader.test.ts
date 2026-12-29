/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { ChangeStatus, CompareOutcome } from "@noldova/checkpoints.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, Skip, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CheckQuestions, FileMarks, Resources, type WorkChange, WorkChangeReader, WorkCheckException, WorkFolder } from "@noldova/teamrun.core";
import {
  DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { CheckpointedFolder } from "../../fixtures/checkpointed-folder.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { GitRepository } from "../../fixtures/git-repository.fixture.js";

const withLetterCase = process.platform === "linux" ? (): void => undefined : Skip("Only Linux keeps two names that differ in case apart by itself.");

@TestClass
export class WorkChangeReaderTests {
  private static readonly now: string = "2026-12-29T10:00:00.000Z";
  private static readonly none: AbortSignal = new AbortController().signal;

  @TestMethod
  public async readsWhatTheRepliesEditedAndNothingElse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "notes.md", "second\n");
    WorkChangeReaderTests.write(work, "src/cart.ts", "++ one\n-- two\n");
    WorkChangeReaderTests.write(work, "other.md", "someone else's\n");

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [
      WorkChangeReaderTests.reply([WorkChangeReaderTests.edited(join(work.folder.path, "notes.md"))]),
        WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("src/cart.ts")])
    ]);

    Assert.areEqual("notes.md update, src/cart.ts add", change.changes.map(t => `${t.path} ${t.kind}`).join(", "));
    Assert.isTrue(change.changes[0]?.diff?.includes("-first\n+second") === true);
    Assert.areEqual("3 1 true 0", `${change.added} ${change.removed} ${change.isComplete} ${change.left.length}`);
    Assert.areEqual("notes.md,src/cart.ts", [...change.marks.keys()].join());
    Assert.areEqual("", (await FileMarks.changedSinceAsync(work.folder.path, change.marks)).join());
    WorkChangeReaderTests.write(work, "src/cart.ts", "three\n");
    Assert.areEqual("src/cart.ts", (await FileMarks.changedSinceAsync(work.folder.path, change.marks)).join());
  }

  @TestMethod
  public async showsALongFileWholeAndNamesTheOnesItDoesntShow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    const files = new Map([
      ["a-long.txt", `${"line\n".repeat(1_000)}last line\n`], ["b-large.txt", "x".repeat(Resources.maximumCheckedFileLength)], ["c-bytes.bin", "\0"],
      ["d-one.txt", "x".repeat(36_000)], ["d-three.txt", "x".repeat(36_000)], ["d-two.txt", "x".repeat(36_000)], ["e-short.txt", "x"]
    ]);
    for (const [name, content] of files)
      WorkChangeReaderTests.write(work, name, content);

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited(...files.keys())])]);

    Assert.isTrue(change.changes[0]?.diff?.endsWith("+last line\n") === true);
    Assert.areEqual("b-large.txt,c-bytes.bin,d-two.txt", change.left.join());
    Assert.areEqual(1_006, change.added);
  }

  @TestMethod
  @TestData(".env", true)
  @TestData("config/prod.env.local", true)
  @TestData(".npmrc", true)
  @TestData("keys/server.PEM", true)
  @TestData("id_ed25519", true)
  @TestData("aws-credentials.json", true)
  @TestData("secrets.yaml", true)
  @TestData(".ssh/config", true)
  @TestData(".docker/config.json", true)
  @TestData("infra/main.tfvars", true)
  @TestData("src/environment.ts", false)
  @TestData("src/credentials.service.ts", false)
  @TestData("src/keys.ts", false)
  public async leavesOutTheTextOfFilesThatUsuallyHoldSecrets(name: string, expected: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, name, "KEY=abc\n");

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited(name)])]);

    Assert.areEqual(name, change.changes.map(t => t.path).join());
    Assert.areEqual(expected ? name : "", change.left.join());
  }

  @TestMethod
  public async showsBothNamesOfAMovedFileButNotTheTextOfOneThatWasASecret(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    WorkChangeReaderTests.write(work, ".env", "KEY=abc\n");
    const checkpoint = await work.captureAsync();
    rmSync(join(work.folder.path, ".env"));
    WorkChangeReaderTests.write(work, "settings.txt", "KEY=abc\n");
    rmSync(join(work.folder.path, "notes.md"));
    WorkChangeReaderTests.write(work, "readme.md", "first\n");

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([
      WorkChangeReaderTests.moved(".env", "settings.txt"), WorkChangeReaderTests.moved("notes.md", "readme.md")
    ])]);

    Assert.areEqual(".env delete,notes.md delete,readme.md add,settings.txt add", change.changes.map(t => `${t.path} ${t.kind}`).toSorted().join());
    Assert.areEqual(".env,settings.txt", change.left.toSorted().join());
    Assert.areEqual("", (await FileMarks.changedSinceAsync(work.folder.path, change.marks)).join());
  }

  @TestMethod
  @TestData(".env")
  @TestData("local.txt")
  public async keepsTheTextOutOfAFileMovedAgainInALaterReply(first: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    new GitRepository(work.folder.path).write(".gitignore", "local.txt\n");
    WorkChangeReaderTests.write(work, first, "KEY=abc\n");
    const checkpoint = await work.captureAsync();
    rmSync(join(work.folder.path, first));
    WorkChangeReaderTests.write(work, "last.txt", "KEY=abc\n");

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [
      WorkChangeReaderTests.reply([WorkChangeReaderTests.moved(first, "middle.txt")]),
        WorkChangeReaderTests.reply([WorkChangeReaderTests.moved("middle.txt", "last.txt")])
    ]);

    Assert.isTrue(change.left.includes("last.txt"));
    const question = CheckQuestions.reading(change, "", "");
    Assert.isTrue(question.includes("\"last.txt\"") && !question.includes("KEY=abc"));
  }

  @TestMethod
  public async refusesWhenGitCantSayWhatItIgnores(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "notes.md", "second\n");
    const edited = [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("notes.md")])];
    const written = [WorkChangeReaderTests.reply([WorkChangeReaderTests.written("notes.md")])];
    const path = process.env["PATH"];
    process.env["PATH"] = host.directory.path;
    try {
      Assert.areEqual("0", String((await WorkChangeReaderTests.readAsync(work, checkpoint, edited)).left.length));
      mkdirSync(join(work.folder.path, ".git"));
      for (const replies of [edited, written])
        Assert.areEqual(Resources.workCheckIgnoresUnread,
          (await Assert.throwsAsync(() => WorkChangeReaderTests.readAsync(work, checkpoint, replies), WorkCheckException)).message);
    }
    finally {
      process.env["PATH"] = path;
    }
  }

  @TestMethod
  @withLetterCase
  public async keepsTwoFilesApartWhoseNamesDifferInCase(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "Cart.ts", "one\n");
    WorkChangeReaderTests.write(work, "cart.ts", "two\n");

    const one = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("Cart.ts")])]);
    const both = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("Cart.ts", "cart.ts")])]);

    Assert.areEqual("Cart.ts", one.changes.map(t => t.path).join());
    Assert.areEqual("Cart.ts,cart.ts", both.changes.map(t => t.path).toSorted().join());
    Assert.areEqual(2, new Set(both.marks.values()).size);
    Assert.areEqual("", (await FileMarks.changedSinceAsync(work.folder.path, both.marks)).join());
  }

  @TestMethod
  public async findsAFileByTheNamesItsFolderTakesForIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    WorkChangeReaderTests.write(work, "Empty/gone.ts", "one\n");
    const checkpoint = await work.captureAsync();
    rmSync(join(work.folder.path, "Empty", "gone.ts"));
    WorkChangeReaderTests.write(work, "notes.md", "second\n");
    const isOneName = existsSync(join(work.folder.path, "NOTES.md"));

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [
      WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("NOTES.md", "Empty/GONE.ts", "notes.md/inside.ts")])
    ]);

    Assert.areEqual(isOneName ? "Empty/gone.ts,notes.md" : "", change.changes.map(t => t.path).toSorted().join());
  }

  @TestMethod
  public async namesFilesElsewhereIgnoredOnesAndWhatCommandsWrote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    new GitRepository(work.folder.path).write(".gitignore", "local.txt\nbuild/\n");
    const checkpoint = await work.captureAsync();
    const outside = join(host.directory.path, "outside.txt");
    writeFileSync(outside, "x");
    for (const name of ["local.txt", "cart.ts", "dist.js", "build/cart.js"])
      WorkChangeReaderTests.write(work, name, "x\n");
    const gone = join(host.directory.path, "gone.txt");

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([
      WorkChangeReaderTests.edited("local.txt", "cart.ts", "undone.txt", outside, gone), WorkChangeReaderTests.written("dist.js"),
        WorkChangeReaderTests.written("cart.ts"), WorkChangeReaderTests.written("build/cart.js")
    ])]);

    Assert.areEqual("cart.ts", change.changes.map(t => t.path).join());
    Assert.areEqual(["local.txt", outside, gone, "dist.js"].join(), change.left.join());
    Assert.areEqual(["cart.ts", "local.txt", outside, gone, "dist.js"].join(), [...change.marks.keys()].join());
    Assert.areEqual("", (await FileMarks.changedSinceAsync(work.folder.path, change.marks)).join());
    WorkChangeReaderTests.write(work, "dist.js", "y\n");
    Assert.areEqual("dist.js", (await FileMarks.changedSinceAsync(work.folder.path, change.marks)).join());
  }

  @TestMethod
  public async findsTheFilesOfAFolderReachedThroughALink(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const link = join(host.directory.path, "link");
    symlinkSync(work.folder.path, link, "junction");
    const folder = new WorkFolder("work", link);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "notes.md", "second\n");

    const change = await new WorkChangeReader(work.checkpoints).readAsync(folder, checkpoint,
      [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited(join(work.folder.path, "notes.md"))])], WorkChangeReaderTests.none);

    Assert.areEqual("notes.md 0", `${change.changes.map(t => t.path).join()} ${change.left.length}`);
    Assert.areEqual("", (await FileMarks.changedSinceAsync(link, change.marks)).join());
  }

  @TestMethod
  public async saysWhenTheReplyDoesntKnowAllItsFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "notes.md", "second\n");
    const partial = new MessageDetail(1, DetailKind.Note, "Incomplete", { [Resources.partialEvidenceField]: true }, WorkChangeReaderTests.now);

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("notes.md"), partial])]);

    Assert.areEqual("notes.md false", `${change.changes.map(t => t.path).join()} ${change.isComplete}`);
  }

  @TestMethod
  public async namesAFileTheCheckpointsCantRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    WorkChangeReaderTests.write(work, "notes.md", "second\n");
    work.service.statuses.set("notes.md", ChangeStatus.Unknown);

    const change = await WorkChangeReaderTests.readAsync(work, checkpoint, [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("notes.md")])]);

    Assert.areEqual("notes.md 0 0", `${change.left.join()} ${change.added} ${change.removed}`);
  }

  @TestMethod
  public async refusesWhenTheCheckpointIsGoneAndStopsWhenItIsTold(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    const replies = [WorkChangeReaderTests.reply([WorkChangeReaderTests.edited("notes.md")])];

    await Assert.throwsAsync(() => new WorkChangeReader(work.checkpoints).readAsync(work.folder, checkpoint, replies,
      AbortSignal.abort(new RangeError("stopped"))), RangeError);
    work.service.compareOutcome = CompareOutcome.CheckpointMissing;
    const error = await Assert.throwsAsync(() => WorkChangeReaderTests.readAsync(work, checkpoint, replies), WorkCheckException);

    Assert.areEqual(Resources.workCheckFilesGone, error.message);
  }

  private static readAsync(work: CheckpointedFolder, checkpoint: string, replies: readonly Message[]): Promise<WorkChange> {
    return new WorkChangeReader(work.checkpoints).readAsync(work.folder, checkpoint, replies, WorkChangeReaderTests.none);
  }

  private static write(work: CheckpointedFolder, name: string, content: string): void {
    const path = join(work.folder.path, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  private static reply(details: readonly MessageDetail[]): Message {
    return new Message("m1", "c1", 1, MessageAuthor.Provider, "m0", MessageStatus.Completed,
      details.map((t, i) => new MessageDetail(i, t.kind, t.text, t.payload, t.createdAt)),
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      WorkChangeReaderTests.now, WorkChangeReaderTests.now, WorkChangeReaderTests.now);
  }

  private static edited(...paths: readonly string[]): MessageDetail {
    return WorkChangeReaderTests.changed(paths.map(t => ({ path: t, kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n" })));
  }

  private static moved(from: string, to: string): MessageDetail {
    return WorkChangeReaderTests.changed([{ path: from, kind: { type: "update", move_path: to }, diff: "" }]);
  }

  private static written(path: string): MessageDetail {
    return WorkChangeReaderTests.changed([{ path, kind: "add", diff: "@@ -0,0 +1 @@\n+x\n", [ProtocolResources.commandOutputField]: true }]);
  }

  private static changed(changes: readonly JsonObject[]): MessageDetail {
    const payload: JsonValue = { changes: [...changes], status: "completed" };
    return new MessageDetail(0, DetailKind.FileChange, "changes", payload, WorkChangeReaderTests.now);
  }
}
