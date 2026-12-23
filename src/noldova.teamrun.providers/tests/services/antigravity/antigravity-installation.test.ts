/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { utimesSync, writeFileSync } from "node:fs";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";
import { AntigravityInstallation, AntigravityServer, AntigravityServerChoice, ExecutableSource, ProcessCommand, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

class FakeInstaller implements IProviderKindInstallation {
  public readonly unavailable: string | null = "Not on this system.";
  public readonly missingTool: string | null = "tar";
  public isInstalled: boolean = false;
  public installs: number = 0;
  public readonly checks: boolean[] = [];

  public readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    this.checks.push(checksLatest);
    return Promise.resolve(new ProviderKindVersions(this.isInstalled ? "1.5.28" : null, "1.5.30"));
  }

  public install(progress: (received: number, total: number) => void, _signal: AbortSignal, _commit: () => void, chosen: (version: string) => void): Promise<string> {
    this.installs++;
    chosen("1.5.30");
    progress(1, 1);
    return Promise.resolve("installed");
  }
}

@TestClass
export class AntigravityInstallationTests {
  @TestMethod
  public async passesTheInstallersOwnStateAndInstallThrough(): Promise<void> {
    const installer = new FakeInstaller();
    const installation = new AntigravityInstallation(installer, new AntigravityServerChoice(() => []), () => Promise.resolve(null));
    const progress: number[][] = [];
    const chosen: string[] = [];

    Assert.areEqual("Not on this system.", installation.unavailable);
    Assert.areEqual("tar", installation.missingTool);
    Assert.areEqual("installed", await installation.install((received, total) => progress.push([received, total]), new AbortController().signal, () => undefined,
      t => chosen.push(t)));
    Assert.areEqual("1.5.30", chosen.join(","));
    Assert.areEqual(1, installer.installs);
    Assert.areEqual("1,1", progress.join(";"));
  }

  @TestMethod
  public async passesWhetherToCheckTheLatestToItsInstallerWithoutAnOwnCli(): Promise<void> {
    const installer = new FakeInstaller();
    let reads = 0;
    const installation = new AntigravityInstallation(installer, new AntigravityServerChoice(() => []), () => Promise.resolve(`1.5.${++reads}`));

    await installation.readVersions(false);
    const versions = await installation.readVersions(true);

    Assert.areEqual("false,true", installer.checks.join(","));
    Assert.areEqual("null 1.5.30", `${versions.installed} ${versions.latest}`);
    Assert.areEqual(0, reads);
    Assert.isFalse(installation.isInstalled);
    Assert.isNull(installation.foundPath);
    Assert.isNull(installation.notInstalledReason);
  }

  @TestMethod
  public async countsAnAcceptedOwnCliAsInstalledWithNoLatestAndReadsItsVersionOnceUntilItChanges(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    const installer = new FakeInstaller();
    let reads = 0;
    const installation = new AntigravityInstallation(installer, AntigravityInstallationTests.choice(path, ExecutableSource.Path),
      () => Promise.resolve(++reads === 1 ? "1.5.29" : "1.5.27"));

    Assert.isFalse(installation.isInstalled);
    Assert.isNull(installation.foundPath);
    const versions = await installation.readVersions(true);
    Assert.areEqual("1.5.29 null null", `${versions.installed} ${versions.latest} ${versions.notice}`);
    Assert.areEqual(0, installer.checks.length);
    Assert.isTrue(installation.isInstalled);
    Assert.areEqual(path, installation.foundPath);
    Assert.isNull(installation.notInstalledReason);
    await installation.readVersions(true);
    Assert.areEqual(1, reads);

    utimesSync(path, new Date(2020, 0, 1), new Date(2020, 0, 1));
    Assert.isNull(installation.foundPath);
    const changed = await installation.readVersions(true);
    Assert.areEqual(2, reads);
    Assert.areEqual("null 1.5.30", `${changed.installed} ${changed.latest}`);
    Assert.isFalse(installation.isInstalled);
    Assert.areEqual(Resources.formatAntigravityPathUnsupported(path, "1.5.27"), installation.notInstalledReason);

    installer.isInstalled = true;
    Assert.isTrue(installation.isInstalled);
    Assert.isNull(installation.foundPath);
    Assert.isNull(installation.notInstalledReason);
    Assert.areEqual("1.5.28", (await installation.readVersions(true)).installed);
    Assert.areEqual(2, reads);
  }

  @TestMethod
  public async readsAnOwnCliWhoseVersionCannotBeReadAsUnsupported(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy.exe");
    writeFileSync(path, "own");
    const installation = new AntigravityInstallation(new FakeInstaller(), AntigravityInstallationTests.choice(path, ExecutableSource.LocalBin),
      () => Promise.reject(new Error("The CLI closed before it answered.")));

    Assert.isNull((await installation.readVersions(true)).installed);
    Assert.isFalse(installation.isInstalled);
    Assert.areEqual(Resources.formatAntigravityPathUnsupported(path, null), installation.notInstalledReason);
    Assert.areEqual(`The Antigravity CLI at ${path} is of an unknown version; TeamRun works with 1.5.28 or newer. `
      + "Update it, or install the latest from TeamRun's providers.", installation.notInstalledReason);
  }

  private static choice(path: string, source: ExecutableSource): AntigravityServerChoice {
    return new AntigravityServerChoice(t => Object.isNull(t) ? [new AntigravityServer(new ProcessCommand(path, []), source)] : []);
  }
}
