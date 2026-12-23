/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { GitPlace, KeptPushLogs, PushLogReader } from "@noldova/teamrun.core";

import { GitRepository } from "../../fixtures/git-repository.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class PushLogReaderTests {
  @TestMethod
  public async readsTheSharedLogOfAPushGitMadeFromAWorktree(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const remote = new GitRepository(join(folder.path, "remote"));
    remote.git("config", "receive.denyCurrentBranch", "ignore");
    const clone = new GitRepository(join(folder.path, "clone"));
    clone.commit();
    clone.git("remote", "add", "origin", remote.path);
    clone.git("push", "-q", "origin", "HEAD:main");
    clone.git("worktree", "add", "-q", "-b", "feature/one", join(folder.path, "tree"));
    const tree = join(folder.path, "tree");
    clone.git("-C", tree, "push", "-q", "origin", "feature/one");
    const commit = clone.git("rev-parse", "feature/one").trim();
    const reader = new PushLogReader();

    const place = await reader.placeOfAsync(join(tree, "missing", "folder"));
    Assert.isNotNull(place);
    const log = await reader.readAsync([place], Date.now() - 60_000);

    Assert.areEqual(tree, place.folder);
    Assert.areEqual(`origin feature/one ${commit}`, log.entries.map(t => `${t.remote} ${t.branch} ${t.commit}`).join());
    Assert.areEqual(0, log.unread.length);
  }

  @TestMethod
  public async staysFreshForItsTimeAndItsNumberOfFilesAndCoversOnlyRepliesThatEndedBeforeIt(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    clone.push("one", "2026-12-15T08:00:00Z");
    clone.push("two", "2026-12-15T08:00:00Z");
    const reader = new PushLogReader();
    await reader.readAsync(await reader.placesUnderAsync(folder.path), 0);

    Assert.areEqual("true,false,true,false", [reader.isFresh(60_000), reader.isFresh(0), reader.isFresh(60_000, 2), reader.isFresh(60_000, 1)].join());
    Assert.areEqual("true,false,false", [reader.covers("2026-01-01T08:00:00.000Z"), reader.covers(new Date(Date.now() + 60_000).toISOString()),
      reader.covers(null)].join());
  }

  @TestMethod
  public async readsOnlyPushesOutsideTheDefaultBranchOfLogsWrittenSince(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    clone.push("main", "2026-12-15T08:00:00Z");
    clone.push("one", "2026-12-15T08:00:00Z");
    clone.push("one", "2026-12-15T08:01:00Z", "bbbbbb", "fetch origin: fast-forward");
    const reader = new PushLogReader();
    const places = await reader.placesUnderAsync(folder.path);

    const read = await reader.readAsync([...places, ...places], 0);
    const later = await reader.readAsync(places, Date.now() + 60_000);

    Assert.areEqual("one", read.entries.map(t => t.branch).join());
    Assert.areEqual(0, later.entries.length);
    Assert.areEqual(1, (await reader.placesUnderAsync(clone.path)).length);
  }

  @TestMethod
  public async seesALogAsItWasWhenItFirstLookedAndLetsTheNextReaderSeeWhatChanged(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    clone.push("one", "2026-12-15T08:00:00Z", "aaaaaa");
    const logs = new KeptPushLogs();
    const first = new PushLogReader(logs);
    const places = await first.placesUnderAsync(clone.path);

    const before = await first.readAsync(places, 0);
    clone.push("one", "2026-12-15T08:01:00Z", "bbbbbb");
    clone.push("two", "2026-12-15T08:01:00Z", "cccccc");
    const same = await first.readAsync(places, 0);
    const next = await new PushLogReader(logs).readAsync(places, 0);

    Assert.areEqual("aaaaaa", before.entries.map(t => t.commit).join());
    Assert.areEqual("aaaaaa", same.entries.map(t => t.commit).join());
    Assert.areEqual("one:aaaaaa,one:bbbbbb,two:cccccc", next.entries.map(t => `${t.branch}:${t.commit}`).sort().join());
  }

  @TestMethod
  public async findsAFolderAndACloneThatCameAfterItLookedAndKeepsOneThatWentAway(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const project = join(folder.path, "project");
    const reader = new PushLogReader();

    const missing = await reader.placesUnderAsync(project);
    new PushedClone(join(project, "app"));
    utimesSync(project, 1_765_785_600, 1_765_785_600);
    const back = await reader.placesUnderAsync(project);
    renameSync(join(project, "app"), join(folder.path, "away"));
    new PushedClone(join(project, "web"));
    utimesSync(project, 1_765_785_660, 1_765_785_660);
    const changed = await reader.placesUnderAsync(project);

    Assert.areEqual(0, missing.length);
    Assert.areEqual("app", back.map(t => basename(t.folder)).join());
    Assert.areEqual("app,web", changed.map(t => basename(t.folder)).sort().join());
    Assert.isNull(await reader.placeOfAsync(join(folder.path, "later")));
    new PushedClone(join(folder.path, "later"));
    Assert.areEqual("later", basename((await reader.placeOfAsync(join(folder.path, "later")))?.folder ?? ""));
  }

  @TestMethod
  public async readsTheLogsOfAnotherCloneThatTookThePlaceOfOneItRead(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const path = join(folder.path, "app");
    new PushedClone(path).push("one", "2026-12-15T08:00:00Z", "aaaaaa");
    const reader = new PushLogReader();
    const places = await reader.placesUnderAsync(path);
    const first = await reader.readAsync(places, 0);

    renameSync(path, join(folder.path, "old"));
    new PushedClone(path).push("two", "2026-12-15T08:00:00Z", "bbbbbb");
    const second = await reader.readAsync(places, 0);

    Assert.areEqual("one:aaaaaa", first.entries.map(t => `${t.branch}:${t.commit}`).join());
    Assert.areEqual("two:bbbbbb", second.entries.map(t => `${t.branch}:${t.commit}`).join());
  }

  @TestMethod
  public async readsTheLogOfARestoredCloneThatLooksJustLikeTheOneItRead(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const path = join(folder.path, "app");
    const log = join(path, ".git", "logs", "refs", "remotes", "origin", "one");
    const logs = new KeptPushLogs();
    const read: string[] = [];

    for (const commit of ["aaaaaa", "bbbbbb"]) {
      new PushedClone(path).push("one", "2026-12-15T08:00:00Z", commit);
      utimesSync(log, 1_765_785_600, 1_765_785_600);
      const reader = new PushLogReader(logs);
      read.push(...(await reader.readAsync(await reader.placesUnderAsync(path), 0)).entries.map(t => t.commit));
      renameSync(path, join(folder.path, commit));
    }

    Assert.areEqual("aaaaaa,bbbbbb", read.join());
  }

  @TestMethod
  @TestData("own")
  @TestData("linked")
  public async findsACheckoutMadeInAChildWhileItsParentWasAwayOnceTheParentIsBackUnchanged(kind: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const [project, parked] = [join(folder.path, "project"), join(folder.path, "parked")];
    const main = new PushedClone(join(folder.path, "main")).path;
    const own = join(main, ".git", "worktrees", "app");
    mkdirSync(own, { recursive: true });
    writeFileSync(join(own, "commondir"), "../..\n");
    mkdirSync(join(project, "app"), { recursive: true });
    utimesSync(project, 1_765_785_600, 1_765_785_600);
    const reader = new PushLogReader();

    const plain = await reader.placesUnderAsync(project);
    renameSync(project, parked);
    const away = await reader.placesUnderAsync(project);
    if (kind === "own")
      new PushedClone(join(parked, "app"));
    else
      writeFileSync(join(parked, "app", ".git"), `gitdir: ${own}\n`);
    utimesSync(parked, 1_765_785_600, 1_765_785_600);
    renameSync(parked, project);
    const back = await reader.placesUnderAsync(project);

    Assert.areEqual("0 0", [plain, away].map(t => t.length).join(" "));
    Assert.areEqual(kind === "own" ? join(project, "app", ".git") : join(main, ".git"), back.map(t => t.gitFolder).join());
  }

  @TestMethod
  @TestData("linked", "linked")
  @TestData("linked", "own")
  @TestData("own", "linked")
  @TestData("none", "own")
  @TestData("none", "linked")
  public async findsTheCheckoutThatTookThePlaceOfTheOneAFolderWasIn(before: string, after: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const outer = new PushedClone(join(folder.path, "outer"));
    const [first, second] = ["first", "second"].map(t => new PushedClone(join(folder.path, t)).path);
    const tree = join(outer.path, "tree");
    const inner = join(tree, "inner");
    const own = join(tree, ".git");
    const checkOut = (kind: string, target: string | undefined): void => {
      if (kind === "own")
        new PushedClone(tree);
      if (kind === "linked")
        writeFileSync(own, `gitdir: ${join(String(target), ".git", "worktrees", "tree")}\n`);
    };
    for (const target of [first, second]) {
      mkdirSync(join(String(target), ".git", "worktrees", "tree"), { recursive: true });
      writeFileSync(join(String(target), ".git", "worktrees", "tree", "commondir"), "../..\n");
    }
    mkdirSync(inner, { recursive: true });
    checkOut(before, first);
    const reader = new PushLogReader();
    const look = async (): Promise<string> => {
      const lookups = [[await reader.placeOfAsync(inner)], await reader.placesUnderAsync(tree), (await reader.placesUnderAsync(outer.path)).slice(1)];
      return lookups.map(t => t.map(u => String(u?.gitFolder)).join()).join("|");
    };
    const outerGit = join(outer.path, ".git");
    const foundAs = (kind: string, target: string | undefined): string => {
      const gitFolder = kind === "own" ? own : join(String(target), ".git");
      return kind === "none" ? `${outerGit}|${outerGit}|` : [gitFolder, gitFolder, gitFolder].join("|");
    };

    const found = await look();
    if (before !== "none")
      renameSync(own, join(folder.path, "replaced"));
    const gone = await look();
    checkOut(after, second);

    Assert.areEqual([foundAs(before, first), foundAs(before, first), foundAs(after, second)].join(" "), [found, gone, await look()].join(" "));
  }

  @TestMethod
  public async listsAClonesLogsAgainWhenOneItKeptTheNameOfWasPruned(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    clone.push("one", "2026-12-15T08:00:00Z", "aaaaaa");
    clone.push("two", "2026-12-15T08:00:00Z", "bbbbbb");
    const reader = new PushLogReader(new KeptPushLogs(1));
    const places = await reader.placesUnderAsync(clone.path);
    const first = await reader.readAsync(places, 0);

    unlinkSync(join(clone.path, ".git", "logs", "refs", "remotes", "origin", "one"));
    const pruned = await reader.readAsync(places, 0);

    Assert.areEqual("one:aaaaaa,two:bbbbbb", first.entries.map(t => `${t.branch}:${t.commit}`).sort().join());
    Assert.areEqual("two:bbbbbb", pruned.entries.map(t => `${t.branch}:${t.commit}`).join());
    Assert.areEqual(0, pruned.unread.length);
    Assert.isTrue(reader.isFresh(60_000, 1));
  }

  @TestMethod
  public async findsTheCheckoutAFolderIsInWithThoseInsideIt(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const outer = new PushedClone(join(folder.path, "outer"));
    new PushedClone(join(outer.path, "packages", "inner"));
    mkdirSync(join(outer.path, "packages", "broken"), { recursive: true });
    writeFileSync(join(outer.path, "packages", "broken", ".git"), "nothing");
    mkdirSync(join(outer.path, "packages", "linked"), { recursive: true });
    writeFileSync(join(outer.path, "packages", "linked", ".git"), "gitdir: ../../.git/modules/linked\n");
    const reader = new PushLogReader();

    const places = await reader.placesUnderAsync(join(outer.path, "packages"));

    Assert.areEqual([outer.path, join(outer.path, "packages", "inner"), join(outer.path, "packages", "linked")].join(), places.map(t => t.folder).sort().join());
    Assert.areEqual(join(outer.path, ".git", "modules", "linked"), places.find(t => t.folder.endsWith("linked"))?.gitFolder);
  }

  @TestMethod
  public async namesACloneWhoseLogIsNoFolderAndOneWithNoLogAtAll(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    const bare = new PushedClone(join(folder.path, "bare"));
    clone.push("one", "2026-12-15T08:00:00Z");
    const other = new PushedClone(join(folder.path, "other"));
    other.push("one", "2026-12-15T08:00:00Z");
    mkdirSync(join(other.path, ".git", "refs", "remotes", "fork", "HEAD"), { recursive: true });
    mkdirSync(join(other.path, ".git", "logs", "refs", "remotes", "fork"), { recursive: true });
    const reader = new PushLogReader();

    const log = await reader.readAsync(await reader.placesUnderAsync(folder.path), 0);

    Assert.areEqual(other.path, log.unread.join());
    Assert.isTrue(log.entries.some(t => t.folder === clone.path));
    Assert.isFalse(log.entries.some(t => t.folder === bare.path));
  }

  @TestMethod
  public async leavesTheDefaultBranchOutWhenTheCloneDoesNotKnowTheRemotes(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const usual = new PushedClone(join(folder.path, "usual"));
    const other = new PushedClone(join(folder.path, "other"));
    for (const clone of [usual, other])
      clone.forgetDefaultBranch("commit (initial): Start");
    usual.push("feature", "2026-12-15T08:00:00Z");
    usual.push("main", "2026-12-15T08:01:00Z");
    other.push("fetched", "2026-12-15T08:00:30Z", "bbbbbb", "fetch origin: storing head");
    other.push("later", "2026-12-15T08:01:00Z");
    other.push("trunk", "2026-12-15T08:00:00Z");
    other.push("trunk", "2026-12-15T08:02:00Z");
    const reader = new PushLogReader();

    const log = await reader.readAsync(await reader.placesUnderAsync(folder.path), 0);

    Assert.areEqual("other:later,usual:feature", log.entries.map(t => `${basename(t.folder)}:${t.branch}`).sort().join());
  }

  @TestMethod
  public async leavesNoBranchOutWhenItCannotTellTheDefaultOne(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const [both, tied, cloned, fetched, cut] = ["both", "tied", "cloned", "fetched", "cut"].map(t => new PushedClone(join(folder.path, t)));
    for (const clone of [both, tied, fetched, cut])
      clone?.forgetDefaultBranch("commit (initial): Start");
    cloned?.forgetDefaultBranch("clone: from github.com:noldova-com/cloned");
    both?.push("master", "2026-12-15T08:00:00Z");
    both?.push("main", "2026-12-15T08:01:00Z");
    for (const name of ["feature", "trunk"])
      tied?.push(name, "2026-12-15T08:00:00Z");
    cloned?.push("only", "2026-12-15T08:00:00Z");
    fetched?.push("develop", "2026-12-15T07:59:00Z", "bbbbbb", "fetch origin: storing head");
    fetched?.push("only", "2026-12-15T08:00:00Z");
    cut?.cutLog("old", "2026-12-15T07:00:00Z");
    cut?.push("new", "2026-12-15T08:00:00Z");
    const reader = new PushLogReader();

    const log = await reader.readAsync(await reader.placesUnderAsync(folder.path), 0);

    Assert.areEqual("both:main,both:master,cloned:only,cut:new,cut:old,fetched:only,tied:feature,tied:trunk",
      log.entries.map(t => `${basename(t.folder)}:${t.branch}`).sort().join());
  }

  @TestMethod
  public async passesOverAChildWhoseGitEntryIsNoFileOrFolder(): Promise<void> {
    if (process.platform === "win32")
      return;
    using folder = new TemporaryDataDirectory();
    const clone = new PushedClone(join(folder.path, "app"));
    const pipe = join(folder.path, "pipe");
    execFileSync("mkfifo", [pipe]);
    for (const name of ["linked", "common", "loop"])
      mkdirSync(join(folder.path, name));
    symlinkSync(pipe, join(folder.path, "linked", ".git"));
    symlinkSync(join(folder.path, "loop", ".git"), join(folder.path, "loop", ".git"));
    writeFileSync(join(folder.path, "common", ".git"), "gitdir: own\n");
    mkdirSync(join(folder.path, "common", "own"));
    symlinkSync(pipe, join(folder.path, "common", "own", "commondir"));

    const places = await new PushLogReader().placesUnderAsync(folder.path);

    Assert.areEqual(clone.path, places.map(t => t.folder).join());
  }

  @TestMethod
  public async letsAFaultThatIsNotTheFileSystemsThrough(): Promise<void> {
    const error = await Assert.throwsAsync(() => new PushLogReader().readAsync([new GitPlace("app", "app\0")], 0), TypeError);

    Assert.isTrue(error.message.includes("null bytes"), error.message);
    await Assert.throwsAsync(() => new PushLogReader().placesUnderAsync("app\0"), TypeError);
    await Assert.throwsAsync(() => new PushLogReader().placeOfAsync("app\0"), TypeError);
  }
}
