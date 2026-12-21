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
  public async waitsOnlyForRewindsOfTheGivenRootsThenHoldsThemAsTurnsInTheSameStepAndRefusesThemWhereItCantWait(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const site = join(directory.path, "site");
    const other = join(directory.path, "other");
    mkdirSync(site);
    mkdirSync(other);
    const turn = activity.enterTurn(site);
    const beside = await activity.enterTurnsAsync([site, other]);
    activity.requireNoRewind(site);
    const whileHeld = Assert.throws(() => activity.enter(other), ServiceException).message;
    for (const key of [turn, ...beside])
      activity.leave(key);
    const elsewhere = activity.enter(other);
    const inside = activity.enter(join(site, "child"));
    const original = activity.whenReleasedAsync.bind(activity);
    const reached = [1, 2, 3].map(() => Promise.withResolvers<string>());
    let calls = 0;
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      reached[calls]?.resolve(`wait ${String(calls + 1)}`);
      calls += 1;
      return original();
    });
    try {
      const waiting = activity.enterTurnsAsync([site]);
      const ended = waiting.then(() => "ended");
      const refusal = Assert.throws(() => activity.requireNoRewind(site), ServiceException).message;
      activity.leave(elsewhere);
      const afterOther = await Promise.race([reached[1]?.promise, ended]);
      activity.leave(inside);
      const next = activity.enter(site);
      const afterNext = await Promise.race([reached[2]?.promise, ended]);
      activity.leave(next);
      const keys = await waiting;
      const blocked = Assert.throws(() => activity.enter(site), ServiceException).message;
      for (const key of keys)
        activity.leave(key);

      Assert.areEqual("wait 2 wait 3", `${String(afterOther)} ${String(afterNext)}`);
      Assert.areEqual([Resources.formatProjectBusy(ProjectActivity.rootOf(other)), Resources.formatProjectBusy(ProjectActivity.rootOf(site)),
        Resources.formatProjectBusy(ProjectActivity.rootOf(site))].join("\n"), [whileHeld, refusal, blocked].join("\n"));
      activity.requireIdle(directory.path);
    }
    finally {
      waits.mock.restore();
    }
  }

  @TestMethod
  public async refusesToWaitForARewindHeldOnlyForItsLateRestoreAtOnceOrOnceItBecomesSo(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const site = join(directory.path, "site");
    const other = join(directory.path, "other");
    mkdirSync(site);
    mkdirSync(other);
    const refusalOf = (error: unknown): string => error instanceof ServiceException ? error.message : "other";
    const late = activity.enter(site);
    const unheld = activity.enter(other);
    activity.holdForRestore(late);
    const atOnce = await activity.enterTurnsAsync([other, site]).then(() => "held", refusalOf);
    activity.leave(late);
    const rewind = activity.enter(site);
    const waiting = activity.enterTurnsAsync([site]).then(() => "held", refusalOf);
    activity.holdForRestore(rewind);
    const once = await waiting;
    activity.leave(rewind);
    activity.leave(unheld);

    const finishing = Resources.formatRestoreFinishing(ProjectActivity.rootOf(site));
    Assert.areEqual(`${finishing}\n${finishing}`, `${atOnce}\n${once}`);
    activity.requireIdle(directory.path);
  }

  @TestMethod
  public claimsExclusivelyBesideTheCallersOwnTurnsButNotBesideAnothers(): void {
    using directory = new TemporaryDataDirectory();
    const activity = new ProjectActivity();
    const own = activity.enterTurn(join(directory.path, "child"));
    const another = activity.enterTurn(join(directory.path, "child"));
    const refused = Assert.throws(() => activity.enterAll([directory.path], [own]), ServiceException).message;
    activity.leave(another);
    const [held] = activity.enterAll([directory.path], [own]);
    Assert.isDefined(held);
    activity.leave(held);
    activity.leave(own);

    Assert.areEqual(Resources.formatProjectBusy(ProjectActivity.rootOf(directory.path)), refused);
    activity.requireIdle(directory.path);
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
