/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DriveTargets, type ReachedFolder, ShareWalk } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ShareWalkTests {
  private static readonly links: ReadonlyMap<string, string> = new Map([
    ["C:\\links\\far", "\\\\far\\share\\plans"],
    ["C:\\links\\device", "\\\\?\\UNC\\far\\share\\plans"],
    ["C:\\links\\near", "..\\work"],
    ["C:\\links\\chain", "near\\deep"],
    ["C:\\links\\drive", "Z:\\plans"],
    ["C:\\links\\loop", "C:\\links\\loop"],
    ["C:\\work\\deep", "\\\\far\\share\\deep"],
    ["\\\\files\\team\\site\\old", "\\\\FAR\\share\\old"],
    ["\\\\files\\team\\site\\same", "\\\\Files\\Team\\other"]
  ]);
  private static readonly drives: ReadonlyMap<string, string> = new Map([
    ["Z", "\\\\far\\share"], ["T", "\\\\files\\team"], ["S", "C:\\links"]
  ]);

  @TestMethod
  @TestData("C:\\plain\\a", true, "C:\\plain\\a")
  @TestData("C:\\links\\near\\a", true, "C:\\work\\a")
  @TestData("C:\\links\\far\\a", false, "\\\\far\\share\\plans\\a")
  @TestData("C:\\links\\device", false, "\\\\?\\UNC\\far\\share\\plans")
  @TestData("C:\\links\\chain\\a", false, "\\\\far\\share\\deep\\a")
  @TestData("C:\\links\\drive", false, "\\\\far\\share\\plans")
  @TestData("C:\\links\\loop", false, "C:\\links\\loop")
  @TestData("\\\\files\\team\\site\\old\\a", false, "\\\\FAR\\share\\old\\a")
  @TestData("\\\\files\\team\\site\\same", true, "\\\\Files\\Team\\other")
  @TestData("\\\\far\\share\\plans", false, "\\\\far\\share\\plans")
  @TestData("z:\\plans\\a", false, "\\\\far\\share\\plans\\a")
  @TestData("\\\\?\\Z:\\plans", false, "\\\\far\\share\\plans")
  @TestData("T:\\plans", true, "\\\\files\\team\\plans")
  @TestData("S:\\far", false, "\\\\far\\share\\plans")
  @TestData("D:\\plans", true, "D:\\plans")
  public async followsLinksAndDrivesUpToTheFirstOneThatLeadsToAnotherShareAndNeverReadsBeyondIt(path: string, isNear: boolean, reached: string): Promise<void> {
    const read: string[] = [];

    const found = await ShareWalkTests.walk(read).followAsync(path, ["C:\\repo", "\\\\files\\team\\site"]);

    ShareWalkTests.isReached(found, reached, isNear);
    Assert.isFalse(read.some(t => /far/iu.test(t.slice(0, 6))));
  }

  @TestMethod
  public async trustsTheFolderThatHoldsAPathAndTheDriveAFolderIsOnWithoutAskingAboutThem(): Promise<void> {
    const read: string[] = [];
    const asked: string[] = [];
    const walk = ShareWalkTests.walk(read, asked);

    ShareWalkTests.isReached(await walk.followAsync("Z:\\work\\a\\b", ["Z:\\work"]), "Z:\\work\\a\\b", true);
    ShareWalkTests.isReached(await walk.followAsync("Z:\\other", ["Z:\\work"]), "Z:\\other", true);
    ShareWalkTests.isReached(await walk.followAsync("C:\\repo", ["Z:\\work", "C:\\repo"]), "C:\\repo", true);

    Assert.areEqual("Z:\\work\\a|Z:\\work\\a\\b|Z:\\other", read.join("|"));
    Assert.areEqual(0, asked.length);
  }

  @TestMethod
  public async countsAPathAsElsewhereWhenALinkOrADriveOnTheWayCannotBeRead(): Promise<void> {
    const links = new ShareWalk(() => Promise.reject(new Error("EACCES")), () => Promise.resolve(null));
    const drives = new ShareWalk(() => Promise.resolve(null), () => Promise.reject(new Error("net use")));

    ShareWalkTests.isReached(await links.followAsync("C:\\plain\\a", []), "C:\\plain\\a", false);
    ShareWalkTests.isReached(await drives.followAsync("Z:\\plans", []), "Z:\\plans", false);
  }

  @TestMethod
  public async looksAtNothingForAPathWithANullCharacterWhichNoLookAccepts(): Promise<void> {
    const read: string[] = [];

    ShareWalkTests.isReached(await ShareWalkTests.walk(read).followAsync("C:\\plain\0a", []), "C:\\plain\0a", true);

    Assert.areEqual(0, read.length);
  }

  @TestMethod
  public async readsRealLinksFromTheDiskAndAsksWindowsAboutARealDrive(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const target = join(directory.path, "target");
    const link = join(directory.path, "link");
    mkdirSync(target);
    symlinkSync(target, link, "junction");

    Assert.isTrue((await ShareWalk.readLinkAsync(link))?.includes("target") === true);
    Assert.isNull(await ShareWalk.readLinkAsync(target));
    Assert.isNull(await ShareWalk.readLinkAsync(join(directory.path, "gone")));
    await Assert.throwsAsync(() => ShareWalk.readLinkAsync("a\0b"), Error);
    const patient = new ShareWalk(undefined, t => new DriveTargets(undefined, undefined, 30_000).findAsync(t));
    ShareWalkTests.isReached(await patient.followAsync("C:\\no-such-folder-here\\a", []), "C:\\no-such-folder-here\\a", process.platform === "win32");
    Assert.areEqual("C:\\no-such-folder-here\\a", (await new ShareWalk().followAsync("C:\\no-such-folder-here\\a", [])).path);
  }

  private static walk(read: string[], asked: string[] = []): ShareWalk {
    return new ShareWalk(t => {
      read.push(t);
      return Promise.resolve(ShareWalkTests.links.get(t) ?? null);
    }, t => {
      asked.push(t);
      return Promise.resolve(ShareWalkTests.drives.get(t) ?? null);
    });
  }

  private static isReached(found: ReachedFolder, path: string, isNear: boolean): void {
    Assert.areEqual(JSON.stringify([path, isNear]), JSON.stringify([found.path, found.isNear]));
  }
}
