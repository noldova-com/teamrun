/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { brotliCompressSync } from "node:zlib";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { ProviderKindVersions } from "@noldova/teamrun.core";
import {
  CommandRunner,
  ExecutableLocator,
  ExecutableSource,
  ExecutableVersionReader,
  GrokInstaller,
  InstallCancelledException, InstallFailedException, InstallHeldException,
  InstallRename,
  LocatedExecutable,
  NodeProcessStarter,
  ProcessCommand,
  ProcessTerminator,
  Resources
} from "@noldova/teamrun.providers";

import { FakeTar } from "../../fixtures/fake-tar.fixture.js";
import { GrokRegistry } from "../../fixtures/grok-registry.fixture.js";
import { LeftStagingFolders } from "../../fixtures/left-staging-folders.fixture.js";
import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";
import { RecordedDelayTimer } from "../../fixtures/recorded-delay-timer.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class GrokInstallerTests {
  @TestMethod
  public installsNpmsLatestBuildWhereGroksInstallerPutsItAndLinksItsCommands(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      const size = registry.publish("1.0.70").length;
      const installer = GrokInstallerTests.installer(directory, "linux", registry);
      const progress: number[][] = [];
      const chosen: string[] = [];
      Assert.isNull(installer.unavailable);
      Assert.isNull(installer.missingTool);
      Assert.isTrue(installer.updatesWhenUnused);
      Assert.isFalse(installer.isInstalled);
      Assert.isNull(installer.foundPath);
      Assert.areEqual("null null", GrokInstallerTests.versions(await installer.readVersions(true)));
      Assert.areEqual(0, server.requests.length);

      const path = await installer.install((received, total) => progress.push([received, total]), new AbortController().signal, undefined,
        (version, isWithdrawn) => chosen.push(`${version} ${isWithdrawn}`));

      const home = directory.resolve("home", ".grok");
      Assert.areEqual(process.execPath, path);
      Assert.isTrue(installer.isInstalled);
      Assert.areEqual("1.0.70 false", chosen.join(","));
      Assert.areEqual([GrokRegistry.latest, registry.manifest("1.0.70"), registry.tarball("1.0.70")].join(","), GrokInstallerTests.paths(server));
      const versions = await installer.readVersions(true);
      Assert.areEqual("1.0.70 1.0.70", GrokInstallerTests.versions(versions));
      Assert.isNull(versions.update);
      Assert.areEqual(JSON.stringify([size, size]), JSON.stringify(progress.at(-1)));
      Assert.areEqual("grok-linux-x86_64", readdirSync(join(home, "downloads")).join(","));
      Assert.areEqual("agent,grok", readdirSync(join(home, "bin")).sort().join(","));
      if (process.platform !== "win32")
        Assert.areEqual("../downloads/grok-linux-x86_64", readlinkSync(join(home, "bin", "grok")));
    });
  }

  @TestMethod
  public installsBesideALeftStagingFolderItCantRemoveAndRemovesTheOthers(): Promise<void> {
    if (!LeftStagingFolders.canHold)
      return Promise.resolve();
    return GrokInstallerTests.withServer(async (server, directory) => {
      const installer = GrokInstallerTests.installer(directory, "linux", GrokInstallerTests.publish(server, "linux"));
      await using left = await LeftStagingFolders.leaveAsync(directory.resolve("home", ".grok", "downloads"));

      const path = await installer.install(() => undefined, new AbortController().signal);

      Assert.areEqual(process.execPath, path);
      Assert.areEqual(LeftStagingFolders.held, left.names);
    });
  }

  @TestMethod
  public copiesTheCommandsOnWindowsMovingWhatIsThereAside(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "win32");
      const installer = GrokInstallerTests.installer(directory, "win32", registry);
      const bin = directory.resolve("home", ".grok", "bin");
      const program = directory.resolve("home", ".grok", "downloads", "grok-windows-x86_64.exe");

      await installer.install(() => undefined, new AbortController().signal);

      Assert.areEqual("agent.exe,grok.exe", readdirSync(bin).sort().join(","));
      Assert.areEqual(readFileSync(program).toString(), readFileSync(join(bin, "grok.exe")).toString());
      Assert.areEqual(readFileSync(program).toString(), readFileSync(join(bin, "agent.exe")).toString());
      GrokInstallerTests.inTheWay(join(bin, "agent.exe.old"));
      await installer.install(() => undefined, new AbortController().signal);
      Assert.areEqual("agent.exe,agent.exe.old,grok.exe", readdirSync(bin).sort().join(","));
      GrokInstallerTests.inTheWay(join(bin, "grok.exe"));
      await installer.install(() => undefined, new AbortController().signal);
      Assert.areEqual(readFileSync(program).toString(), readFileSync(join(bin, "grok.exe")).toString());
      Assert.areEqual("left", readdirSync(join(bin, "grok.exe.old")).join(","));
    });
  }

  @TestMethod
  public async keepsEveryOldGrokCommandWhileWindowsRefusesToMoveANewCommandsCopyAndPutsAllInOnceTheMovePassesOrChangesNothingAtTheLimit(): Promise<void> {
    for (const refusals of [2, Number.POSITIVE_INFINITY])
      await GrokInstallerTests.withServer(async (server, directory) => {
        const old = GrokInstallerTests.publish(server, "win32", "1.0.72");
        await GrokInstallerTests.installer(directory, "win32", old).install(() => undefined, new AbortController().signal);
        const home = directory.resolve("home", ".grok");
        const agent = join(home, "bin", "agent.exe");
        const refused = Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" });
        const whileRefused: string[] = [];
        const settle = new InstallRename("win32", (from, to) => {
          if (to.endsWith("agent.exe.ready") && whileRefused.length < refusals) {
            whileRefused.push(GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"]));
            throw refused;
          }
          renameSync(from, to);
        }, new RecordedDelayTimer());
        const installer = GrokInstallerTests.installer(directory, "win32", GrokInstallerTests.publish(server, "win32", "1.0.80"), undefined, undefined, renameSync,
          settle.moveAsync.bind(settle));

        const failure = await installer.install(() => undefined, new AbortController().signal).then(() => null, (error: unknown) => error);

        Assert.isTrue(whileRefused.every(t => t === "1.0.72,1.0.72,1.0.72"), whileRefused.join("|"));
        Assert.areEqual("agent.exe,grok.exe|grok-windows-x86_64.exe", GrokInstallerTests.listing(home), String(refusals));
        if (refusals === 2) {
          Assert.isNull(failure);
          Assert.areEqual(2, whileRefused.length);
          Assert.areEqual("1.0.80,1.0.80,1.0.80", GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"]));
        }
        else {
          Assert.isInstanceOf(failure, Error);
          Assert.areEqual(Resources.formatGrokNotReady(agent, "EPERM", true), failure.message);
          Assert.isInstanceOf(failure.cause, InstallHeldException);
          Assert.areEqual(refused, failure.cause.cause);
          Assert.areEqual(14, whileRefused.length);
          Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"]));
        }
      });
  }

  @TestMethod
  public keepsTheOldGrokWholeWhenACommandCantBeMovedAsideOnWindows(): Promise<void> {
    return GrokInstallerTests.withOldGrok("win32", async (installer, home, refuse) => {
      const agent = join(home, "bin", "agent.exe");
      const refused = refuse((from, to) => from === agent || to === agent, "EBUSY");

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

      Assert.areEqual(refused, failure.cause);
      Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"]));
      Assert.areEqual("agent.exe,grok.exe|grok-windows-x86_64.exe", GrokInstallerTests.listing(home));
      Assert.areEqual(`TeamRun couldn't move ${agent} aside to update Grok (EBUSY), so Grok was kept as it was. Close what runs Grok and install again.`, failure.message);
    });
  }

  @TestMethod
  public movesTheOldProgramAndEveryCommandBackWhenANewCommandCantBeRenamedInOnWindows(): Promise<void> {
    return GrokInstallerTests.withOldGrok("win32", async (installer, home, refuse) => {
      const agent = join(home, "bin", "agent.exe");
      const refused = refuse((from, to) => to === agent && !from.startsWith(`${agent}.old`), "EPERM");

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

      Assert.areEqual(refused, failure.cause);
      Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"]));
      Assert.areEqual("agent.exe,grok.exe|grok-windows-x86_64.exe", GrokInstallerTests.listing(home));
      Assert.areEqual(`TeamRun couldn't put the new Grok at ${agent} (EPERM), so Grok was kept as it was. Close what runs Grok and install again.`, failure.message);
    });
  }

  @TestMethod
  public movesTheOldProgramBackWhenGrokRefusesItsNewLink(): Promise<void> {
    return GrokInstallerTests.withOldGrok("linux", async (installer, home, refuse) => {
      const grok = join(home, "bin", "grok");
      const refused = refuse((from, to) => to === grok && !from.startsWith(`${grok}.old`), "EACCES");

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

      Assert.areEqual(refused, failure.cause);
      Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-linux-x86_64", "bin/grok", "bin/agent"]));
      Assert.areEqual("agent,grok|grok-linux-x86_64", GrokInstallerTests.listing(home));
      Assert.areEqual(Resources.formatGrokNotReplaced(grok, "EACCES"), failure.message);
    });
  }

  @TestMethod
  public leavesNoNewCommandWhenAFirstInstallCantPutOneInPlace(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "win32");
      const home = directory.resolve("home", ".grok");
      const agent = join(home, "bin", "agent.exe");
      const refused = Object.assign(new Error("EPERM: refused"), { code: "EPERM" });
      const installer = GrokInstallerTests.installer(directory, "win32", registry, undefined, undefined, (from, to) => {
        if (to === agent)
          throw refused;
        renameSync(from, to);
      });

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);

      Assert.areEqual(refused, failure.cause);
      Assert.isFalse(installer.isInstalled);
      Assert.isNull(installer.foundPath);
      Assert.areEqual("|", GrokInstallerTests.listing(home));
    });
  }

  @TestMethod
  public keepsTheStepsReasonAndEachMoveBacksWhenGrokCantBePutBack(): Promise<void> {
    return GrokInstallerTests.withOldGrok("win32", async (installer, home, refuse) => {
      const [grok, agent] = [join(home, "bin", "grok.exe"), join(home, "bin", "agent.exe")];
      const refused = refuse((from, to) => from === agent || (to === grok && from.startsWith(`${grok}.old`)), "EBUSY");

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);
      const errors = (failure.cause as AggregateError).errors as Error[];

      Assert.areEqual(`TeamRun couldn't finish updating Grok in ${home}, nor put back all of the Grok it had replaced. Install Grok again.`, failure.message);
      Assert.areEqual([Resources.formatGrokKept(agent, "EBUSY"), refused.message].join("|"), errors.map(t => t.message).join("|"));
      Assert.areEqual(refused, errors[0]!.cause);
      Assert.areEqual("1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-windows-x86_64.exe", "bin/agent.exe"]));
    });
  }

  @TestMethod
  public changesNothingWhenItsFolderCantBeWrittenAndNamesTheFolder(): Promise<void> {
    if (process.platform === "win32" || process.getuid?.() === 0)
      return Promise.resolve();
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "linux");
      const home = directory.resolve("home", ".grok");
      mkdirSync(home, { recursive: true });
      chmodSync(home, 0o555);
      const installer = GrokInstallerTests.installer(directory, "linux", registry);
      let failure: Error;
      try {
        failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error);
      }
      finally {
        chmodSync(home, 0o755);
      }

      Assert.areEqual("EACCES", (failure.cause as NodeJS.ErrnoException).code);
      Assert.areEqual(String.empty, readdirSync(home).join(","));
      Assert.areEqual(String.empty, server.requests.join(","));
      Assert.areEqual(`TeamRun can't write to ${home}, where Grok goes. Nothing was installed.`, failure.message);
    });
  }

  @TestMethod
  public installsNothingWhereAFileStandsInThePlaceOfItsDownloadFolder(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "linux");
      const home = directory.resolve("home", ".grok");
      mkdirSync(home, { recursive: true });
      writeFileSync(join(home, "downloads"), "a file where the folder would be");

      const failure = await Assert.throwsAsync(() => GrokInstallerTests.installer(directory, "linux", registry)
        .install(() => undefined, new AbortController().signal), InstallFailedException);

      Assert.areEqual(`TeamRun couldn't prepare Grok in ${home} (${String((failure.cause as NodeJS.ErrnoException).code)}). Nothing was installed.`, failure.message);
      Assert.areEqual("downloads", readdirSync(home).join(","));
      Assert.areEqual(String.empty, server.requests.join(","));
    });
  }

  @TestMethod
  public installsNothingWhenNpmOrTheDownloadFailsACheck(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      const program = brotliCompressSync(Buffer.from("console.log(\"grok 1.0.80\");"));
      const address = server.url(registry.tarball("1.0.80"));
      const describe = (dist: unknown) => (): void => {
        registry.publish("1.0.80");
        registry.describe("1.0.80", dist);
      };
      const unreadable = Resources.formatNpmFileUnreadable("Grok", "1.0.80");
      const integrity = GrokRegistry.integrity(Buffer.from("other"));
      const cases: readonly [string, () => void, string][] = [
        ["no version", () => server.serve(GrokRegistry.latest, Buffer.from("{}")), Resources.formatReleaseChannelUnreadable("Grok")],
        ["too old", () => registry.publish("1.0.69"), Resources.formatGrokTooOld("1.0.69")],
        ["no build", () => registry.name("1.0.79"), Resources.formatReleaseChannelFailed("Grok", 404)],
        ["no fields", describe({}), unreadable],
        ["weak checksum", describe({ tarball: address, integrity: "sha1-AAAA" }), unreadable],
        ["other address", describe({ tarball: "https://example.com/grok.tgz", integrity }), unreadable],
        ["mismatch", describe({ tarball: address, integrity }), Resources.formatDownloadMismatch("Grok")],
        ["redirected", () => {
          registry.publish("1.0.80");
          server.redirect(registry.tarball("1.0.80"), server.url("/elsewhere"));
        }, Resources.formatDownloadFailed("Grok", 302)],
        ["not an archive", () => {
          registry.publish("1.0.80");
          server.serve(registry.tarball("1.0.80"), program);
          registry.describe("1.0.80", { tarball: address, integrity: GrokRegistry.integrity(program) });
        }, Resources.formatGrokUnpackFailed(9)],
        ["no program", () => registry.publishProgram("1.0.80", program, "package/README.md"), Resources.formatGrokIncomplete("1.0.80")],
        ["not compressed", () => registry.publishProgram("1.0.80", Buffer.from("console.log(\"grok 1.0.80\");")), Resources.formatGrokIncomplete("1.0.80")],
        ["other version", () => registry.publish("1.0.80", "grok 1.0.69"), Resources.formatGrokIncomplete("1.0.80")]
      ];

      for (const [name, prepare, message] of cases) {
        prepare();
        const root = directory.resolve(name.replaceAll(" ", "-"));
        const installer = GrokInstallerTests.installer(root, "linux", registry);
        Assert.areEqual(message, (await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), Error)).message, name);
        Assert.isFalse(installer.isInstalled, name);
        Assert.areEqual(String.empty, readdirSync(join(root, "home", ".grok", "downloads")).join(","), name);
        Assert.isFalse(existsSync(join(root, "home", ".grok", "bin")), name);
      }
      Assert.areEqual("The Grok 1.0.80 download doesn't unpack to a grok that reports 1.0.80. Nothing was installed.", Resources.formatGrokIncomplete("1.0.80"));
      Assert.areEqual("The latest Grok version on npm, 1.0.69, is older than 1.0.70, the oldest TeamRun installs. Nothing was installed.", Resources.formatGrokTooOld("1.0.69"));
      Assert.areEqual("npm lists no download with a SHA-512 checksum for Grok 1.0.80 on this computer. Nothing was installed.", unreadable);
      Assert.areEqual("Unpacking the Grok download failed with exit code 9. Nothing was installed.", Resources.formatGrokUnpackFailed(9));
    });
  }

  @TestMethod
  public stopsAnUnpackingThatTakesTooLong(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const script = directory.resolve("slow-tar.cjs");
      writeFileSync(script, "setInterval(() => undefined, 1000);");
      const slow = new LocatedExecutable(process.execPath, ExecutableSource.Path, [script]);
      const installer = GrokInstallerTests.installer(directory, "linux", GrokInstallerTests.publish(server, "linux"), undefined, undefined, undefined, undefined, slow, 50);

      const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), InstallFailedException);

      Assert.areEqual("Unpacking the Grok download was stopped. Nothing was installed.", failure.message);
      Assert.isFalse(installer.isInstalled);
    });
  }

  @TestMethod
  public staysWithinVersion1WhenNpmsLatestIsANewMajorVersion(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      registry.publish("1.0.80");
      registry.name("2.0.0");
      server.serve(GrokRegistry.versions, Buffer.from(JSON.stringify({ versions: { "1.0.79": {}, "1.0.80": {}, "1.0.81-alpha.1": {}, "1.0.82": { deprecated: "Broken." }, "2.0.0": {} } })));
      const installer = GrokInstallerTests.installer(directory, "linux", registry);

      await installer.install(() => undefined, new AbortController().signal);

      const versions = await installer.readVersions(true);
      Assert.areEqual("1.0.80 1.0.80", GrokInstallerTests.versions(versions));
      Assert.isNull(versions.update);
    });
  }

  @TestMethod
  public saysWhenTheGrokItFindsAfterwardsIsAnotherOneOrNone(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "linux");
      const other = directory.resolve("other.cjs");
      writeFileSync(other, "console.log(\"grok 1.0.80\");");
      const silent = directory.resolve("silent.cjs");
      writeFileSync(silent, String.empty);
      const bin = directory.resolve("home", ".grok", "bin");
      const cases: readonly [string, () => LocatedExecutable | null, string][] = [
        ["other", () => new LocatedExecutable(process.execPath, ExecutableSource.Path, [other]), Resources.formatGrokShadowed("1.0.70", bin, process.execPath, "1.0.80")],
        ["silent", () => new LocatedExecutable(process.execPath, ExecutableSource.Path, [silent]), Resources.formatGrokShadowed("1.0.70", bin, process.execPath, null)],
        ["local other", () => new LocatedExecutable(process.execPath, ExecutableSource.LocalBin, [other]), Resources.formatGrokNotVerified("1.0.70", bin)],
        ["local silent", () => new LocatedExecutable(process.execPath, ExecutableSource.LocalBin, [silent]), Resources.formatGrokNotVerified("1.0.70", bin)],
        ["none", () => null, Resources.formatGrokNotFoundAfterInstall(bin)]
      ];

      for (const [name, locate, message] of cases) {
        const installer = GrokInstallerTests.installer(directory, "linux", registry, locate);
        Assert.areEqual(message, (await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), InstallFailedException)).message, name);
        Assert.areEqual("|", GrokInstallerTests.listing(directory.resolve("home", ".grok")), name);
      }
      Assert.areEqual(`The new Grok in ${bin} didn't report version 1.0.70, so Grok was kept as it was. Install it again.`, Resources.formatGrokNotVerified("1.0.70", bin));
      Assert.areEqual(`TeamRun finds /usr/bin/grok, Grok 1.0.80, before the new Grok 1.0.70 in ${bin}, so Grok was kept as it was. Remove the one it finds, restart TeamRun, then install again.`,
        Resources.formatGrokShadowed("1.0.70", bin, "/usr/bin/grok", "1.0.80"));
      Assert.areEqual(`TeamRun finds /usr/bin/grok before the new Grok 1.0.70 in ${bin}, so Grok was kept as it was. Remove the one it finds, restart TeamRun, then install again.`,
        Resources.formatGrokShadowed("1.0.70", bin, "/usr/bin/grok", null));
      Assert.areEqual(`TeamRun can't find the new Grok in ${bin}, so Grok was kept as it was. Restart TeamRun, then install it again.`, Resources.formatGrokNotFoundAfterInstall(bin));
    });
  }

  @TestMethod
  public async putsTheOldGrokBackWhenTheGrokItFindsAfterwardsIsAnotherOneOrNone(): Promise<void> {
    for (const platform of ["linux", "win32"])
      await GrokInstallerTests.withServer(async (server, directory) => {
        await GrokInstallerTests.installer(directory, platform, GrokInstallerTests.publish(server, platform, "1.0.72")).install(() => undefined, new AbortController().signal);
        const registry = GrokInstallerTests.publish(server, platform, "1.0.80");
        const home = directory.resolve("home", ".grok");
        const other = directory.resolve("other.cjs");
        writeFileSync(other, "console.log(\"grok 1.0.75\");");
        const files = platform === "win32" ? ["downloads/grok-windows-x86_64.exe", "bin/grok.exe", "bin/agent.exe"] : ["downloads/grok-linux-x86_64", "bin/grok", "bin/agent"];
        const before = GrokInstallerTests.listing(home);

        for (const locate of [() => new LocatedExecutable(process.execPath, ExecutableSource.Path, [other]), () => null])
          await Assert.throwsAsync(() => GrokInstallerTests.installer(directory, platform, registry, locate).install(() => undefined, new AbortController().signal), InstallFailedException);

        Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, files));
        Assert.areEqual(before, GrokInstallerTests.listing(home));
      });
  }

  @TestMethod
  public saysThatItCouldNotPrepareGrokWhenTheSystemRefusesAStagedFile(): Promise<void> {
    return GrokInstallerTests.withOldGrok("linux", async (_installer, home, _refuse, directory, registry) => {
      for (const [code, message] of [["ENOSPC", `TeamRun couldn't prepare Grok in ${home} (ENOSPC). Nothing was installed.`], ["EACCES", Resources.formatGrokFolderNotWritable(home)]] as const) {
        const refused = Object.assign(new Error(`${code}: refused`), { code, syscall: "symlink" });
        const installer = GrokInstallerTests.installer(directory, "linux", registry, undefined, undefined, undefined, undefined, undefined, undefined, () => { throw refused; });

        const failure = await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), InstallFailedException);

        Assert.areEqual(message, failure.message);
        Assert.areEqual(refused, failure.cause);
      }
      Assert.areEqual("1.0.72,1.0.72,1.0.72", GrokInstallerTests.reports(home, ["downloads/grok-linux-x86_64", "bin/grok", "bin/agent"]));
      Assert.areEqual("agent,grok|grok-linux-x86_64", GrokInstallerTests.listing(home));
    });
  }

  @TestMethod
  public stopsUntilTheBuildIsCheckedAndThenFinishesWithItsOwnOutcome(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = GrokInstallerTests.publish(server, "linux");
      const early = new AbortController();
      early.abort();
      const during = new AbortController();
      const downloaded = new AbortController();
      const checking = new AbortController();
      const cases: readonly [string, AbortController, GrokInstaller, (received: number, total: number) => void][] = [
        ["before", early, GrokInstallerTests.installer(directory.resolve("before"), "linux", registry), () => undefined],
        ["during", during, GrokInstallerTests.installer(directory.resolve("during"), "linux", registry), () => during.abort()],
        ["downloaded", downloaded, GrokInstallerTests.installer(directory.resolve("downloaded"), "linux", registry), (received, total) => {
          if (received === total)
            downloaded.abort();
        }],
        ["checking", checking, GrokInstallerTests.installer(directory.resolve("checking"), "linux", registry, undefined, path => {
          checking.abort();
          return new ProcessCommand(process.execPath, [path]);
        }), () => undefined]
      ];

      for (const [step, controller, installer, progress] of cases) {
        Assert.areEqual(Resources.formatInstallCancelled("Grok"), (await Assert.throwsAsync(() => installer.install(progress, controller.signal), InstallCancelledException)).message, step);
        Assert.isFalse(installer.isInstalled, step);
        Assert.areEqual("downloads", readdirSync(directory.resolve(step, "home", ".grok")).join(","), step);
        Assert.areEqual(String.empty, readdirSync(directory.resolve(step, "home", ".grok", "downloads")).join(","), step);
      }
      const switching = new AbortController();
      const steps: string[] = [];
      const finishing = GrokInstallerTests.installer(directory.resolve("finishing"), "linux", registry, undefined, path => {
        steps.push("version");
        return new ProcessCommand(process.execPath, [path]);
      });

      Assert.areEqual(process.execPath, await finishing.install(() => undefined, switching.signal, () => {
        steps.push("commit");
        switching.abort();
      }));
      Assert.isTrue(finishing.isInstalled);
      Assert.areEqual("version,commit", steps.join(","));
      const failing = new AbortController();
      const other = directory.resolve("other.cjs");
      writeFileSync(other, "console.log(\"grok 1.0.80\");");
      const failed = GrokInstallerTests.installer(directory.resolve("failing"), "linux", registry,
        () => new LocatedExecutable(process.execPath, ExecutableSource.Path, [other]));
      Assert.areEqual(Resources.formatGrokShadowed("1.0.70", directory.resolve("failing", "home", ".grok", "bin"), process.execPath, "1.0.80"),
        (await Assert.throwsAsync(() => failed.install(() => undefined, failing.signal, () => failing.abort()), Error)).message);
    });
  }

  @TestMethod
  public offersNpmsLatestOnlyToItsOwnGrokWhenItMayCheckAndNeverADowngrade(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      registry.name("1.0.75");
      const script = (name: string, text: string): string => {
        const path = directory.resolve(name);
        writeFileSync(path, text);
        return path;
      };
      const older = script("older.cjs", "console.log(\"grok 1.0.62\");");
      const newer = script("newer.cjs", "console.log(\"grok 1.0.80\");");
      const unknown = script("unknown.cjs", "process.exit(1);");
      const found = (source: ExecutableSource, path: string) => (): LocatedExecutable => new LocatedExecutable(process.execPath, source, [path]);
      const cases: readonly [ExecutableSource, string, boolean, string, string | null][] = [
        [ExecutableSource.LocalBin, older, true, "1.0.62 1.0.75", "1.0.75"], [ExecutableSource.LocalBin, newer, true, "1.0.80 1.0.75", null],
        [ExecutableSource.LocalBin, unknown, true, "null 1.0.75", "1.0.75"], [ExecutableSource.LocalBin, older, false, "1.0.62 null", null],
        [ExecutableSource.Path, older, true, "1.0.62 null", null], [ExecutableSource.GlobalNpm, older, true, "1.0.62 null", null],
        [ExecutableSource.Override, older, true, "1.0.62 null", null]
      ];

      for (const [source, path, checksLatest, versions, update] of cases) {
        const installer = GrokInstallerTests.installer(directory, "linux", registry, found(source, path));
        const read = await installer.readVersions(checksLatest);
        const name = `${source} ${path} ${checksLatest}`;
        Assert.areEqual(versions, GrokInstallerTests.versions(read), name);
        Assert.areEqual(source === ExecutableSource.LocalBin ? null : process.execPath, installer.foundPath, name);
        Assert.areEqual(update, read.update, name);
      }
      Assert.areEqual([GrokRegistry.latest, GrokRegistry.latest, GrokRegistry.latest].join(","), GrokInstallerTests.paths(server));
    });
  }

  @TestMethod
  public offersNoVersionThatNpmMarksDeprecatedOrThatIsTooOldOrUnreadable(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      const silent = directory.resolve("silent.cjs");
      writeFileSync(silent, String.empty);
      const installer = GrokInstallerTests.installer(directory, "linux", registry, () => new LocatedExecutable(process.execPath, ExecutableSource.LocalBin, [silent]));
      const reads: string[] = [];

      for (const prepare of [() => registry.name("1.0.75", { deprecated: "Broken." }), () => registry.name("1.0.69"), () => registry.name("none")]) {
        prepare();
        const read = await installer.readVersions(true);
        reads.push(`${read.latest} ${read.isWithdrawn} ${read.update}`);
      }

      Assert.areEqual("1.0.75 true null,null false null,null false null", reads.join(","));
    });
  }

  @TestMethod
  public saysWhyItCantInstallWithoutABuildOrTar(): Promise<void> {
    return GrokInstallerTests.withServer(async (server, directory) => {
      const registry = new GrokRegistry(server, "linux");
      const script = directory.resolve("older.cjs");
      writeFileSync(script, "console.log(\"grok 1.0.62\");");
      const older = (): LocatedExecutable => new LocatedExecutable(process.execPath, ExecutableSource.LocalBin, [script]);
      const noBuild = GrokInstallerTests.installer(directory, "freebsd", registry, older);
      const noTar = GrokInstallerTests.installer(directory, "linux", registry, older, undefined, undefined, undefined, null);

      for (const [installer, reason, tool] of [[noBuild, Resources.grokNoBuild, null], [noTar, Resources.grokNoTar, "tar"]] as const) {
        Assert.areEqual(reason, installer.unavailable);
        Assert.areEqual(tool, installer.missingTool);
        Assert.areEqual(reason, (await Assert.throwsAsync(() => installer.install(() => undefined, new AbortController().signal), InstallFailedException)).message);
      }

      for (const installer of [noBuild, noTar])
        Assert.areEqual("1.0.62 null", GrokInstallerTests.versions(await installer.readVersions(true)));
      Assert.areEqual(0, server.requests.length);
    });
  }

  @TestMethod
  public findsTheBuildForEachSupportedComputer(): void {
    const cases: readonly [string, string, string | null][] = [
      ["darwin", "arm64", "grok-macos-aarch64"], ["darwin", "x64", "grok-macos-x86_64"], ["linux", "x64", "grok-linux-x86_64"], ["linux", "arm64", "grok-linux-aarch64"],
      ["win32", "x64", "grok-windows-x86_64.exe"], ["win32", "arm64", "grok-windows-aarch64.exe"], ["win32", "ia32", null], ["freebsd", "x64", null]
    ];

    for (const [platform, architecture, program] of cases)
      Assert.areEqual(program, GrokInstaller.targetOf(platform, architecture)?.program ?? null, `${platform} ${architecture}`);
  }

  @TestMethod
  public runsABuildsProgramByItsPathWithNoArguments(): void {
    const command = GrokInstaller.programOf("/s/grok");

    Assert.areEqual("/s/grok", command.executable);
    Assert.areEqual(0, command.arguments.length);
  }

  private static async withServer(test: (server: LocalHttpServer, directory: TemporaryDirectory) => Promise<void>): Promise<void> {
    using directory = new TemporaryDirectory();
    await using server = await LocalHttpServer.start();
    await test(server, directory);
  }

  private static async withOldGrok(platform: string,
    test: (installer: GrokInstaller, home: string, refuse: (when: (from: string, to: string) => boolean, code: string) => Error, directory: TemporaryDirectory,
      registry: GrokRegistry) => Promise<void>): Promise<void> {
    await GrokInstallerTests.withServer(async (server, directory) => {
      const old = GrokInstallerTests.publish(server, platform, "1.0.72");
      await GrokInstallerTests.installer(directory, platform, old).install(() => undefined, new AbortController().signal);
      const registry = GrokInstallerTests.publish(server, platform, "1.0.80");
      let refusing: (from: string, to: string) => boolean = () => false;
      let refusal = new Error();
      const installer = GrokInstallerTests.installer(directory, platform, registry, undefined, undefined, (from, to) => {
        if (refusing(from, to))
          throw refusal;
        renameSync(from, to);
      });
      await test(installer, directory.resolve("home", ".grok"), (when, code) => {
        refusing = when;
        refusal = Object.assign(new Error(`${code}: refused`), { code });
        return refusal;
      }, directory, registry);
    });
  }

  private static reports(home: string, paths: readonly string[]): string {
    return paths.map(t => execFileSync(process.execPath, [join(home, ...t.split("/"))], { encoding: "utf8" }).trim().replace("grok ", String.empty)).join(",");
  }

  private static listing(home: string): string {
    return ["bin", "downloads"].map(t => readdirSync(join(home, t)).sort().join(",")).join("|");
  }

  private static publish(server: LocalHttpServer, platform: string, version: string = "1.0.70"): GrokRegistry {
    const registry = new GrokRegistry(server, platform);
    registry.publish(version);
    return registry;
  }

  private static paths(server: LocalHttpServer): string {
    return server.requests.map(t => t.split(" ")[0]).join(",");
  }

  private static inTheWay(path: string): void {
    rmSync(path, { force: true });
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "left"), String.empty);
  }

  private static installer(directory: TemporaryDirectory | string, platform: string, registry: GrokRegistry,
    locate: (() => LocatedExecutable | null) | undefined = undefined,
    program: (path: string) => ProcessCommand = path => new ProcessCommand(process.execPath, [path]),
    rename: (from: string, to: string) => void = renameSync, settle: (from: string, to: string) => Promise<void> = async (from, to) => rename(from, to),
    extractor: LocatedExecutable | null | undefined = undefined, unpackTimeout: number = 60_000,
    link: ((target: string, path: string) => void) | undefined = undefined): GrokInstaller {
    const root = typeof directory === "string" ? directory : directory.path;
    mkdirSync(root, { recursive: true });
    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    const locator = new ExecutableLocator(platform, "x64", [], join(root, "home"));
    const found = (): LocatedExecutable | null => {
      const located = locator.locateGrok(null);
      return Object.isNull(located) ? null : new LocatedExecutable(process.execPath, located.source, [located.path]);
    };
    const downloads = join(locator.grokInstallDirectory(), "downloads");
    const symlink = (target: string, path: string): void => process.platform === "win32"
      ? writeFileSync(path, `require(${JSON.stringify(join(downloads, posix.basename(target)))});\n`)
      : symlinkSync(target, path);
    return new GrokInstaller(locate ?? found, new ExecutableVersionReader(runner, 60_000), process.env, registry.address, GrokInstaller.targetOf(platform, "x64"),
      locator.grokInstallDirectory(), platform, Object.isUndefined(extractor) ? FakeTar.create(root) : extractor, runner, program, link ?? symlink, rename, settle, unpackTimeout, 60_000);
  }

  private static versions(versions: ProviderKindVersions): string {
    return `${versions.installed} ${versions.latest}`;
  }
}
