/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TurnMemory } from "@noldova/teamrun.core";
import { ClaudeMemoryFolder, ConfigurationUnreadableException, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeMemoryFolderTests {
  @TestMethod
  public namesAProjectAsClaudeCodeDoesAndEndsALongNameWithAHashOfItsPath(): void {
    const long = `/${"a".repeat(250)}`;

    const name = ClaudeMemoryFolder.nameOf(long);

    Assert.areEqual("-Users-me-my-repo", ClaudeMemoryFolder.nameOf("/Users/me/my.repo"));
    Assert.areEqual("C--work-x-y", ClaudeMemoryFolder.nameOf("C:\\work\\x_y"));
    Assert.areEqual(`-${"a".repeat(199)}-`, name.slice(0, 201));
    Assert.isTrue(/^[0-9a-z]+$/.test(name.slice(201)), name);
    Assert.areEqual(name, ClaudeMemoryFolder.nameOf(long));
    Assert.areNotEqual(name, ClaudeMemoryFolder.nameOf(`${long}b`));
  }

  @TestMethod
  public async keepsAWorktreesMemoryUnderItsMainRepositoryInTheTeammatesFolderWithEveryOtherPlacesMemoryMergedIn(): Promise<void> {
    using directory = new TemporaryDirectory();
    const main = directory.resolve("repo");
    const worktree = directory.resolve("wt");
    ClaudeMemoryFolderTests.write(join(main, ".git", "worktrees", "wt", "commondir"), "../..\n");
    ClaudeMemoryFolderTests.write(join(worktree, ".git"), `gitdir: ${join(main, ".git", "worktrees", "wt")}\n`);
    ClaudeMemoryFolderTests.write(join(main, ".git", "worktrees", "wt", "gitdir"), `${join(worktree, ".git")}\n`);
    const name = ClaudeMemoryFolder.nameOf(realpathSync(main));
    const [profile, usual, own] = [directory.resolve("profiles", "work"), directory.resolve("usual"), directory.resolve("data", "memory", "t1")];
    ClaudeMemoryFolderTests.write(join(profile, "projects", name, "memory", "MEMORY.md"), "- [Tabs](tabs.md)\n");
    ClaudeMemoryFolderTests.write(join(usual, "projects", name, "memory", "notes.md"), "notes");

    const folder = await ClaudeMemoryFolder.placeAsync(new TurnMemory(own, true, [profile]), worktree, usual, directory.resolve("home"));

    Assert.areEqual(join(own, "projects", name, "memory"), folder);
    Assert.areEqual(JSON.stringify(["- [Tabs](tabs.md)\n", "notes", folder]), JSON.stringify([readFileSync(join(folder, "MEMORY.md"), "utf8"),
      readFileSync(join(folder, "notes.md"), "utf8"), readFileSync(join(own, "records", name), "utf8")]));
    Assert.isTrue(existsSync(join(profile, "projects", name, "memory", "MEMORY.md")));
  }

  @TestMethod
  public async keepsAFoldersMemoryUnderItsOwnNameUnlessTheRepositoryItPointsAtListsItAsAWorktree(): Promise<void> {
    using directory = new TemporaryDirectory();
    const [main, listed, unlisted] = [directory.resolve("repo"), directory.resolve("listed"), directory.resolve("unlisted")];
    const [usual, own, home] = [directory.resolve("usual"), directory.resolve("own"), directory.resolve("home")];
    const gitFolder = join(main, ".git", "worktrees", "wt");
    ClaudeMemoryFolderTests.write(join(gitFolder, "commondir"), "../..\n");
    for (const folder of [listed, unlisted])
      ClaudeMemoryFolderTests.write(join(folder, ".git"), `gitdir: ${gitFolder}\n`);
    ClaudeMemoryFolderTests.write(join(gitFolder, "gitdir"), `${join(listed, ".git")}\n`);
    ClaudeMemoryFolderTests.write(join(usual, "projects", ClaudeMemoryFolder.nameOf(realpathSync(main)), "memory", "MEMORY.md"), "- [Tabs](tabs.md)\n");

    const shared = await ClaudeMemoryFolder.placeAsync(new TurnMemory(own, true, []), listed, usual, home);
    const apart = await ClaudeMemoryFolder.placeAsync(new TurnMemory(own, true, []), unlisted, usual, home);

    const placeOf = (root: string): string => join(own, "projects", ClaudeMemoryFolder.nameOf(realpathSync(root)), "memory");
    Assert.areEqual(JSON.stringify([placeOf(main), placeOf(unlisted)]), JSON.stringify([shared, apart]));
    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify([shared, apart].map(t => existsSync(join(t, "MEMORY.md")))));
  }

  @TestMethod
  public async mergesOnlyWhenTheTeammatesMemoryGoesToAnotherPlaceThanItsLastTurnsAndMakesTheFolderEitherWay(): Promise<void> {
    using directory = new TemporaryDirectory();
    const work = directory.resolve("work");
    mkdirSync(work);
    const name = ClaudeMemoryFolder.nameOf(realpathSync(work));
    const [profile, usual, own, home] = [directory.resolve("profile"), directory.resolve("usual"), directory.resolve("own"), directory.resolve("home")];
    const index = (root: string): string => join(root, "projects", name, "memory", "MEMORY.md");
    const place = (follows: boolean): Promise<string> => ClaudeMemoryFolder.placeAsync(new TurnMemory(own, follows, [profile, usual]), work, usual, home);

    const empty = await place(true);
    ClaudeMemoryFolderTests.write(index(profile), "- [Tabs](tabs.md)\n", new Date("2026-12-01T10:00:00.000Z"));
    await place(true);
    const kept = existsSync(index(own));
    ClaudeMemoryFolderTests.write(index(own), "- [Paths](paths.md)\n", new Date("2026-12-05T10:00:00.000Z"));
    const shared = await place(false);
    const inUsual = readFileSync(index(usual), "utf8");
    ClaudeMemoryFolderTests.write(index(usual), `${inUsual}- [Waits](waits.md)\n`);
    await place(true);

    Assert.isTrue(existsSync(empty));
    Assert.isFalse(kept);
    Assert.areEqual(join(usual, "projects", name, "memory"), shared);
    Assert.areEqual("- [Paths](paths.md)\n- [Tabs](tabs.md)\n", inUsual);
    Assert.areEqual("- [Paths](paths.md)\n- [Tabs](tabs.md)\n- [Waits](waits.md)\n", readFileSync(index(own), "utf8"));
  }

  @TestMethod
  public async copiesIntoOnePlaceOneAtATimeSoOverlappingTurnsOfTeammatesSharingItKeepEveryLine(): Promise<void> {
    using directory = new TemporaryDirectory();
    const work = directory.resolve("work");
    mkdirSync(work);
    const name = ClaudeMemoryFolder.nameOf(realpathSync(work));
    const [first, second, usual, home] = [directory.resolve("first"), directory.resolve("second"), directory.resolve("usual"), directory.resolve("home")];
    const lines = ["- [Tabs](tabs.md)", "- [Paths](paths.md)"];
    lines.forEach((t, i) => ClaudeMemoryFolderTests.write(join(directory.resolve(`profile${i}`), "projects", name, "memory", "MEMORY.md"), `${t}\n`,
      new Date(Date.UTC(2026, 11, 1 + i))));
    const place = (own: string, profile: number): Promise<string> =>
      ClaudeMemoryFolder.placeAsync(new TurnMemory(own, false, [directory.resolve(`profile${profile}`)]), work, usual, home);

    const places = await Promise.all([place(first, 0), place(second, 1), place(first, 0)]);

    const index = readFileSync(join(usual, "projects", name, "memory", "MEMORY.md"), "utf8").split("\n").filter(t => t.length > 0);
    Assert.areEqual(1, new Set(places).size);
    Assert.areEqual(JSON.stringify(lines), JSON.stringify(index.toSorted((a, b) => b.localeCompare(a))));
    Assert.areEqual(places[0], readFileSync(join(second, "records", name), "utf8"));
  }

  @TestMethod
  public async keepsTheUsualFoldersMemoryWhereThePersonsOwnSettingsNameAnAbsoluteOrHomeFolderOnly(): Promise<void> {
    using directory = new TemporaryDirectory();
    const work = directory.resolve("work");
    mkdirSync(work);
    const name = ClaudeMemoryFolder.nameOf(realpathSync(work));
    const [usual, own, home, elsewhere] = [directory.resolve("usual"), directory.resolve("own"), directory.resolve("home"), directory.resolve("elsewhere")];
    const settings = join(usual, "settings.json");
    const placeWith = async (text: string, follows: boolean = false): Promise<string> => {
      ClaudeMemoryFolderTests.write(settings, text);
      return ClaudeMemoryFolder.placeAsync(new TurnMemory(own, follows, []), work, usual, home);
    };

    const places = [await placeWith(JSON.stringify({ autoMemoryDirectory: "~/notes" })), await placeWith(JSON.stringify({ autoMemoryDirectory: elsewhere })),
      await placeWith(JSON.stringify({ autoMemoryDirectory: "notes" })), await placeWith(JSON.stringify({ model: "opus" })), await placeWith("{", true)];

    const usualPlace = join(usual, "projects", name, "memory");
    Assert.areEqual(JSON.stringify([join(home, "notes"), elsewhere, usualPlace, usualPlace, join(own, "projects", name, "memory")]), JSON.stringify(places));
  }

  @TestMethod
  public async rejectsThePersonsSettingsItCantReadAndARecordItCantRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    const work = directory.resolve("work");
    mkdirSync(work);
    const [usual, own, home] = [directory.resolve("usual"), directory.resolve("own"), directory.resolve("home")];
    const settings = join(usual, "settings.json");
    const place = (follows: boolean = false): Promise<string> => ClaudeMemoryFolder.placeAsync(new TurnMemory(own, follows, []), work, usual, home);

    ClaudeMemoryFolderTests.write(settings, "{");
    const malformed = await Assert.throwsAsync(() => place(), ConfigurationUnreadableException);
    ClaudeMemoryFolderTests.write(settings, JSON.stringify({ autoMemoryDirectory: 3 }));
    const notText = await Assert.throwsAsync(() => place(), ConfigurationUnreadableException);
    truncateSync(settings, Resources.maximumConfigurationBytes + 1);
    const tooLarge = await Assert.throwsAsync(() => place(), ConfigurationUnreadableException);
    mkdirSync(join(own, "records", ClaudeMemoryFolder.nameOf(realpathSync(work))), { recursive: true });
    const record = await Assert.throwsAsync(() => place(true), Error);

    Assert.areEqual(JSON.stringify([Resources.formatClaudeSettingsUnreadable(settings), Resources.formatClaudeSettingsUnreadable(settings),
      Resources.formatClaudeSettingsTooLarge(settings), "EISDIR"]), JSON.stringify([malformed.message, notText.message, tooLarge.message, "code" in record ? record.code : null]));
  }

  @TestMethod
  public async rejectsThePersonsSettingsWhenTheyAreAFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    const work = directory.resolve("work");
    mkdirSync(join(directory.resolve("usual"), "settings.json"), { recursive: true });
    mkdirSync(work);

    const failure = await Assert.throwsAsync(() => ClaudeMemoryFolder.placeAsync(new TurnMemory(directory.resolve("own"), false, []), work, directory.resolve("usual"),
      directory.resolve("home")), ConfigurationUnreadableException);

    Assert.areEqual(Resources.formatClaudeSettingsUnreadable(join(directory.resolve("usual"), "settings.json")), failure.message);
  }

  private static write(file: string, text: string, modified: Date | null = null): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    if (!Object.isNull(modified))
      utimesSync(file, modified, modified);
  }
}
