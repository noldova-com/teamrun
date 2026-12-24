/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DriveTargets, KnownDrive, KnownDrives } from "@noldova/teamrun.core";

@TestClass
export class KnownDrivesTests {
  @TestMethod
  public async knowsADriveOnceItIsReadAndOnlyWindowsOwnBeforeThat(): Promise<void> {
    const drives = new KnownDrives(() => Promise.resolve(new Map([["D", new KnownDrive(null)], ["Z", new KnownDrive("\\\\files\\plans")]])), "win32", "c:\\Windows", () => 0);

    Assert.areEqual("null|unknown|unknown", KnownDrivesTests.told(drives, "CDZ"));
    await drives.refreshAsync();
    Assert.areEqual("null|null|\\\\files\\plans|unknown", KnownDrivesTests.told(drives, "CDZX"));
  }

  @TestMethod
  public async readsAgainAfterTenSecondsSoADriveMappedMeanwhileIsNoticed(): Promise<void> {
    const lists = [new Map([["Z", new KnownDrive(null)]]), new Map([["Z", new KnownDrive("\\\\files\\plans")]])];
    let [reads, time] = [0, 0];
    const drives = new KnownDrives(() => Promise.resolve(lists[reads++] ?? new Map<string, KnownDrive>()), "win32", "C:\\Windows", () => time);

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
    const reads: PromiseWithResolvers<ReadonlyMap<string, KnownDrive>>[] = [];
    let time = 0;
    const drives = new KnownDrives(() => {
      const read = Promise.withResolvers<ReadonlyMap<string, KnownDrive>>();
      reads.push(read);
      return read.promise;
    }, "win32", "C:\\Windows", () => time);

    const first = drives.refreshAsync();
    time = 60_000;
    const second = drives.refreshAsync();
    Assert.areEqual(1, reads.length);
    reads[0]?.resolve(new Map([["D", new KnownDrive(null)]]));
    await Promise.all([first, second]);
    Assert.areEqual("null", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual(2, reads.length);
    const failing = drives.refreshAsync();
    reads[1]?.reject(new Error("refused"));
    await failing;

    Assert.areEqual("null|unknown", KnownDrivesTests.told(drives, "CD"));
  }

  @TestMethod
  public async asksTheRealWindowsByDefaultAndKnowsNoOtherDriveWhereThereIsNone(): Promise<void> {
    const drives = new KnownDrives(undefined, "win32", "?:\\Windows");

    await drives.refreshAsync();

    const letter = DriveTargets.systemRootOf(process.env).slice(0, 1).toUpperCase();
    Assert.areEqual(process.platform === "win32" ? "null" : "unknown", KnownDrivesTests.told(drives, letter));
  }

  @TestMethod
  @TestData("darwin")
  @TestData("linux")
  public async readsNothingOffWindows(platform: string): Promise<void> {
    let reads = 0;
    const drives = new KnownDrives(() => {
      reads++;
      return Promise.resolve(new Map<string, KnownDrive>());
    }, platform);

    await drives.refreshAsync();

    Assert.areEqual("unknown", KnownDrivesTests.told(drives, "D"));
    Assert.areEqual(0, reads);
  }

  private static told(drives: KnownDrives, letters: string): string {
    return [...letters].map(t => {
      const drive = drives.find(t);
      return Object.isNull(drive) ? "unknown" : String(drive.target);
    }).join("|");
  }
}
