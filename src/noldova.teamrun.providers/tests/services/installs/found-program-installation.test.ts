/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ExecutableSource, FoundProgramInstallation, InstallFailedException, LocatedExecutable, Resources } from "@noldova/teamrun.providers";

@TestClass
export class FoundProgramInstallationTests {
  @TestMethod
  public isInstalledAtTheFoundPathOnlyWhileTheProgramIsFound(): void {
    let located: LocatedExecutable | null = new LocatedExecutable("/usr/local/bin/opencode", ExecutableSource.Path);
    const installation = new FoundProgramInstallation(() => located, "OpenCode");

    const found = `${installation.isInstalled} ${installation.foundPath}`;
    located = null;

    Assert.areEqual("true /usr/local/bin/opencode|false null|null null", `${found}|${installation.isInstalled} ${installation.foundPath}|`
      + `${installation.unavailable} ${installation.missingTool}`);
  }

  @TestMethod
  public async readsNoVersionsAndLeavesInstallingToThePerson(): Promise<void> {
    const installation = new FoundProgramInstallation(() => null, "OpenCode");

    const versions = await installation.readVersions();
    const failure = await Assert.throwsAsync(() => installation.install(), InstallFailedException);

    Assert.areEqual("null null null", `${versions.installed} ${versions.latest} ${versions.update}`);
    Assert.areEqual(Resources.formatInstallLeftToPerson("OpenCode"), failure.message);
  }
}
