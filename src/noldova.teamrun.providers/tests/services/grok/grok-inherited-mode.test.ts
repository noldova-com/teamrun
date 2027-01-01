/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { GrokInheritedMode, type InheritedMode, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class GrokInheritedModeTests {
  @TestMethod
  public async namesTheHomeFileWhoseModeRunsCommandsWithoutAskingAndNoneForAnyOtherContent(): Promise<void> {
    const answers: string[] = [];
    for (const text of ['{"permissions":{"defaultMode":"bypassPermissions"}}', '{"permissions":{"defaultMode":"auto"}}', '{"defaultMode":"bypassPermissions"}',
      '{"permissions":{"allow":[]},"defaultMode":"auto"}', '{"permissions":null,"defaultMode":"auto"}', '{"permissions":{"defaultMode":"default"},"defaultMode":"auto"}',
      '{"permissions":{"defaultMode":"acceptEdits"}}', '{"permissions":{"defaultMode":5}}', "{}", "not JSON", '{"permissions":[],"defaultMode":"auto"}', '{"permissions":"all","defaultMode":"auto"}',
      '{"permissions":{"defaultMode":5},"defaultMode":"auto"}', '{"permissions":{"defaultMode":null},"defaultMode":"auto"}', '[{"defaultMode":"auto"}]', "null"]) {
      using directory = new TemporaryDirectory();
      const file = GrokInheritedModeTests.write(directory.path, "settings.json", text);
      answers.push(GrokInheritedModeTests.shown(await GrokInheritedModeTests.readAsync(directory.path, null), [file]));
    }
    using empty = new TemporaryDirectory();
    answers.push(GrokInheritedModeTests.shown(await GrokInheritedModeTests.readAsync(empty.path, null), []));

    Assert.areEqual("0 0 0 0 0 none none none none none 0 0 none none none none none", answers.join(" "));
  }

  @TestMethod
  public async takesTheModeOfTheFileNearestTheChatsFolderAndTheHomesOwnModeOverAProjectsStricterOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    const home = directory.resolve("home");
    const root = directory.resolve("project");
    const folder = join(root, "source", "part");
    mkdirSync(folder, { recursive: true });
    mkdirSync(join(root, ".git"));
    const inherited = (): Promise<InheritedMode | null> => GrokInheritedModeTests.readAsync(home, folder);
    const above = GrokInheritedModeTests.write(directory.path, "settings.json", GrokInheritedModeTests.bypass);
    const files = [above];
    const answers = [GrokInheritedModeTests.shown(await inherited(), files)];

    files.push(GrokInheritedModeTests.write(root, "settings.json", GrokInheritedModeTests.bypass));
    answers.push(GrokInheritedModeTests.shown(await inherited(), files));
    files.push(GrokInheritedModeTests.write(join(root, "source"), "settings.json", GrokInheritedModeTests.asking));
    answers.push(GrokInheritedModeTests.shown(await inherited(), files));
    files.push(GrokInheritedModeTests.write(join(root, "source"), "settings.local.json", GrokInheritedModeTests.bypass));
    answers.push(GrokInheritedModeTests.shown(await inherited(), files));
    files.push(GrokInheritedModeTests.write(folder, "settings.local.json", GrokInheritedModeTests.asking));
    answers.push(GrokInheritedModeTests.shown(await inherited(), files));
    files.push(GrokInheritedModeTests.write(home, "settings.json", GrokInheritedModeTests.bypass));
    answers.push(GrokInheritedModeTests.shown(await inherited(), files));

    Assert.areEqual("none 1 none 3 none 5", answers.join(" "));
  }

  @TestMethod
  public async readsOnlyTheChatsFolderAndTheHomeWhenTheHomeItselfIsTheRepository(): Promise<void> {
    using directory = new TemporaryDirectory();
    const between = directory.resolve("work");
    const folder = join(between, "chat");
    mkdirSync(folder, { recursive: true });
    mkdirSync(directory.resolve(".git"));
    const files = [GrokInheritedModeTests.write(between, "settings.json", GrokInheritedModeTests.bypass)];
    const answers = [GrokInheritedModeTests.shown(await GrokInheritedModeTests.readAsync(directory.path, folder), files)];

    files.push(GrokInheritedModeTests.write(folder, "settings.json", GrokInheritedModeTests.bypass));
    answers.push(GrokInheritedModeTests.shown(await GrokInheritedModeTests.readAsync(directory.path, folder), files));

    Assert.areEqual("none 1", answers.join(" "));
  }

  @TestMethod
  public async namesAFileItCannotCheckUnlessANearerOneNamesAMode(): Promise<void> {
    using directory = new TemporaryDirectory();
    const home = directory.resolve("home");
    const folder = directory.resolve("chat");
    mkdirSync(join(folder, ".git"), { recursive: true });
    const large = GrokInheritedModeTests.write(home, "settings.json", GrokInheritedModeTests.asking);
    truncateSync(large, Resources.maximumConfigurationBytes + 1);
    const deep = GrokInheritedModeTests.write(folder, "settings.json", `{"deep":${"[".repeat(100)}${"]".repeat(100)},"defaultMode":"auto"}`);
    const inherited = [await GrokInheritedModeTests.readAsync(home, null), await GrokInheritedModeTests.readAsync(home, folder)];
    GrokInheritedModeTests.write(folder, "settings.local.json", GrokInheritedModeTests.bypass);
    inherited.push(await GrokInheritedModeTests.readAsync(home, folder));

    Assert.areEqual(JSON.stringify([[large, null], [deep, null], [join(folder, ".claude", "settings.local.json"), "bypassPermissions"]]),
      JSON.stringify(inherited.map(t => [t?.file, t?.mode])));
  }

  @TestMethod
  public async passesOverAFolderAndANamedPipeInASettingsFilesPlace(): Promise<void> {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".claude", "settings.json"), { recursive: true });
    if (process.platform !== "win32")
      execFileSync("mkfifo", [directory.resolve(".claude", "settings.local.json")]);

    Assert.isNull(await GrokInheritedModeTests.readAsync(directory.path, null));
  }

  private static readonly bypass: string = '{"permissions":{"defaultMode":"bypassPermissions"}}';
  private static readonly asking: string = '{"permissions":{"defaultMode":"default"}}';

  private static readAsync(home: string, folder: string | null): Promise<InheritedMode | null> {
    return GrokInheritedMode.readAsync({ HOME: home, USERPROFILE: home }, folder);
  }

  private static write(folder: string, name: string, text: string): string {
    const file = join(folder, ".claude", name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  }

  private static shown(found: InheritedMode | null, files: readonly string[]): string {
    return Object.isNull(found) ? "none" : String(files.indexOf(found.file));
  }
}
