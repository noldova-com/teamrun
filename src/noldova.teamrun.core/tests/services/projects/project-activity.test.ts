/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import { ProjectActivity, Resources } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { GitRepository } from "../../fixtures/git-repository.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ProjectActivityTests {
  @TestMethod
  public coordinatesMissingDescendantsAcrossDirectoryAliases(): void {
    using directory = new TemporaryDataDirectory();
    const physical = join(directory.path, "physical");
    const alias = join(directory.path, "alias");
    mkdirSync(physical);
    symlinkSync(physical, alias, "junction");
    const activity = new ProjectActivity();
    const root = activity.enterTurn(physical);
    Assert.throws(() => activity.enter(join(alias, "missing", "child")), ServiceException);
    activity.leave(root);
    const child = activity.enterTurn(join(alias, "missing", "child"));
    Assert.throws(() => activity.enter(physical), ServiceException);
    Assert.throws(() => activity.requireIdle(alias), ServiceException);
    activity.leave(child);
    activity.requireIdle(physical);
  }

  @TestMethod
  public saysARestoreIsStillFinishingWhenOnlyAHeldRewindRefusesATurnAMoveOrARewind(): void {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const root = ProjectActivity.rootOf(directory.path);
    const rewind = activity.enter(directory.path);
    const turn = activity.enterTurn(join(directory.path, "..", "elsewhere"));
    activity.holdForRestore(turn);
    const busy = Assert.throws(() => activity.requireIdle(directory.path), ServiceException).message;
    activity.holdForRestore(rewind);

    const refused = [() => activity.enterTurn(directory.path), () => activity.requireIdle(directory.path), () => activity.enter(directory.path)]
      .map(t => Assert.throws(t, ServiceException).message);

    activity.leave(rewind);
    const again = activity.enter(directory.path);
    const after = Assert.throws(() => activity.requireIdle(directory.path), ServiceException).message;
    activity.leave(again);
    activity.leave(turn);
    Assert.areEqual([Resources.formatProjectBusy(root), ...refused.map(() => Resources.formatRestoreFinishing(root)), Resources.formatProjectBusy(root)].join("\n"),
      [busy, ...refused, after].join("\n"));
  }

  @TestMethod
  public async triesATurnWithoutThrowingAndReleasesItsWaitsWhenARewindEndsOrAtShutdownButNotWhenATurnEnds(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const seen: string[] = [];
    const rewind = activity.enter(directory.path);
    const first = activity.whenReleasedAsync().then(() => seen.push("first"));
    const refused = activity.tryEnterTurn(join(directory.path, "child"));
    const elsewhere = activity.tryEnterTurn(join(directory.path, "..", "elsewhere"));
    Assert.isNotNull(elsewhere);
    activity.leave(elsewhere);
    await Promise.resolve();
    const unreleased = seen.length;
    activity.leave(rewind);
    await first;
    const turn = activity.tryEnterTurn(directory.path);
    Assert.isNotNull(turn);
    const second = activity.whenReleasedAsync().then(() => seen.push("second"));
    activity.releaseWaiting();
    await second;

    Assert.isNull(refused);
    Assert.areEqual(0, unreleased);
    Assert.areEqual("first,second", seen.join());
    Assert.throws(() => activity.enter(directory.path), ServiceException);
  }

  @TestMethod
  public async waitsOnlyForRewindsOfTheGivenRootsAndRefusesThemWhereItCantWait(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const site = join(directory.path, "site");
    const other = join(directory.path, "other");
    mkdirSync(site);
    mkdirSync(other);
    const seen: string[] = [];
    const turn = activity.enterTurn(site);
    await activity.whenNoRewindAsync([site, other]);
    activity.requireNoRewind(site);
    activity.leave(turn);
    const elsewhere = activity.enter(other);
    const inside = activity.enter(join(site, "child"));
    const original = activity.whenReleasedAsync.bind(activity);
    const again = Promise.withResolvers<string>();
    let calls = 0;
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      calls += 1;
      if (calls === 2)
        again.resolve("waits again");
      return original();
    });
    const waiting = activity.whenNoRewindAsync([site]).then(() => seen.push("site"));
    const refusal = Assert.throws(() => activity.requireNoRewind(site), ServiceException).message;
    activity.leave(elsewhere);
    const first = await Promise.race([again.promise, waiting.then(() => "ended")]);
    const whileRewound = seen.length;
    activity.leave(inside);
    await waiting;
    waits.mock.restore();

    Assert.areEqual("waits again 0", `${first} ${whileRewound}`);
    Assert.areEqual("site", seen.join());
    Assert.areEqual(Resources.formatProjectBusy(ProjectActivity.rootOf(site)), refusal);
    activity.requireIdle(directory.path);
  }

  @TestMethod
  public async refusesToWaitForARewindHeldOnlyForItsLateRestoreAtOnceOrOnceItBecomesSo(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const site = join(directory.path, "site");
    const other = join(directory.path, "other");
    mkdirSync(site);
    mkdirSync(other);
    const late = activity.enter(site);
    const unheld = activity.enter(other);
    activity.holdForRestore(late);
    const atOnce = await activity.whenNoRewindAsync([other, site]).then(() => "waited", (error: unknown) => error instanceof ServiceException ? error.message : "other");
    activity.leave(late);
    const rewind = activity.enter(site);
    const waiting = activity.whenNoRewindAsync([site]).then(() => "waited", (error: unknown) => error instanceof ServiceException ? error.message : "other");
    activity.holdForRestore(rewind);
    const once = await waiting;
    activity.leave(rewind);
    activity.leave(unheld);
    await activity.whenNoRewindAsync([site, other]);

    const finishing = Resources.formatRestoreFinishing(ProjectActivity.rootOf(site));
    Assert.areEqual(`${finishing}\n${finishing}`, `${atOnce}\n${once}`);
  }

  @TestMethod
  public permitsConcurrentTurnsAndProtectsTheRootUntilEveryTurnEnds(): void {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const first = activity.enterTurn(directory.path);
    const second = activity.enterTurn(join(directory.path, "child"));
    Assert.areNotEqual(first, second);
    Assert.throws(() => activity.enter(directory.path), ServiceException);
    activity.leave(first);
    activity.leave(first);
    Assert.throws(() => activity.requireIdle(directory.path), ServiceException);
    activity.leave(second);
    activity.requireIdle(directory.path);
    const rewind = activity.enter(directory.path);
    Assert.throws(() => activity.enterTurn(join(directory.path, "child")), ServiceException);
    activity.leave(rewind);
    const next = activity.enterTurn(directory.path);
    activity.leave(next);
    activity.requireIdle(directory.path);
  }

  @TestMethod
  public givesPathsThroughAnAliasOrInOneWorkingTreeOneRoot(): void {
    using directory = new TemporaryDataDirectory();
    const physical = join(directory.path, "physical");
    mkdirSync(physical);
    symlinkSync(physical, join(directory.path, "alias"), "junction");
    const repository = new GitRepository(join(directory.path, "repo"));
    mkdirSync(join(repository.path, "first"));
    Assert.areEqual(JSON.stringify([ProjectActivity.rootOf(physical), ProjectActivity.rootOf(repository.path), false]),
      JSON.stringify([ProjectActivity.rootOf(join(directory.path, "alias")), ProjectActivity.rootOf(join(repository.path, "first", "missing")),
        ProjectActivity.rootOf(physical) === ProjectActivity.rootOf(repository.path)]));
  }

  @TestMethod
  public coordinatesNestedAndOverlappingRootsButAllowsSeparateProjects(): void {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const repository = new GitRepository(join(directory.path, "repo"));
    mkdirSync(join(repository.path, "first"));
    mkdirSync(join(repository.path, "second"));
    const root = activity.enter(join(repository.path, "first"));
    Assert.throws(() => activity.enter(join(repository.path, "second")), ServiceException);
    Assert.throws(() => activity.requireIdle(repository.path), ServiceException);
    const separate = activity.enter(join(directory.path, "separate"));
    Assert.throws(() => activity.enter(directory.path), ServiceException);
    activity.leave(root);
    activity.requireIdle(repository.path);
    activity.leave(separate);
    const parent = activity.enter(directory.path);
    Assert.throws(() => activity.enter(join(directory.path, "missing", "child")), ServiceException);
    activity.leave(parent);
  }

  @TestMethod
  public claimsSeveralRootsAtOnceEvenWhenTheyNestAndNoneWhenOneIsBusy(): void {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    mkdirSync(join(directory.path, "project", "chat"), { recursive: true });
    mkdirSync(join(directory.path, "other"));

    const held = activity.enterAll([join(directory.path, "project"), join(directory.path, "project", "chat")]);
    Assert.throws(() => activity.enterTurn(join(directory.path, "project", "chat")), ServiceException);
    for (const id of held)
      activity.leave(id);
    const turn = activity.enterTurn(join(directory.path, "project"));
    Assert.throws(() => activity.enterAll([join(directory.path, "other"), join(directory.path, "project")]), ServiceException);
    activity.leave(turn);
    activity.requireIdle(join(directory.path, "other"));

    Assert.areEqual(2, held.length);
  }
}
