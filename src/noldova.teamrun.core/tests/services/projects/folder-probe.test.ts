/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FolderCheckTimings, FolderProbe, FolderState, PictureRead, type ReadProgress, ShareWalk } from "@noldova/teamrun.core";
import { LinkedFile, ShownSize } from "@noldova/teamrun.protocol";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { HeldFolderStat } from "../../fixtures/held-folder-stat.fixture.js";
import { HeldLinkedFileReads } from "../../fixtures/held-linked-file-reads.fixture.js";
import { HeldPictureReads } from "../../fixtures/held-picture-reads.fixture.js";
import { SettableHeldTime } from "../../fixtures/settable-held-time.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class FolderProbeTests {
  private static readonly picture: PictureRead = new PictureRead(true, new ShownSize(2, 3));

  @TestMethod
  public async findsAFolderPresentAndAnythingElseMissing(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = join(directory.path, "folder");
    const file = join(directory.path, "file");
    mkdirSync(folder);
    writeFileSync(file, "not a folder");
    const probe = FolderProbeTests.create(new HeldFolderStat(), new ManualTimer());

    const found = await Promise.all([folder, file, join(directory.path, "gone"), join(file, "inside")].map(t => probe.checkAsync(t)));

    Assert.areEqual([FolderState.Present, FolderState.Missing, FolderState.Missing, FolderState.Missing].join(), found.join());
  }

  @TestMethod
  public async countsAPathItCantReadAsMissingWhateverTheError(): Promise<void> {
    const stat = new HeldFolderStat();
    const probe = FolderProbeTests.create(stat, new ManualTimer());
    const codes = ["ENOENT", "EACCES", "ENOTDIR", "EBUSY"];

    for (const code of codes)
      stat.failNext(code, code);

    const found = await Promise.all(codes.map(t => probe.checkAsync(t)));

    Assert.areEqual(codes.map(() => FolderState.Missing).join(), found.join());
  }

  @TestMethod
  public async findsAFolderUnreachableOnceItsReadPassesTheDeadlineAndWaitsOnThatReadUntilItAnswers(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const stat = new HeldFolderStat();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.create(stat, timer);
    stat.hold(directory.path);

    const first = probe.checkAsync(directory.path);
    timer.advance(1_000);
    Assert.areEqual(FolderState.Unreachable, await first);
    const second = probe.checkAsync(directory.path);
    timer.advance(1_000);
    Assert.areEqual(FolderState.Unreachable, await second);
    Assert.areEqual(1, stat.paths.length);

    stat.release(directory.path, true);

    Assert.areEqual(FolderState.Present, await probe.checkAsync(directory.path));
    Assert.areEqual(FolderState.Present, await probe.checkAsync(directory.path));
    Assert.areEqual(2, stat.paths.length);
  }

  @TestMethod
  public async countsNoTimeInWhichTheRuntimeWasHeldTowardsTheDeadline(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const stat = new HeldFolderStat();
    const timer = new ManualTimer();
    const held = new SettableHeldTime();
    held.heldTime = 5_000;
    const probe = new FolderProbe(stat.statAsync, new FolderCheckTimings(1_000, 500), timer, undefined, undefined, undefined, undefined, held);
    const silent = join(directory.path, "silent");
    stat.hold(directory.path);
    stat.hold(silent);

    const checks = [probe.checkAsync(directory.path), probe.checkAsync(silent)];
    held.heldTime += 900;
    timer.advance(1_000);
    await FolderProbeTests.settle();
    stat.release(directory.path, true);
    const answered = await checks[0];
    timer.advance(899);
    await FolderProbeTests.settle();
    const waiting = timer.pending;
    timer.advance(1);

    Assert.areEqual(FolderState.Present, answered);
    Assert.areEqual(1, waiting);
    Assert.areEqual(FolderState.Unreachable, await checks[1]);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async readsAPathAnewForEachCheckWhileNoReadOfItHasStalled(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const stat = new HeldFolderStat();
    const probe = FolderProbeTests.create(stat, new ManualTimer());
    stat.hold(directory.path);
    const first = probe.checkAsync(directory.path);

    Assert.areEqual(FolderState.Present, await probe.checkAsync(directory.path));

    stat.release(directory.path, false);
    Assert.areEqual(FolderState.Missing, await first);
    Assert.areEqual(2, stat.paths.length);
  }

  @TestMethod
  public async readsAtMostTwoLinkedPathsAtOnceAndTheNextInItsTurn(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const stat = new HeldFolderStat();
    const probe = FolderProbeTests.create(stat, new ManualTimer());
    const first = join(directory.path, "first");
    const second = join(directory.path, "second");
    const third = join(directory.path, "third");
    stat.hold(first);
    stat.hold(second);
    mkdirSync(third);

    const checks = [first, second, third].map(t => probe.checkLinkedAsync(t));
    await FolderProbeTests.settle();
    const started = stat.paths.join();
    stat.release(first, true);
    const turned = await Promise.all([checks[0], checks[2]]);
    stat.release(second, false);

    Assert.areEqual([first, second].join(), started);
    Assert.areEqual([FolderState.Present, FolderState.Present].join(), turned.join());
    Assert.areEqual(FolderState.Missing, await checks[1]);
    Assert.areEqual([first, second, third].join(), stat.paths.join());
  }

  @TestMethod
  public async answersALinkedPathUnreachableWithoutAReadWhileTwoLinkedReadsAreStuckAndReadsAgainOnceOneAnswers(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const stat = new HeldFolderStat();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.create(stat, timer);
    const first = join(directory.path, "first");
    const second = join(directory.path, "second");
    const folder = join(directory.path, "folder");
    stat.hold(first);
    stat.hold(second);
    mkdirSync(folder);

    const late = [first, second, folder].map(t => probe.checkLinkedAsync(t));
    timer.advance(1_000);
    const found = await Promise.all(late);
    const again = probe.checkLinkedAsync(second);
    timer.advance(1_000);
    const stalled = [await again, await probe.checkLinkedAsync(folder)];
    const read = stat.paths.join();
    stat.release(first, true);
    await FolderProbeTests.settle();

    Assert.areEqual([FolderState.Unreachable, FolderState.Unreachable, FolderState.Unreachable].join(), found.join());
    Assert.areEqual([FolderState.Unreachable, FolderState.Unreachable].join(), stalled.join());
    Assert.areEqual([first, second].join(), read);
    Assert.areEqual(FolderState.Present, await probe.checkLinkedAsync(folder));
    Assert.areEqual([first, second, folder].join(), stat.paths.join());
  }

  @TestMethod
  public async readsALinkedPathInItsFolderEntryByEntryWithoutFollowingALinkAndStatsOnlyTheFolderItself(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = join(directory.path, "chat");
    const outside = join(directory.path, "outside");
    mkdirSync(join(root, "a", "b"), { recursive: true });
    mkdirSync(join(outside, "c"), { recursive: true });
    writeFileSync(join(root, "file"), "file");
    symlinkSync(outside, join(root, "link"), "junction");
    const stat = new HeldFolderStat();
    const probe = FolderProbeTests.create(stat, new ManualTimer());
    const paths = [join(root, "a", "b"), join(root, "file"), join(root, "file", "inside"), join(root, "gone"), join(root, "link"), join(root, "link", "c"),
      root];

    const found = await Promise.all(paths.map(t => probe.checkLinkedAsync(t, root)));

    Assert.areEqual([FolderState.Present, ...Array.from({ length: 5 }, () => FolderState.Missing), FolderState.Present].join(), found.join());
    Assert.areEqual(root, stat.paths.join());
  }

  @TestMethod
  public async readsTheFirstSixLinesOfAFileInItsFolderWithItsNameFolderAndTime(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = join(directory.path, "app");
    const file = join(root, "documents", "ARCHITECTURE.md");
    mkdirSync(join(root, "documents"), { recursive: true });
    writeFileSync(file, "\uFEFF# Architecture\r\n\r\nOne\r\nTwo\nThree\nFour\nFive\nSix\n");
    writeFileSync(join(root, "top.txt"), "Top  \n\n");
    const probe = FolderProbeTests.create(new HeldFolderStat(), new ManualTimer());

    const read = await probe.readLinkedFileAsync(file, root);
    const top = await probe.readLinkedFileAsync(join(root, "top.txt"), root);

    const expected = new LinkedFile("ARCHITECTURE.md", "app/documents", "# Architecture\n\nOne\nTwo\nThree\nFour", statSync(file).mtime.toISOString(), file);
    Assert.areEqual(JSON.stringify(expected), JSON.stringify(read));
    Assert.areEqual("app Top", `${top?.folder} ${top?.lines}`);
  }

  @TestMethod
  public async readsNoMoreThanTheFirst4096BytesOfAFile(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const file = join(directory.path, "long.txt");
    writeFileSync(file, `${"a".repeat(5_000)}\nb`);
    const probe = FolderProbeTests.create(new HeldFolderStat(), new ManualTimer());

    const read = await probe.readLinkedFileAsync(file, directory.path);

    Assert.areEqual("a".repeat(4_096), read?.lines);
  }

  @TestMethod
  public async givesNoLinesForAnEmptyBlankOrBinaryFile(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const files = ["empty", "blank", "binary"].map(t => join(directory.path, t));
    writeFileSync(join(directory.path, "empty"), "");
    writeFileSync(join(directory.path, "blank"), " \n\t\n");
    writeFileSync(join(directory.path, "binary"), "PNG\u0000data");
    const probe = FolderProbeTests.create(new HeldFolderStat(), new ManualTimer());

    const read = await Promise.all(files.map(t => probe.readLinkedFileAsync(t, directory.path)));

    Assert.areEqual("empty:null,blank:null,binary:null", read.map(t => `${t?.name}:${t?.lines}`).join());
  }

  @TestMethod
  public async leavesUnreadAFolderAGoneFileOneThroughALinkOrAFileAndTheFolderItself(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = join(directory.path, "chat");
    const outside = join(directory.path, "outside");
    mkdirSync(join(root, "a"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(root, "file"), "file");
    writeFileSync(join(outside, "behind.md"), "behind");
    symlinkSync(outside, join(root, "link"), "junction");
    const probe = FolderProbeTests.create(new HeldFolderStat(), new ManualTimer());
    const paths = [join(root, "a"), join(root, "gone.md"), join(root, "link", "behind.md"), join(root, "link"), join(root, "file", "inside"), root];

    const read = await Promise.all(paths.map(t => probe.readLinkedFileAsync(t, root)));

    Assert.areEqual(paths.map(() => "null").join(), read.map(t => String(t)).join());
  }

  @TestMethod
  public async readsTwoLinkedFilesAtOnceAndTheNextOnItsTurn(): Promise<void> {
    const reads = new HeldLinkedFileReads();
    const probe = FolderProbeTests.createReading(reads, new ManualTimer());
    const file = new LinkedFile("c.md", "app", "C", "2026-12-09T15:30:00.000Z", "/app/c.md");

    const first = probe.readLinkedFileAsync("/app/a.md", "/app");
    const second = probe.readLinkedFileAsync("/app/b.md", "/app");
    const third = probe.readLinkedFileAsync("/app/c.md", "/app");
    await FolderProbeTests.settle();
    const waiting = reads.paths.join();
    reads.release("/app/a.md", null);
    await FolderProbeTests.settle();
    reads.release("/app/c.md", file);
    reads.fail("/app/b.md");

    Assert.areEqual("/app/a.md,/app/b.md", waiting);
    Assert.areEqual(JSON.stringify([null, null, file]), JSON.stringify(await Promise.all([first, second, third])));
  }

  @TestMethod
  public async answersNullAtOnceWhileTwoFileReadsAreStalledAndReadsAgainOnceOneEnds(): Promise<void> {
    const reads = new HeldLinkedFileReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createReading(reads, timer);

    const stalled = [probe.readLinkedFileAsync("/app/a.md", "/app"), probe.readLinkedFileAsync("/app/b.md", "/app")];
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const late = await Promise.all(stalled);
    const refused = await probe.readLinkedFileAsync("/app/c.md", "/app");
    reads.release("/app/a.md", null);
    await FolderProbeTests.settle();
    const again = probe.readLinkedFileAsync("/app/d.md", "/app");
    await FolderProbeTests.settle();
    reads.release("/app/d.md", null);

    Assert.areEqual("null,null,null", [...late, refused].map(t => String(t)).join());
    Assert.areEqual("/app/a.md,/app/b.md,/app/d.md", reads.paths.join());
    Assert.isNull(await again);
  }

  @TestMethod
  public async answersNullAtTheDeadlineForAFileReadWaitingBehindTwoHeldReadsAndPassesOnItsLateTurnUnread(): Promise<void> {
    const reads = new HeldLinkedFileReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createReading(reads, timer);

    const held = [probe.readLinkedFileAsync("/app/a.md", "/app"), probe.readLinkedFileAsync("/app/b.md", "/app")];
    await FolderProbeTests.settle();
    const waiting = probe.readLinkedFileAsync("/app/c.md", "/app");
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const late = await Promise.all([...held, waiting]);
    reads.release("/app/a.md", null);
    await FolderProbeTests.settle();
    const next = probe.readLinkedFileAsync("/app/d.md", "/app");
    await FolderProbeTests.settle();
    reads.release("/app/d.md", null);

    Assert.areEqual("null,null,null", late.map(t => String(t)).join());
    Assert.areEqual("/app/a.md,/app/b.md,/app/d.md", reads.paths.join());
    Assert.isNull(await next);
  }

  @TestMethod
  public async readsOnePictureOfAFolderAtATimeAndAFoldersNextOnceItEnds(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    reads.hold("/app/a.png", "/app/b.png", "/other/c.png");

    const pictures = [probe.readPictureAsync("/app/a.png", "/app", stopping.signal), probe.readPictureAsync("/app/b.png", "/app", stopping.signal),
      probe.readPictureAsync("/other/c.png", "/other", stopping.signal)];
    await FolderProbeTests.settle();
    const first = reads.paths.join();
    reads.release("/app/a.png", FolderProbeTests.picture);
    await FolderProbeTests.settle();
    const then = reads.paths.join();
    reads.release("/app/b.png", PictureRead.missing);
    reads.fail("/other/c.png", new RangeError("broken"));

    await Assert.throwsAsync(() => Promise.all(pictures), RangeError);
    Assert.areEqual("/app/a.png,/other/c.png", first);
    Assert.areEqual("/app/a.png,/other/c.png,/app/b.png", then);
    Assert.areEqual("2x3,false", `${(await pictures[0])?.size?.width}x${(await pictures[0])?.size?.height},${(await pictures[1])?.isFound}`);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async readsNoMorePicturesOfAFolderWhoseReadIsStuckButThoseOfAnotherAndReadsItAgainOnceItAnswers(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    reads.hold("/dead/a.png", "/dead/later.png", "/app/c.png");

    const waiting = [probe.readPictureAsync("/dead/a.png", "/dead", stopping.signal), probe.readPictureAsync("/dead/b.png", "/dead", stopping.signal)];
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const late = await Promise.all(waiting);
    const refused = await probe.readPictureAsync("/dead/c.png", "/dead", stopping.signal);
    const other = probe.readPictureAsync("/app/c.png", "/app", stopping.signal);
    await FolderProbeTests.settle();
    reads.release("/app/c.png", FolderProbeTests.picture);
    const read = await other;
    reads.fail("/dead/a.png", new Error("The drive is gone."));
    await FolderProbeTests.settle();
    const again = probe.readPictureAsync("/dead/later.png", "/dead", stopping.signal);
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const lateAgain = await again;
    reads.release("/dead/later.png", FolderProbeTests.picture);
    await FolderProbeTests.settle();
    reads.hold("/dead/last.png");
    const last = probe.readPictureAsync("/dead/last.png", "/dead", stopping.signal);
    await FolderProbeTests.settle();
    reads.release("/dead/last.png", FolderProbeTests.picture);

    Assert.isTrue([...late, refused, lateAgain].every(t => t === PictureRead.unread));
    Assert.isTrue(read === FolderProbeTests.picture && await last === FolderProbeTests.picture);
    Assert.areEqual("/dead/a.png,/app/c.png,/dead/later.png,/dead/last.png", reads.paths.join());
  }

  @TestMethod
  public async startsNoPictureReadBehindTwoStuckReadsAndEndsAWaitOnceTheRuntimeStops(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    reads.hold("/dead/a.png", "/gone/b.png");

    const held = [probe.readPictureAsync("/dead/a.png", "/dead", stopping.signal), probe.readPictureAsync("/gone/b.png", "/gone", stopping.signal),
      probe.readPictureAsync("/app/c.png", "/app", stopping.signal)];
    await FolderProbeTests.settle();
    stopping.abort();
    const ended = await Promise.all(held);
    const refused = await probe.readPictureAsync("/app/d.png", "/app", new AbortController().signal);

    Assert.isTrue([...ended, refused].every(t => t === PictureRead.unread));
    Assert.areEqual("/dead/a.png,/gone/b.png", reads.paths.join());
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async readsOneWholeFileAtATimeAndKeepsWaitingForOneThatAdvances(): Promise<void> {
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(new HeldPictureReads(), timer);
    const stopping = new AbortController();
    const slow = Promise.withResolvers<Buffer>();
    const progress: ReadProgress[] = [];
    let isNextStarted = false;

    const read = probe.readFileInTurnAsync("/slow", t => {
      progress.push(t);
      return slow.promise;
    }, stopping.signal);
    const next = probe.readFileInTurnAsync("/app", () => {
      isNextStarted = true;
      return Promise.reject(new RangeError("broken"));
    }, stopping.signal);
    for (let step = 0; step < 4; step++) {
      await FolderProbeTests.settle();
      progress[0]?.advance();
      timer.advance(1_000);
    }
    await FolderProbeTests.settle();
    const wasNextStarted = isNextStarted;
    const bytes = Buffer.from("whole");
    slow.resolve(bytes);

    Assert.isTrue(await read === bytes);
    await Assert.throwsAsync(() => next, RangeError);
    Assert.areEqual("false,true", [wasNextStarted, isNextStarted].join());
    Assert.isNull(await probe.readFileInTurnAsync("/app", () => Promise.resolve(null), stopping.signal));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async startsNoReadInAFolderWhoseFileIsStuckNorAnyBehindTwoAndReadsAgainOnceTheyAnswer(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    const [dead, gone] = [Promise.withResolvers<Buffer>(), Promise.withResolvers<Buffer>()];
    const bytes = Buffer.from("whole");
    const started: string[] = [];
    const readAsync = (folder: string, answer: Promise<Buffer>): Promise<Buffer | undefined> => probe.readFileInTurnAsync(folder, () => {
      started.push(folder);
      return answer;
    }, stopping.signal);

    const first = readAsync("/dead", dead.promise);
    const behind = readAsync("/dead", Promise.resolve(bytes));
    const other = readAsync("/app", Promise.resolve(bytes));
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const answers = [await first, await behind, await other];
    const picture = await probe.readPictureAsync("/dead/a.png", "/dead", stopping.signal);
    const second = readAsync("/gone", gone.promise);
    await FolderProbeTests.settle();
    timer.advance(1_000);
    answers.push(await second, await readAsync("/app", Promise.resolve(bytes)));
    dead.resolve(bytes);
    gone.reject(new Error("The drive is gone."));
    await FolderProbeTests.settle();
    answers.push(await readAsync("/dead", Promise.resolve(bytes)), await readAsync("/gone", Promise.resolve(bytes)));

    Assert.areEqual("none,none,whole,none,none,whole,whole", answers.map(t => t?.toString() ?? "none").join());
    Assert.areEqual("/dead,/app,/gone,/dead,/gone", started.join());
    Assert.isTrue(picture === PictureRead.unread);
    Assert.areEqual("", reads.paths.join());
  }

  @TestMethod
  public async readsNoWholeFileOfAFolderWhosePictureIsStuckAndEndsAWaitOnceTheRuntimeStops(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    const bytes = Buffer.from("whole");
    reads.hold("/dead/a.png");
    const picture = probe.readPictureAsync("/dead/a.png", "/dead", stopping.signal);
    await FolderProbeTests.settle();
    timer.advance(1_000);
    await picture;

    const refused = await probe.readFileInTurnAsync("/dead", () => Promise.resolve(bytes), stopping.signal);
    const held = probe.readFileInTurnAsync("/app", () => Promise.withResolvers<Buffer>().promise, stopping.signal);
    const waiting = probe.readFileInTurnAsync("/other", () => Promise.resolve(bytes), stopping.signal);
    await FolderProbeTests.settle();
    stopping.abort();

    Assert.isTrue([refused, await held, await waiting].every(t => Object.isUndefined(t)));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async startsAWholeFileInOneOfTheTwoLinkedTurnsAloneAndGivesUpWaitingForOneAfterTheDeadline(): Promise<void> {
    const reads = new HeldLinkedFileReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createReading(reads, timer);
    const stopping = new AbortController();
    const bytes = Buffer.from("whole");
    const started: string[] = [];
    const readAsync = (folder: string): Promise<Buffer | undefined> => probe.readFileInTurnAsync(folder, () => {
      started.push(folder);
      return Promise.resolve(bytes);
    }, stopping.signal);

    const checks = [probe.readLinkedFileAsync("/app/a.md", "/app"), probe.readLinkedFileAsync("/app/b.md", "/app")];
    const waiting = readAsync("/first");
    await FolderProbeTests.settle();
    const beside = started.join();
    reads.release("/app/a.md", null);
    const read = await waiting;
    checks.push(probe.readLinkedFileAsync("/app/c.md", "/app"));
    timer.advance(500);
    const refused = readAsync("/second");
    await FolderProbeTests.settle();
    timer.advance(1_000);
    const late = await refused;
    reads.release("/app/b.md", null);
    reads.release("/app/c.md", null);
    await Promise.all(checks);
    await FolderProbeTests.settle();
    const after = [await readAsync("/third"), await readAsync("/fourth")];

    Assert.areEqual("", beside);
    Assert.isTrue([read, ...after].every(t => t === bytes) && Object.isUndefined(late));
    Assert.areEqual("/first,/third,/fourth", started.join());
  }

  @TestMethod
  public async startsNoWholeFileOnceItsTurnComesInAFolderThatGotStuckMeanwhile(): Promise<void> {
    const reads = new HeldPictureReads();
    const timer = new ManualTimer();
    const probe = FolderProbeTests.createPictures(reads, timer);
    const stopping = new AbortController();
    const bytes = Buffer.from("whole");
    const started: string[] = [];
    const readAsync = (folder: string): Promise<Buffer | undefined> => probe.readFileInTurnAsync(folder, () => {
      started.push(folder);
      return Promise.resolve(bytes);
    }, stopping.signal);
    reads.hold("/dead/a.png", "/app/b.png");

    const dead = probe.readPictureAsync("/dead/a.png", "/dead", stopping.signal);
    await FolderProbeTests.settle();
    timer.advance(500);
    const other = probe.readPictureAsync("/app/b.png", "/app", stopping.signal);
    const waiting = readAsync("/dead");
    await FolderProbeTests.settle();
    timer.advance(500);
    await dead;
    reads.release("/app/b.png", FolderProbeTests.picture);
    const refused = await waiting;
    const next = await readAsync("/app");

    Assert.isTrue(await other === FolderProbeTests.picture);
    Assert.isTrue(Object.isUndefined(refused) && next === bytes);
    Assert.areEqual("/app", started.join());
  }

  @TestMethod
  public async endsAListingsWaitWithItsChecksOrOnceTheListWaitPasses(): Promise<void> {
    const timer = new ManualTimer();
    const probe = FolderProbeTests.create(new HeldFolderStat(), timer);

    await probe.withinListWaitAsync(Promise.resolve());
    const ended = timer.pending;
    const waiting = probe.withinListWaitAsync(Promise.withResolvers<void>().promise);
    const started = timer.pending;
    timer.advance(500);
    await waiting;

    Assert.areEqual("0,1,0", [ended, started, timer.pending].join());
  }

  @TestMethod
  public async givesUpFollowingAPathThatDoesNotAnswerInTimeAndWaitsOnThatWalkUntilItDoes(): Promise<void> {
    const timer = new ManualTimer();
    const held = Promise.withResolvers<null>();
    const read: string[] = [];
    const walk = new ShareWalk(t => {
      read.push(t);
      return held.promise;
    }, () => Promise.resolve(null));
    const probe = new FolderProbe(new HeldFolderStat().statAsync, new FolderCheckTimings(1_000, 500), timer, undefined, undefined, undefined, walk);

    for (let times = 0; times < 2; times++) {
      const late = probe.followAsync("\\\\files\\team\\plans", ["\\\\files\\team\\site"]);
      timer.advance(1_000);
      Assert.isNull(await late);
    }
    Assert.areEqual(1, read.length);
    held.resolve(null);
    await FolderProbeTests.settle();
    const found = await probe.followAsync("\\\\files\\team\\plans", ["\\\\files\\team\\site"]);

    Assert.isTrue(found?.isNear === true);
    Assert.areEqual(2, read.length);
  }

  private static settle(): Promise<void> {
    return new Promise<void>(resolve => setImmediate(resolve));
  }

  private static createReading(reads: HeldLinkedFileReads, timer: ManualTimer): FolderProbe {
    return new FolderProbe(new HeldFolderStat().statAsync, new FolderCheckTimings(1_000, 500), timer, lstat, t => reads.readAsync(t));
  }

  private static createPictures(reads: HeldPictureReads, timer: ManualTimer): FolderProbe {
    return new FolderProbe(new HeldFolderStat().statAsync, new FolderCheckTimings(1_000, 500), timer, lstat, undefined,
      (path, within) => reads.readAsync(path, within));
  }

  private static create(stat: HeldFolderStat, timer: ManualTimer): FolderProbe {
    return new FolderProbe(stat.statAsync, new FolderCheckTimings(1_000, 500), timer);
  }
}
