/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { ProviderKindVersions } from "@noldova/teamrun.core";
import {
  AntigravityInstaller,
  AntigravityRelease,
  CommandRunner,
  ExecutableSource,
  InstallCancelledException,
  type IProcessStarter,
  LocatedExecutable,
  NodeProcessStarter,
  ProcessTerminator,
  ReleaseSourceException,
  Resources
} from "@noldova/teamrun.providers";

import { FakeTar } from "../../fixtures/fake-tar.fixture.js";
import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

const archive = FakeTar.archive({ antigravity: "program" });
const sha512 = createHash("sha512").update(archive).digest("hex");
const windowsProgram = Buffer.from("windows program");
const windowsSha512 = createHash("sha512").update(windowsProgram).digest("hex");

@TestClass
export class AntigravityInstallerTests {
  private static readonly SLEEP: string = "setTimeout(() => {}, 60000)";

  @TestMethod
  public async installsTheCliFromItsArchiveOnceTheDownloadPassesItsChecksExtractingOnlyItsProgram(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive);
    const progress: number[][] = [];
    const starter = new WatchingProcessStarter(() => undefined);
    const installer = AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.tar.gz")), directory.path,
      FakeTar.create(tools.path), "linux", starter);
    Assert.isNull(installer.unavailable);
    Assert.isNull(installer.missingTool);
    Assert.isFalse(installer.isInstalled);
    Assert.areEqual("null null", AntigravityInstallerTests.versions(await installer.readVersions(false)));
    Assert.areEqual("null 1.5.28", AntigravityInstallerTests.versions(await installer.readVersions(true)));
    mkdirSync(join(directory.path, ".teamrun-staging-left-by-a-stopped-install", "1.5.28"), { recursive: true });

    const path = await installer.install((received, total) => progress.push([received, total]), new AbortController().signal);

    Assert.isTrue(installer.isInstalled);
    Assert.areEqual("1.5.28 1.5.28", AntigravityInstallerTests.versions(await installer.readVersions(true)));
    Assert.areEqual(join(directory.path, "1.5.28", "agy"), path);
    Assert.areEqual("program", readFileSync(path, "utf8"));
    Assert.areEqual("1.5.28", readdirSync(directory.path).join(","));
    Assert.areEqual("agy", readdirSync(join(directory.path, "1.5.28")).join(","));
    Assert.areEqual(JSON.stringify([archive.length, archive.length]), JSON.stringify(progress.at(-1)));
    Assert.areEqual("/agy.tar.gz identity", server.requests.join(","));
    Assert.areEqual(1, starter.started.length);
    Assert.areEqual(JSON.stringify(["-xf", "download.tar.gz", "-C", "1.5.28", "antigravity"]),
      JSON.stringify(starter.started[0]?.arguments.slice(1).map(t => basename(t))));
    Assert.areEqual(process.platform === "win32" ? 0o666 : 0o755, statSync(path).mode & 0o777);
    Assert.areEqual(path, await installer.install(() => undefined, new AbortController().signal));
    Assert.areEqual(1, server.requests.length);
  }

  @TestMethod
  public async savesTheWindowsDownloadAsTheProgramWithoutUnpackingIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agy.exe", windowsProgram);
    const cases: readonly [string, LocatedExecutable | null][] = [["no-tar", null], ["tar", FakeTar.create(tools.path)]];

    for (const [name, extractor] of cases) {
      const starter = new WatchingProcessStarter(() => undefined);
      const installer = AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.exe"), windowsSha512, "agy.exe"),
        directory.resolve(name), extractor, "win32", starter);
      Assert.isNull(installer.unavailable, name);
      Assert.isNull(installer.missingTool, name);

      const path = await installer.install(() => undefined, new AbortController().signal);

      Assert.areEqual(join(directory.resolve(name), "1.5.28", "agy.exe"), path, name);
      Assert.areEqual("windows program", readFileSync(path, "utf8"), name);
      Assert.areEqual("agy.exe", readdirSync(join(directory.resolve(name), "1.5.28")).join(","), name);
      Assert.areEqual(0, starter.started.length, name);
      Assert.isTrue(installer.isInstalled, name);
    }
  }

  @TestMethod
  public async installsNothingFromADownloadThatFailsItsChecksOrHoldsNoProgramOrOnlyALinkToOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const extractor = FakeTar.create(tools.path);
    const other = FakeTar.archive({ "other/antigravity": "program" });
    const folder = FakeTar.archive({ "antigravity/inner": "program" });
    writeFileSync(tools.resolve("elsewhere"), "program");
    const linked = FakeTar.archive({ antigravity: `->${process.platform === "win32" ? tools.path : tools.resolve("elsewhere")}` });
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive).serve("/empty", Buffer.alloc(0), 204)
      .serve("/other.tar.gz", other).serve("/folder.tar.gz", folder).serve("/linked.tar.gz", linked);
    const cases: readonly [AntigravityRelease, string][] = [
      [AntigravityInstallerTests.release(server.url("/agy.tar.gz"), "0".repeat(128)), Resources.formatDownloadMismatch("Antigravity")],
      [AntigravityInstallerTests.release(server.url("/agy.tar.gz"), createHash("sha256").update(archive).digest("hex")),
        Resources.formatDownloadMismatch("Antigravity")],
      [AntigravityInstallerTests.release(server.url("/missing")), Resources.formatDownloadFailed("Antigravity", 404)],
      [AntigravityInstallerTests.release(server.url("/empty")), Resources.formatDownloadFailed("Antigravity", 204)],
      [AntigravityInstallerTests.release(server.url("/other.tar.gz"), createHash("sha512").update(other).digest("hex")), Resources.antigravityMemberMismatch],
      [AntigravityInstallerTests.release(server.url("/folder.tar.gz"), createHash("sha512").update(folder).digest("hex")), Resources.antigravityMemberMismatch],
      [AntigravityInstallerTests.release(server.url("/linked.tar.gz"), createHash("sha512").update(linked).digest("hex")), Resources.antigravityMemberMismatch]
    ];
    for (const [index, [release, message]] of cases.entries()) {
      const failure = await Assert.throwsAsync(() => AntigravityInstallerTests.installer(release, directory.path, extractor).install(() => undefined,
        new AbortController().signal), Error);
      Assert.areEqual(message, failure.message, String(index));
      Assert.areEqual(0, readdirSync(directory.path).length, String(index));
    }
    Assert.areEqual("The Antigravity download holds no antigravity program. Nothing was installed.", Resources.antigravityMemberMismatch);
  }

  @TestMethod
  public async saysWhyAnArchiveCantBeUnpackedOrAnInstallationIsIncomplete(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const extractor = FakeTar.create(tools.path);
    const broken = Buffer.from("not an archive");
    await using server = (await LocalHttpServer.start()).serve("/broken.tar.gz", broken).serve("/agy.tar.gz", archive);
    const release = AntigravityInstallerTests.release(server.url("/broken.tar.gz"), createHash("sha512").update(broken).digest("hex"));
    const failure = await Assert.throwsAsync(() => AntigravityInstallerTests.installer(release, directory.path, extractor).install(() => undefined,
      new AbortController().signal), Error);
    Assert.areEqual(Resources.formatAntigravityUnpackFailed(9), failure.message);
    Assert.areEqual(0, readdirSync(directory.path).length);
    Assert.areEqual("Unpacking the Antigravity download was stopped. Nothing was installed.", Resources.formatAntigravityUnpackFailed(null));
    mkdirSync(join(directory.path, "1.5.28"));
    Assert.areEqual(Resources.formatAntigravityIncomplete(join(directory.path, "1.5.28")), (await Assert.throwsAsync(() =>
      AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.tar.gz")), directory.path, extractor)
        .install(() => undefined, new AbortController().signal), Error)).message);
    const aborted = new AbortController();
    aborted.abort();
    await Assert.throwsAsync(() => AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.tar.gz")), directory.resolve("other"),
      extractor).install(() => undefined, aborted.signal), InstallCancelledException);
    Assert.areEqual(0, readdirSync(directory.resolve("other")).length);
  }

  @TestMethod
  public async saysWhyItCantInstallWithoutABuildOrTarOutsideWindows(): Promise<void> {
    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    const tar = new LocatedExecutable("/usr/bin/tar", ExecutableSource.Path);
    const noBuild = new AntigravityInstaller(null, "/data/antigravity", tar, "linux", runner, 1000);
    Assert.areEqual(Resources.antigravityNoRelease, noBuild.unavailable);
    Assert.isNull(noBuild.missingTool);
    Assert.isFalse(noBuild.isInstalled);
    Assert.areEqual("null null", AntigravityInstallerTests.versions(await noBuild.readVersions(true)));
    Assert.areEqual(Resources.antigravityNoRelease,
      (await Assert.throwsAsync(() => noBuild.install(() => undefined, new AbortController().signal), Error)).message);
    const release = AntigravityInstallerTests.release("https://storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz");
    for (const platform of ["linux", "darwin"]) {
      const noTar = AntigravityInstallerTests.installer(release, "/data/antigravity", null, platform);
      Assert.areEqual(Resources.antigravityNoTar, noTar.unavailable, platform);
      Assert.areEqual("tar", noTar.missingTool, platform);
      Assert.areEqual(Resources.antigravityNoTar,
        (await Assert.throwsAsync(() => noTar.install(() => undefined, new AbortController().signal), Error)).message, platform);
    }
    const windows = AntigravityInstallerTests.installer(release, "/data/antigravity", null, "win32");
    Assert.isNull(windows.unavailable);
    Assert.isNull(windows.missingTool);
    Assert.areEqual("Installing Antigravity needs tar, which this computer does not have.", Resources.antigravityNoTar);
  }

  @TestMethod
  public acceptsTheMinimumCliAndAnyNewerOneAndRefusesAnOlderOrUnknownOne(): void {
    const cases: readonly [string | null, boolean][] = [["1.5.28", true], ["1.5.29", true], ["1.6.0", true], ["2.0.0", true], ["1.5.27", false],
      ["1.3.0", false], ["0.9.9", false], [null, false], ["1.5", false], ["latest", false], ["1.5.28-beta", false]];

    for (const [version, accepted] of cases)
      Assert.areEqual(accepted, AntigravityRelease.accepts(version), String(version));
    Assert.areEqual("agy.exe agy agy", [AntigravityRelease.programNameOf("win32"), AntigravityRelease.programNameOf("darwin"),
      AntigravityRelease.programNameOf("linux")].join(" "));
  }

  @TestMethod
  public async refusesADownloadThatRedirectsElsewhereBeforeReadingIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/elsewhere.tar.gz", archive);
    server.redirect("/agy.tar.gz", server.url("/elsewhere.tar.gz"));
    const installer = AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.tar.gz")), directory.path,
      FakeTar.create(tools.path));

    const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

    Assert.areEqual(Resources.formatDownloadFailed(Resources.antigravityDisplayName, 302), failure.message);
    Assert.areEqual("/agy.tar.gz", server.requests.map(t => t.split(" ", 1).join()).join(","));
    Assert.isFalse(installer.isInstalled);
  }

  @TestMethod
  public async anUpdateInstallsTheLatestBesideTheOlderOneThenRemovesItAndTheNewestCompleteFolderIsTheInstalledOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive);
    let latest = AntigravityInstallerTests.release(server.url("/agy.tar.gz"));
    const installer = AntigravityInstallerTests.installer(() => Promise.resolve(latest), directory.path, FakeTar.create(tools.path));
    await installer.install(() => undefined, new AbortController().signal);
    mkdirSync(directory.resolve("1.9.0"));
    mkdirSync(directory.resolve("1.2.0"));
    latest = AntigravityInstallerTests.release(server.url("/agy.tar.gz"), sha512, "agy", "1.6.0");

    const before = await installer.readVersions(true);
    const path = await installer.install(() => undefined, new AbortController().signal);
    const after = await installer.readVersions(true);

    Assert.areEqual("1.5.28 1.6.0 1.6.0", `${before.installed} ${before.latest} ${before.update}`);
    Assert.areEqual(join(directory.path, "1.6.0", "agy"), path);
    Assert.areEqual("1.6.0 1.6.0 null", `${after.installed} ${after.latest} ${after.update}`);
    Assert.areEqual("1.2.0,1.6.0", readdirSync(directory.path).sort().join(","));
    Assert.areEqual("1.6.0", AntigravityRelease.installedVersion(directory.path, "linux"));
    Assert.isNull(AntigravityRelease.installedVersion(directory.path, "win32"));
    Assert.isNull(AntigravityRelease.installedVersion(directory.resolve("missing"), "linux"));
  }

  @TestMethod
  public async aFailedCheckKeepsTheInstalledCliSaysWhyOnTheRowAndAFreshInstallHasNothingToInstall(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const extractor = FakeTar.create(tools.path);
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive);
    const failure = new ReleaseSourceException(Resources.formatAntigravityFeedFailed("fetch failed"));
    let reads = 0;
    const read = (): Promise<AntigravityRelease> => ++reads === 1 ? Promise.resolve(AntigravityInstallerTests.release(server.url("/agy.tar.gz")))
      : Promise.reject(failure);
    const installed = AntigravityInstallerTests.installer(read, directory.resolve("installed"), extractor);
    await installed.install(() => undefined, new AbortController().signal);
    const fresh = AntigravityInstallerTests.installer(() => Promise.reject(failure), directory.resolve("fresh"), extractor);

    const versions = await installed.readVersions(true);
    const refused = await Assert.throwsAsync(() => fresh.install(() => undefined, new AbortController().signal), ReleaseSourceException);

    Assert.areEqual("1.5.28 null", AntigravityInstallerTests.versions(versions));
    Assert.areEqual(Resources.formatAntigravityCheckFailed(failure.message), versions.notice);
    Assert.isTrue(installed.isInstalled);
    Assert.areEqual(failure.message, refused.message);
    Assert.isFalse(fresh.isInstalled);
    Assert.isFalse(existsSync(directory.resolve("fresh")));
  }

  @TestMethod
  public async stopsAtEveryStepOnCancelEndingTheRunningTarAndInstallsNothing(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const extractor = FakeTar.create(tools.path);
    const sleepingTar = new LocatedExecutable(process.execPath, ExecutableSource.Path, ["-e", AntigravityInstallerTests.SLEEP, "--"]);
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive);
    const release = AntigravityInstallerTests.release(server.url("/agy.tar.gz"));
    const cases: readonly [string, LocatedExecutable, "start" | "close" | null, number][] = [
      ["after the download", extractor, null, 0],
      ["while unpacking", sleepingTar, "start", 1],
      ["before the rename", extractor, "close", 1]
    ];

    await Promise.all(cases.map(async ([step, tar, when, started]) => {
      const controller = new AbortController();
      const starter = new WatchingProcessStarter((_command, child) => {
        if (when === "start")
          controller.abort();
        else if (when === "close")
          child.once("close", () => controller.abort());
      });
      const folder = directory.resolve(step.replaceAll(" ", "-"));
      const installer = AntigravityInstallerTests.installer(release, folder, tar, "darwin", starter);
      const progress = (received: number, total: number): void => {
        if (Object.isNull(when) && received === total)
          controller.abort();
      };

      const failure = await Assert.throwsAsync(() => installer.install(progress, controller.signal), InstallCancelledException);

      Assert.areEqual(Resources.formatInstallCancelled("Antigravity"), failure.message, step);
      Assert.areEqual(started, starter.started.length, step);
      Assert.areEqual(0, readdirSync(folder).length, step);
      Assert.isFalse(installer.isInstalled, step);
    }));
  }

  @TestMethod
  public async stopsAnUnpackThatTakesLongerThanItsLimit(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agy.tar.gz", archive);
    const sleepingTar = new LocatedExecutable(process.execPath, ExecutableSource.Path, ["-e", AntigravityInstallerTests.SLEEP, "--"]);
    const installer = AntigravityInstallerTests.installer(AntigravityInstallerTests.release(server.url("/agy.tar.gz")), directory.path, sleepingTar, "linux",
      undefined, 200);

    const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

    Assert.areEqual(Resources.formatAntigravityUnpackFailed(null), failure.message);
    Assert.areEqual(0, readdirSync(directory.path).length);
  }

  private static versions(versions: ProviderKindVersions): string {
    return `${versions.installed} ${versions.latest}`;
  }

  private static release(url: string, hash: string = sha512, programName: string = "agy", version: string = "1.5.28"): AntigravityRelease {
    return new AntigravityRelease(version, url, hash, programName);
  }

  private static installer(release: AntigravityRelease | (() => Promise<AntigravityRelease>), directory: string, extractor: LocatedExecutable | null,
    platform: string = "linux", starter: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform)),
    unpackTimeout: number = 60000): AntigravityInstaller {
    return new AntigravityInstaller(release instanceof AntigravityRelease ? () => Promise.resolve(release) : release, directory, extractor, platform,
      new CommandRunner(starter), unpackTimeout);
  }
}
