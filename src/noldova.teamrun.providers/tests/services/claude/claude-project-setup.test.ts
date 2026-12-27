/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ClaudeProjectSetup, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeProjectSetupTests {
  @TestMethod
  public findsWhatClaudeCodeLoadsOnlyFromATrustedProjectUpToTheRepositorysRoot(): void {
    using directory = new TemporaryDirectory();
    const files = ["CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", ".claude/CLAUDE.md", ".claude/AGENTS.md", ".claude/settings.json",
      ".claude/settings.local.json", ".claude/rules/style.md", ".claude/skills/one/SKILL.md", ".claude/commands/one.md", ".claude/agents/one.md"];
    const found = files.map((file, index) => {
      const project = directory.resolve(`p${index}`);
      ClaudeProjectSetupTests.write(join(project, file));
      mkdirSync(join(project, "sub"));
      const alone = ClaudeProjectSetupTests.isIn(directory, join(project, "sub"));
      mkdirSync(join(project, ".git"));
      return [ClaudeProjectSetupTests.isIn(directory, project), alone, ClaudeProjectSetupTests.isIn(directory, join(project, "sub"))].join(",");
    });

    Assert.areEqual(files.map(() => "true,false,true").join("|"), found.join("|"));
  }

  @TestMethod
  public findsNothingInAProjectWithoutSuchFilesInThePersonsOwnConfigFolderOrInTheHomeFolder(): void {
    using directory = new TemporaryDirectory();
    ClaudeProjectSetupTests.write(directory.resolve("other", ".claude", "worktrees", "one.md"));
    ClaudeProjectSetupTests.write(directory.resolve("own", ".claude", "settings.json"));
    ClaudeProjectSetupTests.write(directory.resolve("home", "CLAUDE.md"));
    mkdirSync(directory.resolve("home", ".git"));
    mkdirSync(directory.resolve("home", "sub"));

    const found = ["other", "own", "home", join("home", "sub")]
      .map(t => ClaudeProjectSetup.isIn(directory.resolve(t), directory.resolve("own", ".claude"), directory.resolve("home")));

    Assert.areEqual("false,false,false,false", found.join(","));
  }

  @TestMethod
  public writesTheCommandThatOpensClaudeCodeInTheProjectForTheSystemsShell(): void {
    const commands = ["darwin", "linux", "win32"].map(t => [ClaudeProjectSetup.trustCommandOf("/work/it's here", null, t),
      ClaudeProjectSetup.trustCommandOf("/work/app", "/own/o'neil", t)]);

    const posix = ["cd '/work/it'\\''s here' && claude", "cd '/work/app' && CLAUDE_CONFIG_DIR='/own/o'\\''neil' claude"];
    const windows = ["Set-Location -LiteralPath '/work/it''s here'; if ($?) { claude }",
      "Set-Location -LiteralPath '/work/app'; if ($?) { $env:CLAUDE_CONFIG_DIR = '/own/o''neil'; claude }"];
    Assert.areEqual(JSON.stringify([posix, posix, windows]), JSON.stringify(commands));
    Assert.areEqual("This project's instructions, skills, hooks and settings aren't loaded, since it isn't trusted in Claude Code yet. "
      + "To load them, run `claude` in its folder once and accept the question.\nclaude", Resources.formatClaudeProjectUntrusted("claude"));
  }

  @TestMethod
  @TestData("C:\\work\\app [old]", "C:\\work\\app [old]")
  @TestData("C:\\Anna\u2019s app", "C:\\Anna\u2019\u2019s app")
  @TestData("C:\\'\u2018\u2019\u201a\u201b", "C:\\''\u2018\u2018\u2019\u2019\u201a\u201a\u201b\u201b")
  public opensOnlyTheProjectsOwnFolderInPowerShell(folder: string, quoted: string): void {
    Assert.areEqual(`Set-Location -LiteralPath '${quoted}'; if ($?) { claude }`, ClaudeProjectSetup.trustCommandOf(folder, null, "win32"));
    Assert.areEqual(`Set-Location -LiteralPath 'C:\\app'; if ($?) { $env:CLAUDE_CONFIG_DIR = '${quoted}'; claude }`,
      ClaudeProjectSetup.trustCommandOf("C:\\app", folder, "win32"));
  }

  private static isIn(directory: TemporaryDirectory, folder: string): boolean {
    return ClaudeProjectSetup.isIn(folder, directory.resolve("config"), directory.resolve("home"));
  }

  private static write(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "text");
  }
}
