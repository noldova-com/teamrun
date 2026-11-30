/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import fs, { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, parse, relative, resolve, sep } from "node:path";
import { mock } from "node:test";

import { ServiceException } from "@noldova/teamrun.services";
import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatFolders, Resources } from "@noldova/teamrun.core";
import { ErrorCode } from "@noldova/teamrun.protocol";

import { CodedError } from "../../fixtures/coded-error.fixture.js";
import { GitRepository } from "../../fixtures/git-repository.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const canMakeLinks = (): boolean => {
  using directory = new TemporaryDataDirectory();
  try {
    symlinkSync("target", join(directory.path, "link"), "file");
    return true;
  }
  catch (error) {
    if (Resources.formatFailureReason(error) === "EPERM")
      return false;
    throw error;
  }
};
const windowsOnly = process.platform === "win32" ? (): void => undefined : Skip("Only Windows compares paths without case.");
const makesRelativeLinks = canMakeLinks() ? (): void => undefined : Skip("This account lacks the right to create symbolic links, which a relative link needs on Windows.");

@TestClass
export class ChatFoldersTests {
  @TestMethod
  public makesEachChatsFolderInTheDataFolderWithAGitRootOfItsOwnAndKeepsWhatItHolds(): void {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);

    Assert.isFalse(folders.exists("c1"));
    Assert.areEqual(0, folders.list().length);
    const path = folders.prepare("c1");
    writeFileSync(join(path, "notes.md"), "kept");
    writeFileSync(join(path, ".git", "HEAD"), "ref: refs/heads/other\n");
    folders.prepare("c1");

    Assert.areEqual(join(directory.path, "chats", "c1"), path);
    Assert.areEqual(path, folders.pathOf("c1"));
    Assert.isTrue(folders.exists("c1"));
    Assert.areEqual("c1", folders.list().join(","));
    Assert.areEqual("kept", readFileSync(join(path, "notes.md"), "utf8"));
    Assert.areEqual("ref: refs/heads/other\n", readFileSync(join(path, ".git", "HEAD"), "utf8"));
    Assert.areEqual(Resources.chatGitConfig, readFileSync(join(path, ".git", "config"), "utf8"));
    Assert.isTrue(existsSync(join(path, ".git", "objects")) && existsSync(join(path, ".git", "refs", "heads")));
  }

  @TestMethod
  public makesTheGitRootAgainAfterAHeadWriteCutShort(): void {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const git = join(folders.pathOf("c1"), ".git");
    const full = new CodedError("ENOSPC: no space left on device", "ENOSPC");
    const original = fs.writeFileSync;
    const write = mock.method(fs, "writeFileSync", (...args: Parameters<typeof original>): void => {
      if (!String(args[0]).startsWith(join(git, "HEAD")))
        return original(...args);
      original(args[0], "ref: refs/he");
      throw full;
    });
    syncBuiltinESMExports();
    let thrown: Error;
    try {
      thrown = Assert.throws(() => folders.prepare("c1"), Error);
    }
    finally {
      write.mock.restore();
      syncBuiltinESMExports();
    }

    folders.prepare("c1");

    Assert.isTrue(thrown === full);
    Assert.areEqual(Resources.chatGitHead, readFileSync(join(git, "HEAD"), "utf8"));
    Assert.isFalse(existsSync(join(git, Resources.chatGitHeadDraftFileName)));
  }

  @TestMethod
  public stopsGitsWalkUpAtTheChatsFolderEvenInsideACheckout(): void {
    using directory = new TemporaryDataDirectory();
    const checkout = new GitRepository(join(directory.path, "checkout"));
    const folders = new ChatFolders(join(checkout.path, "data"));
    const path = folders.prepare("c1");
    mkdirSync(join(path, "src"));
    const git = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true });

    const top = (cwd: string): string => resolve(git(cwd, "rev-parse", "--show-toplevel").trim());
    const status = git(path, "status", "--porcelain");

    Assert.areEqual(realpathSync.native(path), realpathSync.native(top(path)));
    Assert.areEqual(realpathSync.native(path), realpathSync.native(top(join(path, "src"))));
    Assert.areEqual(realpathSync.native(checkout.path), realpathSync.native(top(dirname(path))));
    Assert.areEqual("", status);
  }

  @TestMethod
  public async countsTheFilesAtAnyDepthLeavingOutItsGitAndAMissingFolderWithoutHoldingUpOtherWork(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    writeFileSync(join(path, "a.txt"), "a");
    mkdirSync(join(path, "src", "deep"), { recursive: true });
    writeFileSync(join(path, "src", "b.txt"), "b");
    writeFileSync(join(path, "src", "deep", "c.txt"), "c");
    mkdirSync(join(path, "empty"));

    const counting = folders.countFilesAsync("c1");
    let counted = false;
    void counting.then(() => {
      counted = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    Assert.isFalse(counted);

    Assert.areEqual(3, await counting);
    Assert.areEqual(0, await folders.countFilesAsync("c2"));
    folders.prepare("c3");
    Assert.areEqual(0, await folders.countFilesAsync("c3"));
  }

  @TestMethod
  public async copiesEverythingButItsGitIntoTheTargetMergingFoldersTheTargetAlreadyHas(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    writeFileSync(join(path, "a.txt"), "a");
    mkdirSync(join(path, "src", "deep"), { recursive: true });
    writeFileSync(join(path, "src", "deep", "c.txt"), "c");
    const target = join(directory.path, "project");
    mkdirSync(join(target, "src"), { recursive: true });
    writeFileSync(join(target, "src", "kept.txt"), "kept");

    const copies: string[] = [];
    await folders.copyToAsync("c1", target, copies);
    const copied = [readFileSync(join(target, "a.txt"), "utf8"), readFileSync(join(target, "src", "deep", "c.txt"), "utf8")];
    const kept = await ChatFolders.removeCopiesAsync(copies);

    Assert.areEqual("a,c", copied.join(","));
    Assert.areEqual([join(target, "a.txt"), join(target, "src", "deep"), join(target, "src", "deep", "c.txt")].join(","), copies.join(","));
    Assert.areEqual(["src", join("src", "kept.txt")].join(","), readdirSync(target, { recursive: true }).map(String).sort().join(","));
    Assert.areEqual(0, kept.length);
    Assert.isTrue(existsSync(join(path, "a.txt")));
  }

  @TestMethod
  public async refusesTheWholeCopyWhenTheTargetHoldsAPathOfTheSameNameUnlessBothAreFolders(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    writeFileSync(join(path, "a.txt"), "a");
    writeFileSync(join(path, "b.txt"), "b");
    mkdirSync(join(path, "src"));
    writeFileSync(join(path, "src", "c.txt"), "c");
    mkdirSync(join(path, "docs"));
    const target = join(directory.path, "project");
    mkdirSync(join(target, "src"), { recursive: true });
    writeFileSync(join(target, "src", "c.txt"), "theirs");
    writeFileSync(join(target, "docs"), "a file");

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(`docs,${join("src", "c.txt")}`, refused.info.arguments.join(","));
    Assert.areEqual(Resources.formatMoveClash(["docs", join("src", "c.txt")]), refused.info.message);
    Assert.isFalse(existsSync(join(target, "a.txt")) || existsSync(join(target, "b.txt")));
    Assert.areEqual("theirs", readFileSync(join(target, "src", "c.txt"), "utf8"));
  }

  @TestMethod
  public async copiesLinksAsTheyAreSoThatOneToTheChatsOwnFilesStillWorksOnceItsFolderIsGone(): Promise<void> {
    if (process.platform === "win32")
      return;
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    mkdirSync(join(path, "lib"));
    writeFileSync(join(path, "lib", "tool.js"), "tool");
    mkdirSync(join(path, "bin"));
    symlinkSync(join("..", "lib", "tool.js"), join(path, "bin", "tool"), "file");
    const outside = join(directory.path, "outside.txt");
    writeFileSync(outside, "outside");
    symlinkSync(outside, join(path, "outside"), "file");
    const target = join(directory.path, "project");
    mkdirSync(target);

    await folders.copyToAsync("c1", target, []);
    folders.remove("c1");

    Assert.areEqual("tool", readFileSync(join(target, "bin", "tool"), "utf8"));
    Assert.areEqual("outside", readFileSync(join(target, "outside"), "utf8"));
  }

  @TestMethod
  public async refusesTheWholeCopyWhenALinkWouldPointElsewhereOnceMoved(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    mkdirSync(join(path, "lib"));
    writeFileSync(join(path, "lib", "a.txt"), "a");
    symlinkSync(join(path, "lib"), join(path, "absolute"), "junction");
    const links = ["absolute"];
    mkdirSync(join(path, "src"));
    if (process.platform !== "win32") {
      writeFileSync(join(directory.path, "outside.txt"), "outside");
      symlinkSync(join("..", "..", "..", "outside.txt"), join(path, "src", "relative"), "file");
      links.push(join("src", "relative"));
    }
    const target = join(directory.path, "project");
    mkdirSync(target);

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(links.join(","), refused.info.arguments.join(","));
    Assert.areEqual(Resources.formatMoveLinks(links), refused.info.message);
    Assert.areEqual(0, readdirSync(target).length);
  }

  @TestMethod
  public async refusesTheCopyWhenALinkWrittenFromTheRealPathOfALinkedDataFolderPointsIntoTheChatsFolder(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const real = join(directory.path, "real");
    mkdirSync(real);
    const linked = join(directory.path, "linked");
    symlinkSync(real, linked, "junction");
    const folders = new ChatFolders(linked);
    const path = folders.prepare("c1");
    mkdirSync(join(path, "lib"));
    writeFileSync(join(path, "lib", "a.txt"), "a");
    symlinkSync(join(realpathSync.native(real), Resources.chatsDirectoryName, "c1", "lib"), join(path, "absolute"), "junction");
    const target = join(directory.path, "project");
    mkdirSync(target);

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(Resources.formatMoveLinks(["absolute"]), refused.info.message);
    Assert.areEqual(0, readdirSync(target).length);
  }

  @TestMethod
  public async refusesTheCopyWhenAnAbsoluteLinkPointsIntoAFolderOfTheChatThatDoesntExistYet(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    symlinkSync(join(path, "missing", "deeper", "lib"), join(path, "dangling"), "junction");
    const target = join(directory.path, "project");
    mkdirSync(target);

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(Resources.formatMoveLinks(["dangling"]), refused.info.message);
    Assert.areEqual(0, readdirSync(target).length);
  }

  @TestMethod
  @makesRelativeLinks
  public async copiesARelativeLinkThatReachesOutsideOnlyThroughAnotherLinkOfTheChatAsItIs(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    const shared = join(directory.path, "shared");
    mkdirSync(join(shared, "2026"), { recursive: true });
    writeFileSync(join(shared, "2026", "file.csv"), "csv");
    symlinkSync(shared, join(path, "data"), "junction");
    symlinkSync(join("data", "2026", "file.csv"), join(path, "latest"), "file");
    const target = join(directory.path, "project");
    mkdirSync(target);

    await folders.copyToAsync("c1", target, []);

    Assert.areEqual(join("data", "2026", "file.csv"), readlinkSync(join(target, "latest")));
    Assert.areEqual("csv", readFileSync(join(target, "latest"), "utf8"));
  }

  @TestMethod
  public async refusesTheCopyWhenAnAbsoluteLinkNamesThePlaceOfTheChatThatAnotherLinkOfItTakesOutside(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    const shared = join(directory.path, "shared");
    mkdirSync(join(shared, "2026"), { recursive: true });
    symlinkSync(shared, join(path, "data"), "junction");
    symlinkSync(join(path, "data", "2026"), join(path, "absolute"), "junction");
    const target = join(directory.path, "project");
    mkdirSync(target);

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(Resources.formatMoveLinks(["absolute"]), refused.info.message);
    Assert.areEqual(0, readdirSync(target).length);
  }

  @TestMethod
  public async copiesAnAbsoluteLinkWhoseDriveOrShareIsUnreachableAsItIs(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    const share = resolve(sep, "unreachable-share", "data");
    const root = parse(share).root;
    symlinkSync(share, join(path, "share"), "junction");
    const target = join(directory.path, "project");
    mkdirSync(target);
    const absent = (value: unknown): boolean => String(value) === root || String(value).startsWith(join(root, "unreachable-share"));
    const missing = (): Promise<never> => Promise.reject(new CodedError("ENOENT: no such file or directory", "ENOENT"));
    const originals = { access: fs.promises.access, realpath: fs.promises.realpath };
    const mocks = [
      mock.method(fs.promises, "access", (...args: Parameters<typeof originals.access>): Promise<void> => absent(args[0]) ? missing() : originals.access(...args)),
      mock.method(fs.promises, "realpath", (...args: Parameters<typeof originals.realpath>): Promise<string> => absent(args[0]) ? missing() : originals.realpath(...args)),
      mock.method(fs.promises, "cp", (): Promise<void> => Promise.resolve())
    ];
    syncBuiltinESMExports();
    const copies: string[] = [];
    try {
      await folders.copyToAsync("c1", target, copies);
    }
    finally {
      for (const method of mocks)
        method.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual(join(target, "share"), copies.join(","));
  }

  @TestMethod
  @windowsOnly
  public async refusesTheCopyWhenALinkIntoTheChatsFolderNamesItInAnotherCaseOnWindows(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    mkdirSync(join(path, "lib"));
    writeFileSync(join(path, "lib", "a.txt"), "a");
    symlinkSync(join(path, "lib").toUpperCase(), join(path, "absolute"), "junction");
    const target = join(directory.path, "project");
    mkdirSync(target);

    const refused = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, []), ServiceException);

    Assert.areEqual(Resources.formatMoveLinks(["absolute"]), refused.info.message);
  }

  @TestMethod
  public async listsWhatItCopiedBeforeACopyFailsSoRemovingItLeavesTheTargetAsItWasAndTheNextTryCopiesEverything(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    const path = folders.prepare("c1");
    writeFileSync(join(path, "a.txt"), "a");
    mkdirSync(join(path, "src", "deep"), { recursive: true });
    writeFileSync(join(path, "src", "b.txt"), "b");
    writeFileSync(join(path, "src", "deep", "c.txt"), "c");
    const target = join(directory.path, "project");
    mkdirSync(join(target, "src"), { recursive: true });
    writeFileSync(join(target, "src", "kept.txt"), "kept");
    const full = new CodedError("ENOSPC: no space left on device", "ENOSPC");
    const original = fs.promises.cp;
    const copy = mock.method(fs.promises, "cp", (...args: Parameters<typeof original>): Promise<void> =>
      args[1] === join(target, "src", "deep", "c.txt") ? Promise.reject(full) : original(...args));
    syncBuiltinESMExports();
    const copies: string[] = [];
    let thrown: Error;
    try {
      thrown = await Assert.throwsAsync(() => folders.copyToAsync("c1", target, copies), Error);
    }
    finally {
      copy.mock.restore();
      syncBuiltinESMExports();
    }
    const listed = copies.map(t => relative(target, t)).join(",");
    const kept = await ChatFolders.removeCopiesAsync(copies);
    const left = readdirSync(target, { recursive: true }).map(String).sort();

    await folders.copyToAsync("c1", target, []);

    Assert.isTrue(thrown === full);
    Assert.areEqual(["a.txt", join("src", "b.txt"), join("src", "deep")].join(","), listed);
    Assert.areEqual(0, kept.length);
    Assert.areEqual(["src", join("src", "kept.txt")].join(","), left.join(","));
    Assert.areEqual("a", readFileSync(join(target, "a.txt"), "utf8"));
    Assert.areEqual("b", readFileSync(join(target, "src", "b.txt"), "utf8"));
    Assert.areEqual("c", readFileSync(join(target, "src", "deep", "c.txt"), "utf8"));
    Assert.areEqual("kept", readFileSync(join(target, "src", "kept.txt"), "utf8"));
  }

  @TestMethod
  public removesTheFolderWithWhatItHoldsAndNothingWhenItIsMissing(): void {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    writeFileSync(join(folders.prepare("c1"), "a.txt"), "a");

    folders.remove("c1");
    folders.remove("c2");

    Assert.isFalse(existsSync(folders.pathOf("c1")));
    Assert.areEqual(0, folders.list().length);
  }

  @TestMethod
  public listsOnlyTheFoldersUnderChats(): void {
    using directory = new TemporaryDataDirectory();
    const folders = new ChatFolders(directory.path);
    folders.prepare("c1");
    writeFileSync(join(directory.path, "chats", "stray.txt"), "x");

    Assert.areEqual("c1", folders.list().join(","));
  }
}
