/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExecFileOptionsWithStringEncoding } from "node:child_process";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DriveList, DriveTargets, KnownDrive, KnownDrives } from "@noldova/teamrun.core";

@TestClass
export class KnownDrivesTests {
  private static readonly untyped: () => Promise<null> = () => Promise.resolve(null);

  @TestMethod
  public async knowsADriveOnceItIsReadAndOnlyWindowsOwnBeforeThat(): Promise<void> {
    const drives = new KnownDrives(() => Promise.resolve(KnownDrivesTests.list({ D: null, Z: "\\\\files\\plans" })), "win32", "c:\\Windows", () => 0,
      KnownDrivesTests.untyped);
    drives.start();

    Assert.areEqual("null|unknown|unknown", KnownDrivesTests.told(drives, "CDZ"));
    await drives.refreshAsync();
    Assert.areEqual("null|null|\\\\files\\plans|unknown", KnownDrivesTests.told(drives, "CDZX"));
  }

  @TestMethod
  public async readsAgainAfterTenSecondsSoADriveMappedMeanwhileIsNoticed(): Promise<void> {
    const lists = [KnownDrivesTests.list({ Z: null }), KnownDrivesTests.list({ Z: "\\\\files\\plans" })];
    let [reads, time] = [0, 0];
    const drives = new KnownDrives(() => Promise.resolve(lists[reads++] ?? new DriveList()), "win32", "C:\\Windows", () => time,
      KnownDrivesTests.untyped);
    drives.start();

    await drives.refreshAsync();
    time = 9_999;
    Assert.areEqual("null", KnownDrivesTests.told(drives, "Z"));
    Assert.areEqual(1, reads);
    time = 10_000;
    Assert.areEqual("null", KnownDrivesTests.told(drives, "Z"));
    await drives.refreshAsync();

    Assert.areEqual("\\\\files\\plans", KnownDrivesTests.told(drives, "Z"));
    Assert.areEqual(2, reads);
  }

  @TestMethod
  public async startsNoSecondReadWhileOneRunsAndForgetsTheDrivesWhenOneFails(): Promise<void> {
    const reads: PromiseWithResolvers<DriveList>[] = [];
    let time = 0;
    const drives = new KnownDrives(() => {
      const read = Promise.withResolvers<DriveList>();
      reads.push(read);
      return read.promise;
    }, "win32", "C:\\Windows", () => time, KnownDrivesTests.untyped);
    drives.start();

    const first = drives.refreshAsync();
    time = 60_000;
    const second = drives.refreshAsync();
    Assert.areEqual(1, reads.length);
    reads[0]?.resolve(KnownDrivesTests.list({ D: null }));
    await Promise.all([first, second]);
    Assert.areEqual("null", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual(2, reads.length);
    const failing = drives.refreshAsync();
    reads[1]?.reject(new Error("refused"));
    await failing;

    Assert.areEqual("null|unknown", KnownDrivesTests.told(drives, "CD"));
  }

  @TestMethod
  public async listsTheDrivesAndAsksForAMissingOnesTypeThroughDriveTargetsByDefault(): Promise<void> {
    const asked: string[] = [];
    const list = mock.method(DriveTargets.prototype, "listAsync", () => {
      asked.push("list");
      return Promise.resolve(KnownDrivesTests.list({ D: null }));
    });
    const kind = mock.method(DriveTargets.prototype, "isLocalAsync", (letter: string) => {
      asked.push(letter);
      return Promise.resolve(true);
    });
    try {
      const drives = new KnownDrives(undefined, "win32", "C:\\Windows");
      drives.start();
      await drives.learnAsync("D");
      await drives.learnAsync("G");

      Assert.areEqual("null|null", KnownDrivesTests.told(drives, "DG"));
      Assert.areEqual("list|G", asked.join("|"));
    }
    finally {
      list.mock.restore();
      kind.mock.restore();
    }
  }

  @TestMethod
  @TestData("list", "mountvol.exe|net.exe|subst.exe")
  @TestData("type", "powershell.exe")
  public async endsTheProgramsItAsksWithByDefaultAsItStops(question: string, programs: string): Promise<void> {
    const signals = new Map<string, AbortSignal | undefined>();
    const asked = Promise.withResolvers<void>();
    const run = mock.method(DriveTargets, "runAsync", (file: string, _: readonly string[], options: ExecFileOptionsWithStringEncoding) => {
      const program = file.slice(file.lastIndexOf("\\") + 1);
      if (question === "type" && program !== programs)
        return Promise.resolve("");
      signals.set(program, options.signal);
      if (signals.size === programs.split("|").length)
        asked.resolve();
      return new Promise<string>((_resolve, reject) => options.signal?.addEventListener("abort", () => reject(new Error("ended")), { once: true }));
    });
    try {
      const drives = new KnownDrives(undefined, "win32", "C:\\Windows");
      drives.start();
      const learning = drives.learnAsync("G");
      await asked.promise;
      const before = [...signals.values()].map(t => t?.aborted);
      drives.stop();

      Assert.areEqual(programs, [...signals.keys()].join("|"));
      Assert.isTrue(before.every(t => t === false));
      Assert.isTrue([...signals.values()].every(t => t?.aborted === true));
      await learning;
    }
    finally {
      run.mock.restore();
    }
  }

  @TestMethod
  @TestData(true, "null", 1)
  @TestData(false, "unknown", 1)
  @TestData(null, "unknown", 2)
  public async asksOnceForTheTypeOfADriveNoListHasAndAgainOnlyWithoutAnAnswer(isLocal: boolean | null, told: string, count: number): Promise<void> {
    const asked: string[] = [];
    let time = 0;
    const drives = new KnownDrives(() => Promise.resolve(KnownDrivesTests.list({ D: null })), "win32", "C:\\Windows", () => time, t => {
      asked.push(t);
      return Object.isNull(isLocal) ? Promise.reject(new Error("refused")) : Promise.resolve(isLocal);
    });
    drives.start();

    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "G"));
    await Promise.all([drives.learnAsync("G"), drives.learnAsync("G"), drives.learnAsync("D")]);
    await drives.learnAsync("G");
    Assert.areEqual("G", asked.join("|"));
    time = 10_000;
    await drives.learnAsync("G");

    Assert.areEqual(told, KnownDrivesTests.told(drives, "G"));
    Assert.areEqual(count, asked.length);
  }

  @TestMethod
  public async takesAListedDriveOverTheTypeItHadBeforeAndForgetsThatType(): Promise<void> {
    const lists = [KnownDrivesTests.list({}), KnownDrivesTests.list({ G: "\\\\files\\plans" }), KnownDrivesTests.list({})];
    const types = [true, false];
    let time = 0;
    const drives = new KnownDrives(() => Promise.resolve(lists.shift() ?? new DriveList()), "win32", "C:\\Windows", () => time,
      () => Promise.resolve(types.shift() ?? null));
    drives.start();
    const told: string[] = [];

    for (const at of [0, 20_000, 40_000]) {
      time = at;
      await drives.learnAsync("G");
      told.push(KnownDrivesTests.told(drives, "G"));
    }

    Assert.areEqual("null|\\\\files\\plans|unknown", told.join("|"));
    Assert.areEqual(0, types.length);
  }

  @TestMethod
  @TestData(["G"], true)
  @TestData([], false)
  public async asksForNoTypeAndForgetsTheOneItHadOnceAListNamesTheDriveWithoutATargetOrAQuestionFailed(unclear: readonly string[], isWhole: boolean): Promise<void> {
    const lists = [new DriveList(new Map(), new Set(unclear), isWhole), KnownDrivesTests.list({}), new DriveList(new Map(), new Set(unclear), isWhole)];
    const asked: string[] = [];
    let time = 0;
    const drives = new KnownDrives(() => Promise.resolve(lists.shift() ?? new DriveList()), "win32", "C:\\Windows", () => time, t => {
      asked.push(t);
      return Promise.resolve(true);
    });
    drives.start();
    const told: string[] = [];

    for (const at of [0, 20_000, 40_000]) {
      time = at;
      await drives.learnAsync("G");
      told.push(`${KnownDrivesTests.told(drives, "G")} ${asked.length}`);
    }

    Assert.areEqual("unknown 0|null 1|unknown 1", told.join("|"));
  }

  @TestMethod
  public async dropsATypeThatComesAfterAListNamedTheDriveWithoutATarget(): Promise<void> {
    const lists = [KnownDrivesTests.list({}), new DriveList(new Map(), new Set(["G"]), true)];
    const type = Promise.withResolvers<boolean>();
    const asked = Promise.withResolvers<void>();
    let time = 0;
    const drives = new KnownDrives(() => Promise.resolve(lists.shift() ?? new DriveList()), "win32", "C:\\Windows", () => time, () => {
      asked.resolve();
      return type.promise;
    });
    drives.start();

    const learning = drives.learnAsync("G");
    await asked.promise;
    time = 10_000;
    await drives.refreshAsync();
    type.resolve(true);
    await learning;

    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "G"));
  }

  @TestMethod
  public async asksNothingUntilItIsStartedAndOnceStoppedEndsTheReadThatRunsAndForgetsTheDrives(): Promise<void> {
    const reads: PromiseWithResolvers<DriveList>[] = [];
    const signals: AbortSignal[] = [];
    const drives = new KnownDrives(stopped => {
      signals.push(stopped);
      const read = Promise.withResolvers<DriveList>();
      reads.push(read);
      return read.promise;
    }, "win32", "C:\\Windows", () => 0, KnownDrivesTests.untyped);

    await drives.learnAsync("D");
    drives.stop();
    Assert.areEqual(0, reads.length);

    drives.start();
    const ended = drives.learnAsync("D");
    drives.start();
    drives.stop();
    Assert.areEqual("true", signals.map(t => t.aborted).join("|"));
    reads[0]?.resolve(KnownDrivesTests.list({ D: null }));
    await ended;
    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual(1, reads.length);

    drives.start();
    const read = drives.refreshAsync();
    reads[1]?.resolve(KnownDrivesTests.list({ D: null }));
    await read;
    Assert.areEqual("null", KnownDrivesTests.told(drives, "D"));
    drives.stop();

    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual("true|true", signals.map(t => t.aborted).join("|"));
  }

  @TestMethod
  public async endsTheQuestionForATypeAsItStopsAndDropsItsAnswer(): Promise<void> {
    const asked = Promise.withResolvers<AbortSignal>();
    const type = Promise.withResolvers<boolean>();
    const drives = new KnownDrives(() => Promise.resolve(KnownDrivesTests.list({})), "win32", "C:\\Windows", () => 0, (_, stopped) => {
      asked.resolve(stopped);
      return type.promise;
    });
    drives.start();

    const learning = drives.learnAsync("G");
    const signal = await asked.promise;
    drives.stop();
    type.resolve(true);
    await learning;

    Assert.isTrue(signal.aborted);
    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "G"));
  }

  @TestMethod
  @TestData("darwin")
  @TestData("linux")
  public async readsNothingOffWindows(platform: string): Promise<void> {
    let reads = 0;
    const drives = new KnownDrives(() => {
      reads++;
      return Promise.resolve(KnownDrivesTests.list({}));
    }, platform, "C:\\Windows", undefined, () => {
      reads++;
      return Promise.resolve(true);
    });
    drives.start();

    await drives.learnAsync("D");

    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual(0, reads);
  }

  private static list(targets: Readonly<Record<string, string | null>>): DriveList {
    return new DriveList(new Map(Object.entries(targets).map(([letter, target]) => [letter, new KnownDrive(target)])), new Set(), true);
  }

  private static told(drives: KnownDrives, letters: string): string {
    return [...letters].map(t => {
      const drive = drives.find(t);
      return Object.isNull(drive) ? "unknown" : String(drive.target);
    }).join("|");
  }
}
