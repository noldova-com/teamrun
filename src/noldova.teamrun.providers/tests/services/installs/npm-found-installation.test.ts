/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ILog, type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";
import {
  CommandRunner,
  InstallCancelledException,
  type LocatedExecutable,
  NodeProcessStarter,
  NpmFoundInstallation,
  NpmGlobalPackage,
  ProcessTerminator,
  Resources
} from "@noldova/teamrun.providers";

import { FakeNpm } from "../../fixtures/fake-npm.fixture.js";
import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";
import { StatedInstallation } from "../../fixtures/stated-installation.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

const PACKAGE = "@openai/codex";
const LATEST = `/${PACKAGE}/latest`;
const REFUSAL = "npm error code EACCES\nnpm error The operation was rejected by your operating system.\n";
const IS_WINDOWS = process.platform === Resources.windowsPlatform;

class FoundInstaller implements IProviderKindInstallation {
  public readonly unavailable: string | null = null;
  public readonly missingTool: string | null = null;
  public readonly isInstalled: boolean = true;
  public readonly foundPath: string | null;
  public readonly checks: boolean[] = [];
  public comesWithTeamRun?: boolean;
  public updatesWhenUnused?: boolean;
  public installs: number = 0;
  private readonly installed: string | null;

  public constructor(foundPath: string | null, installed: string | null) {
    this.foundPath = foundPath;
    this.installed = installed;
  }

  public readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    this.checks.push(checksLatest);
    return Promise.resolve(new ProviderKindVersions(this.installed, checksLatest ? "9.9.9" : null, "A notice."));
  }

  public install(): Promise<string> {
    this.installs++;
    return Promise.resolve("own copy");
  }
}

class NpmLayout {
  public readonly prefix: string;
  public readonly program: string;
  public readonly manifestName: string;

  public constructor(directory: TemporaryDirectory, version: string | null) {
    this.prefix = realpathSync(directory.path);
    this.manifestName = [...(IS_WINDOWS ? [] : Resources.npmGlobalModulesSegments), ...(IS_WINDOWS ? [Resources.acpNpmModulesFolder] : []), PACKAGE,
      Resources.acpNpmManifestName].join("/");
    const packageFolder = dirname(join(this.prefix, this.manifestName));
    mkdirSync(packageFolder, { recursive: true });
    if (!Object.isNull(version))
      writeFileSync(join(this.prefix, this.manifestName), JSON.stringify({ name: PACKAGE, version }));
    if (IS_WINDOWS) {
      this.program = join(this.prefix, "codex.cmd");
      writeFileSync(this.program, "@echo off\r\n");
      return;
    }
    mkdirSync(join(packageFolder, "bin"));
    writeFileSync(join(packageFolder, "bin", "codex.js"), "program");
    mkdirSync(join(this.prefix, "bin"));
    this.program = join(this.prefix, "bin", "codex");
    symlinkSync(join(packageFolder, "bin", "codex.js"), this.program);
  }

  public manifest(version: string): Readonly<Record<string, string>> {
    return { [this.manifestName]: JSON.stringify({ name: PACKAGE, version }) };
  }
}

class NpmPinCase {
  public readonly latest: string;
  public readonly versions: Buffer | null;

  public constructor(latest: string, versions: Buffer | null) {
    this.latest = latest;
    this.versions = versions;
  }
}

@TestClass
export class NpmFoundInstallationTests {
  @TestMethod
  public anNpmInstallReadsNpmsLatestWhenAskedAndOffersANewerOneAsItsUpdateButNotTheOneItHas(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const inner = new FoundInstaller(layout.program, "0.163.0");
      const installation = NpmFoundInstallationTests.create(inner, server, () => null);

      server.serve(LATEST, Buffer.from(JSON.stringify({ name: PACKAGE, version: "0.174.0" })));
      const newer = await installation.readVersions(true);
      const unchecked = await installation.readVersions(false);
      server.serve(LATEST, Buffer.from(JSON.stringify({ name: PACKAGE, version: "0.163.0" })));
      const current = await installation.readVersions(true);

      Assert.areEqual("0.163.0 0.174.0 0.174.0 A notice.", `${newer.installed} ${newer.latest} ${newer.update} ${newer.notice}`);
      Assert.areEqual("0.163.0 null null", `${unchecked.installed} ${unchecked.latest} ${unchecked.update}`);
      Assert.areEqual("0.163.0 0.163.0 null", `${current.installed} ${current.latest} ${current.update}`);
      Assert.areEqual("false,false,false", inner.checks.join(","));
      Assert.areEqual(`${LATEST},${LATEST}`, server.requests.map(t => t.split(" ")[0]).join(","));
      Assert.areEqual(layout.program, installation.foundPath);
    });
  }

  @TestMethod
  public anNpmInstallReadsItsVersionFromItsManifestWhenTheProgramDoesntSayIt(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, null), server, () => null);
      server.serve(LATEST, Buffer.from(JSON.stringify({ version: "0.174.0" })));

      const versions = await installation.readVersions(true);

      Assert.areEqual("0.163.0 0.174.0", `${versions.installed} ${versions.update}`);
    });
  }

  @TestMethod
  public aRegistryThatCantBeReachedOrAnswersNoVersionLeavesNoUpdateAndUpdatesNothing(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const npm = new FakeNpm(NpmFoundInstallationTests.folder(directory, "npm"), layout.manifest("0.174.0"));
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => npm.executable);
      const answers: readonly [Buffer | null, number, string][] = [
        [null, 404, Resources.formatReleaseChannelFailed("Codex", 404)],
        [Buffer.from("not json"), 200, Resources.formatReleaseChannelUnreadable("Codex")],
        [Buffer.from(JSON.stringify({ version: "latest" })), 200, Resources.formatReleaseChannelUnreadable("Codex")],
        [Buffer.from(JSON.stringify({ name: PACKAGE })), 200, Resources.formatReleaseChannelUnreadable("Codex")]
      ];
      for (const [body, status, reason] of answers) {
        if (!Object.isNull(body))
          server.serve(LATEST, body, status);

        const versions = await installation.readVersions(true);
        const failure = await Assert.throwsAsync(() => installation.install(() => undefined, new AbortController().signal), Error);

        Assert.areEqual("0.163.0 null null", `${versions.installed} ${versions.latest} ${versions.update}`, reason);
        Assert.areEqual(reason, failure.message);
      }
      const closed = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), "http://127.0.0.1:9/", () => npm.executable);
      const unreachable = await Assert.throwsAsync(() => closed.install(() => undefined, new AbortController().signal), Error);
      Assert.areEqual("null", String((await closed.readVersions(true)).latest));
      Assert.areEqual(Resources.formatReleasesUnreachable("Codex"), unreachable.message);
      Assert.areEqual("0.163.0", NpmGlobalPackage.find(layout.program, PACKAGE, process.platform)?.readVersion());
    });
  }

  @TestMethod
  public aFoundCopyThatIsntAGlobalNpmInstallOfThePackageIsTheKindsOwnToReadAndToInstall(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      mkdirSync(directory.resolve("other"));
      const elsewhere = directory.resolve("other", "codex");
      writeFileSync(elsewhere, "program");
      const cases: readonly (string | null)[] = [elsewhere, null, directory.resolve("other", "missing"), layout.program];
      for (const [index, path] of cases.entries()) {
        const inner = new FoundInstaller(path, "0.163.0");
        const installation = NpmFoundInstallationTests.create(inner, server, () => null, index === cases.length - 1 ? "@openai/other" : PACKAGE);

        const versions = await installation.readVersions(true);
        const installed = await installation.install(() => undefined, new AbortController().signal);

        Assert.areEqual("0.163.0 9.9.9 true 1 own copy", `${versions.installed} ${versions.latest} ${inner.checks.join()} ${inner.installs} ${installed}`, String(index));
      }
      Assert.areEqual(0, server.requests.length);
      Assert.isNull(NpmGlobalPackage.find(elsewhere, PACKAGE, process.platform));
    });
  }

  @TestMethod
  public updateRunsNpmsGlobalInstallOfTheLatestUnderThePackagesOwnPrefixAndChecksItTookPastCancelling(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const npm = new FakeNpm(NpmFoundInstallationTests.folder(directory, "npm"), layout.manifest("0.174.0"));
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => npm.executable);
      server.serve(LATEST, Buffer.from(JSON.stringify({ version: "0.174.0" })));
      let commits = 0;

      const installed = await installation.install(() => undefined, new AbortController().signal, () => commits++);

      Assert.areEqual(layout.program, installed);
      Assert.areEqual(1, commits);
      Assert.areEqual([...Resources.npmGlobalInstallArguments, "--prefix", layout.prefix, "@openai/codex@0.174.0"].join(" "), npm.arguments.join(" "));
      Assert.areEqual("0.174.0", NpmGlobalPackage.find(layout.program, PACKAGE, process.platform)?.readVersion());
      Assert.areEqual(layout.prefix, NpmGlobalPackage.find(layout.program, PACKAGE, process.platform)?.prefix);
    });
  }

  @TestMethod
  public asksWhetherToInstallTheVersionItReadAndStartsNoNpmWhenRefused(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const npm = new FakeNpm(NpmFoundInstallationTests.folder(directory, "npm"), layout.manifest("0.174.0"));
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => npm.executable);
      const steps: string[] = [];
      for (const manifest of [{ version: "0.174.0" }, { version: "0.174.0", deprecated: "Broken." }]) {
        server.serve(LATEST, Buffer.from(JSON.stringify(manifest)));

        const refused = await Assert.throwsAsync(() => installation.install(() => undefined, new AbortController().signal, () => steps.push("committed"),
          (version, isWithdrawn) => {
            steps.push(`${version} ${String(isWithdrawn)}`);
            throw new RangeError("Not this one.");
          }), RangeError);

        Assert.areEqual("Not this one.", refused.message);
      }

      Assert.areEqual("0.174.0 false,0.174.0 true", steps.join(","));
      Assert.areEqual("0.163.0", NpmGlobalPackage.find(layout.program, PACKAGE, process.platform)?.readVersion());
    });
  }

  @TestMethod
  public anUpdateFailsWithTheReasonWhenNpmIsMissingRefusesOrLeavesAnotherVersionAndStopsIfCancelledBeforeNpmStarts(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      server.serve(LATEST, Buffer.from(JSON.stringify({ version: "0.174.0" })));
      const refusing = new FakeNpm(NpmFoundInstallationTests.folder(directory, "refusing"), {}, 1, REFUSAL);
      const silent = new FakeNpm(NpmFoundInstallationTests.folder(directory, "silent"), {}, 7);
      const lines: string[] = [];
      const idle = new FakeNpm(NpmFoundInstallationTests.folder(directory, "idle"), {});
      const cases: readonly [() => LocatedExecutable | null, string][] = [
        [() => null, Resources.formatNpmUpdateNoNpm("Codex")],
        [() => refusing.executable, "The operation was rejected by your operating system."],
        [() => silent.executable, "npm ended with exit code 7."],
        [() => idle.executable, Resources.formatNpmUpdateNotTaken("Codex", "0.174.0", layout.prefix, "0.163.0")]
      ];
      for (const [locate, reason] of cases) {
        const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, locate, PACKAGE, 60_000, null,
          { write: t => { lines.push(t); } });

        const failure = await Assert.throwsAsync(() => installation.install(() => undefined, new AbortController().signal), Error);

        Assert.areEqual(reason, failure.message);
      }
      Assert.areEqual(JSON.stringify([`npm's update of Codex to 0.174.0 ended with exit code 1:\n${REFUSAL.trim()}`,
        "npm's update of Codex to 0.174.0 ended with exit code 7:\n"]), JSON.stringify(lines));
      const hanging = new FakeNpm(NpmFoundInstallationTests.folder(directory, "hanging"), {}, 0, "", true);
      const slow = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => hanging.executable, PACKAGE, 200);
      Assert.areEqual("npm took too long.",
        (await Assert.throwsAsync(() => slow.install(() => undefined, new AbortController().signal), Error)).message);
      const cancel = new AbortController();
      cancel.abort();
      let commits = 0;
      const cancelled = await Assert.throwsAsync(() => NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server,
        () => refusing.executable).install(() => undefined, cancel.signal, () => commits++), InstallCancelledException);
      Assert.areEqual(Resources.formatInstallCancelled("Codex"), cancelled.message);
      Assert.areEqual(0, commits);
      Assert.areEqual("npm's update of Codex to 0.174.0 took too long:\nnpm", Resources.formatNpmUpdateOutput("Codex", "0.174.0", null, "npm"));
      Assert.areEqual("npm finished, but Codex in /usr is unreadable, not 0.174.0.", Resources.formatNpmUpdateNotTaken("Codex", "0.174.0", "/usr", null));
    });
  }

  @TestMethod
  public passesTheKindsOwnStateThrough(): void {
    const inner = new StatedInstallation("No build.", "unzip", false, undefined, "Too old.");
    const bare = new StatedInstallation(null, null, true);

    const installation = NpmFoundInstallationTests.create(inner, "http://127.0.0.1:9/", () => null);
    const plain = NpmFoundInstallationTests.create(bare, "http://127.0.0.1:9/", () => null);

    Assert.areEqual("No build. unzip false null Too old.", `${installation.unavailable} ${installation.missingTool} ${installation.isInstalled} ${installation.foundPath} `
      + `${installation.notInstalledReason}`);
    Assert.areEqual("null null true null null", `${plain.unavailable} ${plain.missingTool} ${plain.isInstalled} ${plain.foundPath} ${plain.notInstalledReason}`);
  }

  @TestMethod
  public aPinnedMajorTakesNpmsLatestInsideItOrElseTheNewestReleaseInItFromTheVersionListAndNeverOneOutsideIt(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => null, PACKAGE, 60_000, "0");
      const all = `/${PACKAGE}`;
      const listed = (...versions: readonly string[]): Buffer =>
        Buffer.from(JSON.stringify({ name: PACKAGE, versions: Object.fromEntries(versions.map(t => [t, {}])) }));
      const cases: readonly NpmPinCase[] = [
        new NpmPinCase("0.174.0", null),
        new NpmPinCase("1.2.0", listed("0.9.0", "0.170.0", "0.171.0-beta.1", "0.169.5", "1.0.0", "1.2.0")),
        new NpmPinCase("0.180.0-beta.1", listed("0.175.0", "0.180.0-beta.1")),
        new NpmPinCase("1.2.0", listed("0.176.0", "0.177.0+build.1", "0.178.00")),
        new NpmPinCase("1.2.0", listed("1.0.142", "1.2.0")),
        new NpmPinCase("1.2.0", Buffer.from(JSON.stringify({ name: PACKAGE, versions: { "0.172.0": {}, "0.173.0": { deprecated: "Use 0.172.0." } } }))),
        new NpmPinCase("1.2.0", Buffer.from("{"))
      ];
      const updates: string[] = [];

      for (const pin of cases) {
        server.serve(LATEST, Buffer.from(JSON.stringify({ name: PACKAGE, version: pin.latest })));
        if (!Object.isNull(pin.versions))
          server.serve(all, pin.versions);
        const versions = await installation.readVersions(true);
        updates.push(`${versions.latest} ${versions.update}`);
      }

      Assert.areEqual("0.174.0 0.174.0|0.170.0 0.170.0|0.175.0 0.175.0|0.176.0 0.176.0|null null|0.172.0 0.172.0|null null", updates.join("|"));
      Assert.areEqual([LATEST, LATEST, all, LATEST, all, LATEST, all, LATEST, all, LATEST, all, LATEST, all].join(","), server.requests.map(t => t.split(" ")[0]).join(","));
    });
  }

  @TestMethod
  public offersNoUpdateToAVersionNpmMarksDeprecated(): Promise<void> {
    return NpmFoundInstallationTests.withServer(async (server, directory) => {
      const layout = new NpmLayout(directory, "0.163.0");
      const installation = NpmFoundInstallationTests.create(new FoundInstaller(layout.program, "0.163.0"), server, () => null);
      server.serve(LATEST, Buffer.from(JSON.stringify({ name: PACKAGE, version: "0.174.0", deprecated: "Broken on Windows." })));

      const versions = await installation.readVersions(true);

      Assert.areEqual("0.174.0 true null", `${versions.latest} ${versions.isWithdrawn} ${versions.update}`);
    });
  }

  @TestMethod
  public saysHowItsUpdateTreatsTheProgram(): void {
    using directory = new TemporaryDirectory();
    const layout = new NpmLayout(directory, "0.163.0");
    const pinned = new FoundInstaller(null, null);
    pinned.comesWithTeamRun = true;
    const npm = new FoundInstaller(layout.program, null);
    npm.comesWithTeamRun = true;
    npm.updatesWhenUnused = true;

    Assert.areEqual("true false false|false true true|false false false", [pinned, npm, new FoundInstaller(null, null)]
      .map(t => NpmFoundInstallationTests.create(t, "http://127.0.0.1:9/", () => null))
      .map(t => `${t.comesWithTeamRun} ${t.replacesFilesInPlace} ${t.updatesWhenUnused}`).join("|"));
  }

  @TestMethod
  public isAnNpmInstallOnlyWhileItsFoundCopyIsAGlobalInstallOfThePackage(): void {
    using directory = new TemporaryDirectory();
    const layout = new NpmLayout(directory, "0.163.0");

    Assert.areEqual("true false false", [NpmFoundInstallationTests.create(new FoundInstaller(layout.program, null), "http://127.0.0.1:9/", () => null),
      NpmFoundInstallationTests.create(new FoundInstaller(null, null), "http://127.0.0.1:9/", () => null),
      NpmFoundInstallationTests.create(new FoundInstaller(layout.program, null), "http://127.0.0.1:9/", () => null, "@openai/other")]
      .map(t => String(t.isNpmInstall)).join(" "));
  }

  private static create(inner: IProviderKindInstallation, registry: LocalHttpServer | string, locateNpm: () => LocatedExecutable | null,
    packageName: string = PACKAGE, installTimeout: number = 60_000, major: string | null = null, log: ILog | null = null): NpmFoundInstallation {
    const address = typeof registry === "string" ? registry : registry.url("/");
    return new NpmFoundInstallation(inner, "Codex", packageName, process.platform, locateNpm,
      new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))), process.env, address, installTimeout, 10_000, major, log);
  }

  private static folder(directory: TemporaryDirectory, name: string): string {
    const path = directory.resolve(name);
    mkdirSync(path);
    return path;
  }

  private static async withServer(test: (server: LocalHttpServer, directory: TemporaryDirectory) => Promise<void>): Promise<void> {
    await using server = await LocalHttpServer.start();
    using directory = new TemporaryDirectory();
    await test(server, directory);
  }
}
