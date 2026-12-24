/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import { LinkTargets, NetworkMounts, ReachedFolder, ShareWalk } from "@noldova/teamrun.core";

import { LinkRights } from "../../fixtures/link-rights.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const makesFileLinks = LinkRights.canMakeFileLinks() ? (): void => undefined : Skip(LinkRights.missing);

@TestClass
export class LinkTargetsTests {
  @TestMethod
  public async saysThatALinkLeadsToAFolderAlsoThroughAnotherLinkAndNamesThePathTheLinkNames(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    mkdirSync(join(root, "site"));
    symlinkSync(join(root, "site"), join(folder, "straight"), "junction");
    symlinkSync(join(folder, "straight"), join(folder, "through"), "junction");

    Assert.areEqual(`${join(root, "site")}:Folder`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "straight"));
    Assert.areEqual(`${join(folder, "straight")}:Folder`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "through"));
  }

  @TestMethod
  @makesFileLinks
  public async saysThatALinkLeadsToAFileAndResolvesARelativeOneFromItsFolder(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    writeFileSync(join(root, "notes.txt"), "notes");
    symlinkSync(join("..", "notes.txt"), join(folder, "link"), "file");

    Assert.areEqual(`${join(root, "notes.txt")}:File`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "link"));
  }

  @TestMethod
  public async saysThatWhatALinkLedToIsGoneAndThatALoopLeadsNowhereKnown(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    symlinkSync(join(root, "old", "site"), join(folder, "gone"), "junction");
    symlinkSync(join(folder, "second"), join(folder, "first"), "junction");
    symlinkSync(join(folder, "first"), join(folder, "second"), "junction");

    Assert.areEqual(`${join(root, "old", "site")}:Gone`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "gone"));
    Assert.areEqual(`${join(folder, "second")}:Unknown`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "first"));
  }

  @TestMethod
  public async neverAsksANetworkDriveWhetherATargetIsThereAlsoBehindAnotherLink(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    const share = join(root, "share");
    mkdirSync(join(share, "plans"), { recursive: true });
    symlinkSync(share, join(root, "alias"), "junction");
    symlinkSync(join(share, "plans"), join(folder, "straight"), "junction");
    symlinkSync(join(root, "alias", "plans"), join(folder, "through"), "junction");
    const links = LinkTargetsTests.withNetworkDriveAt(share);

    Assert.areEqual(`${join(share, "plans")}:Unknown`, await LinkTargetsTests.findAsync(links, folder, "straight"));
    Assert.areEqual(`${join(root, "alias", "plans")}:Unknown`, await LinkTargetsTests.findAsync(links, folder, "through"));
    Assert.areEqual(`${join(share, "plans")}:Folder`, await LinkTargetsTests.findAsync(new LinkTargets(), folder, "straight"));
  }

  @TestMethod
  public async asksTheNetworkDriveTheFolderItselfIsOn(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    mkdirSync(join(root, "site"));
    symlinkSync(join(root, "site"), join(folder, "link"), "junction");
    const links = new LinkTargets(process.platform, new NetworkMounts("darwin", () => Promise.resolve(`//ada@files/team on ${root} (smbfs, nodev)\n`)));

    Assert.areEqual(`${join(root, "site")}:Folder`, await LinkTargetsTests.findAsync(links, folder, "link"));
  }

  @TestMethod
  public async knowsNothingOfATargetItCantReachAndPassesAnyOtherFailureOn(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    symlinkSync(root, join(folder, "link"), "junction");
    const unread = new LinkTargets("linux", new NetworkMounts("linux", () => Promise.reject(new Error("closed"))));

    Assert.areEqual(`${root}:Unknown`, await LinkTargetsTests.findAsync(unread, folder, "link"));
    Assert.areEqual(`${root}:Unknown`, await LinkTargetsTests.findAsync(
      LinkTargetsTests.failingWith(Object.assign(new Error("denied"), { code: "EACCES", syscall: "lstat" })), folder, "link"));
    await Assert.throwsAsync(() => LinkTargetsTests.failingWith(new Error("broken")).findAsync(folder, "link"), Error);
  }

  @TestMethod
  public async findsNothingForWhatIsNoLinkOrIsGone(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    writeFileSync(join(directory.path, "notes.md"), "notes");

    Assert.isNull(await new LinkTargets().findAsync(directory.path, "notes.md"));
    Assert.isNull(await new LinkTargets().findAsync(directory.path, "gone"));
  }

  @TestMethod
  public async asksAboutEachDriveOnce(): Promise<void> {
    const asked: string[] = [];
    const askAsync = LinkTargets.askingOnce(t => {
      asked.push(t);
      return Promise.resolve(t === "Z" ? "\\\\files\\team" : null);
    });

    Assert.areEqual("\\\\files\\team|\\\\files\\team|", [await askAsync("Z"), await askAsync("Z"), await askAsync("D")].join("|"));
    Assert.areEqual("Z,D", asked.join());
  }

  @TestMethod
  public async asksThisComputerAboutADriveWhichOnlyWindowsCanAnswer(): Promise<void> {
    const askAsync = LinkTargets.askingOnce();

    if (process.platform === "win32")
      Assert.isNull(await askAsync("C"));
    else
      await Assert.throwsAsync(() => askAsync("C"), Error);
  }

  @TestMethod
  public async asksOnWindowsOnlyForATargetThatStaysOnThisComputer(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    symlinkSync(root, join(folder, "link"), "junction");

    const near = LinkTargetsTests.onWindowsReaching(new ReachedFolder(root, true));
    const away = LinkTargetsTests.onWindowsReaching(new ReachedFolder(root, false));

    Assert.areEqual(`${root}:Folder`, await LinkTargetsTests.findAsync(near, folder, "link"));
    Assert.areEqual(`${root}:Unknown`, await LinkTargetsTests.findAsync(away, folder, "link"));
  }

  @TestMethod
  public async followsEveryLinkOfAPathItselfWhereTheSystemListsItsMounts(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = LinkTargetsTests.folderIn(directory);
    const root = dirname(folder);
    const share = join(root, "share");
    mkdirSync(join(share, "plans"), { recursive: true });
    mkdirSync(join(root, "site", "pages"), { recursive: true });
    symlinkSync(join(root, "site"), join(root, "near"), "junction");
    symlinkSync(share, join(root, "far"), "junction");
    symlinkSync(join(root, "near", "pages"), join(folder, "pages"), "junction");
    symlinkSync(join(root, "far", "plans"), join(folder, "plans"), "junction");
    writeFileSync(join(root, "site", "notes.txt"), "notes");
    symlinkSync(join(root, "near", "notes.txt"), join(folder, "notes"), "junction");
    symlinkSync(join(root, "near", "old"), join(folder, "gone"), "junction");
    symlinkSync(join(folder, "second"), join(folder, "first"), "junction");
    symlinkSync(join(folder, "first"), join(folder, "second"), "junction");
    const mounts = new NetworkMounts("darwin");
    mock.method(mounts, "readAsync", () => Promise.resolve([root, share]));
    const links = new LinkTargets("darwin", mounts);

    Assert.areEqual(`${join(root, "near", "pages")}:Folder`, await LinkTargetsTests.findAsync(links, folder, "pages"));
    Assert.areEqual(`${join(root, "near", "notes.txt")}:File`, await LinkTargetsTests.findAsync(links, folder, "notes"));
    Assert.areEqual(`${join(root, "far", "plans")}:Unknown`, await LinkTargetsTests.findAsync(links, folder, "plans"));
    Assert.areEqual(`${join(root, "near", "old")}:Gone`, await LinkTargetsTests.findAsync(links, folder, "gone"));
    Assert.areEqual(`${join(folder, "second")}:Unknown`, await LinkTargetsTests.findAsync(links, folder, "first"));
  }

  private static folderIn(directory: TemporaryDataDirectory): string {
    const folder = join(realpathSync.native(directory.path), "scratch");
    mkdirSync(folder);
    return folder;
  }

  private static async findAsync(links: LinkTargets, folder: string, name: string): Promise<string> {
    const target = await links.findAsync(folder, name);
    return `${target?.path}:${target?.kind}`;
  }

  private static withNetworkDriveAt(folder: string): LinkTargets {
    return new LinkTargets(process.platform, new NetworkMounts("darwin", () => Promise.resolve(`//ada@files/team on ${folder} (smbfs, nodev)\n`)),
      new ShareWalk(t => t.toLowerCase() === folder.toLowerCase() ? Promise.resolve("\\\\files\\team") : ShareWalk.readLinkAsync(t)));
  }

  private static onWindowsReaching(reached: ReachedFolder): LinkTargets {
    const walk = new ShareWalk();
    mock.method(walk, "followAsync", () => Promise.resolve(reached));
    return new LinkTargets("win32", new NetworkMounts(), walk);
  }

  private static failingWith(error: Error): LinkTargets {
    const mounts = new NetworkMounts();
    const walk = new ShareWalk();
    mock.method(mounts, "readAsync", () => Promise.reject(error));
    mock.method(walk, "followAsync", () => Promise.reject(error));
    return new LinkTargets(process.platform, mounts, walk);
  }
}
