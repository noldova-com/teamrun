/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";
import { Resources, UpdateHints } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

const OTHERWISE = "update with pi update";
const PI_NPM = "npm install -g @earendil-works/pi-coding-agent";

@TestClass
export class UpdateHintsTests {
  @TestMethod
  public namesTheNpmCommandForAnNpmCopyOrNothingWhenTeamRunUpdatesIt(): void {
    using directory = new TemporaryDirectory();
    const program = UpdateHintsTests.file(directory.path, "pi.cmd");
    UpdateHintsTests.file(directory.path, Resources.acpNpmModulesFolder, "@earendil-works", "pi-coding-agent", Resources.acpNpmManifestName);

    Assert.areEqual(Resources.formatUpdateWith(PI_NPM),
      UpdateHints.of(program, Resources.windowsPlatform, Resources.piNpmPackage, PI_NPM, OTHERWISE));
    Assert.isNull(UpdateHints.of(program, Resources.windowsPlatform, Resources.piNpmPackage, null, OTHERWISE));
    Assert.areEqual(OTHERWISE, UpdateHints.of(program, Resources.windowsPlatform, Resources.opencodeNpmPackage, PI_NPM, OTHERWISE));
    Assert.areEqual(OTHERWISE, UpdateHints.of(program, Resources.windowsPlatform, null, null, OTHERWISE));
  }

  @TestMethod
  public namesHomebrewForACopyInItsCellarOrCaskroomOnEverySystem(): void {
    using directory = new TemporaryDirectory();
    const brew = Resources.formatUpdateWith(Resources.homebrewUpgradeCommand);

    Assert.areEqual(brew, UpdateHints.of(UpdateHintsTests.file(directory.path, "Cellar", "opencode", "1.0.0", "bin", "opencode"), "darwin", null, null, OTHERWISE));
    Assert.areEqual(brew, UpdateHints.of(UpdateHintsTests.file(directory.path, "Caskroom", "codex", "0.1.0", "codex"), "linux", null, null, null));
    Assert.areEqual(OTHERWISE, UpdateHints.of(UpdateHintsTests.file(directory.path, "Cellars", "pi"), "darwin", null, null, OTHERWISE));
  }

  @TestMethod
  public namesWingetForACopyInItsPackagesOrLinksOnlyOnWindows(): void {
    using directory = new TemporaryDirectory();
    const packaged = UpdateHintsTests.file(directory.path, "Microsoft", "WinGet", "Packages", "Grok_x", "grok.exe");
    const linked = UpdateHintsTests.file(directory.path, "microsoft", "winget", "links", "grok.exe");
    const winget = Resources.formatUpdateWith(Resources.wingetUpgradeCommand);

    Assert.areEqual(`${winget} ${winget}`, `${UpdateHints.of(packaged, Resources.windowsPlatform, null, null, OTHERWISE)} `
      + `${UpdateHints.of(linked, Resources.windowsPlatform, null, null, OTHERWISE)}`);
    Assert.areEqual(OTHERWISE, UpdateHints.of(packaged, "linux", null, null, OTHERWISE));
    Assert.areEqual(OTHERWISE, UpdateHints.of(UpdateHintsTests.file(directory.path, "Microsoft", "WinGet", "State", "grok.exe"), Resources.windowsPlatform, null,
      null, OTHERWISE));
    Assert.areEqual("update with winget upgrade", winget);
  }

  @TestMethod
  public keepsTheOtherwiseHintForAPathThatIsGone(): void {
    using directory = new TemporaryDirectory();

    Assert.areEqual(OTHERWISE, UpdateHints.of(join(directory.path, "gone", "pi"), "linux", Resources.piNpmPackage, PI_NPM, OTHERWISE));
  }

  @TestMethod
  public givesTeamRunsOwnCopyItsOwnHintAndAFoundCopyTheOneForItsPath(): void {
    const own = { foundPath: null };
    const found = { foundPath: "/opt/homebrew/bin/grok" };
    const unset = {};
    const hint = (path: string): string => `found ${path}`;

    Assert.areEqual("own|found /opt/homebrew/bin/grok|own|null", [UpdateHints.unlessOwn(UpdateHintsTests.installation(own), "own", hint)("/x"),
      UpdateHints.unlessOwn(UpdateHintsTests.installation(found), "own", hint)("/opt/homebrew/bin/grok"),
      UpdateHints.unlessOwn(UpdateHintsTests.installation(unset), "own", hint)("/x"),
      UpdateHints.unlessOwn(UpdateHintsTests.installation(own), null, hint)("/x")].map(String).join("|"));
  }

  private static installation(fields: { readonly foundPath?: string | null }): IProviderKindInstallation {
    return { unavailable: null, missingTool: null, isInstalled: true, ...fields, readVersions: () => Promise.resolve(new ProviderKindVersions(null, null)),
      install: () => Promise.resolve("") };
  }

  private static file(...segments: readonly string[]): string {
    const path = join(...segments);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "program");
    return path;
  }
}
