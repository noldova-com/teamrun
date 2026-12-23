/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { ProviderKindVersions } from "@noldova/teamrun.core";
import {
  AcpAgentInstaller,
  AcpInstallTools,
  AcpRegistryAgent,
  AcpRegistryBinary,
  AcpRegistryPackage,
  CommandResult,
  CommandRunner,
  ExecutableSource,
  InstallCancelledException, InstallFailedException, InstallHeldException,
  LocatedExecutable,
  NodeProcessStarter,
  type ProcessCommand,
  ProcessTerminator,
  ReleaseSourceException, Resources
} from "@noldova/teamrun.providers";

import { AnsweringCommandRunner } from "../../fixtures/answering-command-runner.fixture.js";
import { CodedError } from "../../fixtures/coded-error.fixture.js";
import { FakeNpm } from "../../fixtures/fake-npm.fixture.js";
import { FakeTar } from "../../fixtures/fake-tar.fixture.js";
import { FakeUnzip } from "../../fixtures/fake-unzip.fixture.js";
import { FolderRefusal } from "../../fixtures/folder-refusal.fixture.js";
import { LeftStagingFolders } from "../../fixtures/left-staging-folders.fixture.js";
import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { ZipArchive } from "../../fixtures/zip-archive.fixture.js";

const TARGET = "linux-x86_64";
const TOOL = new LocatedExecutable("tool", ExecutableSource.Path);
const REAL_RUNNER = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
const hashOf = (body: Buffer): string => createHash("sha256").update(body).digest("hex");

class LinkingCommandRunner extends CommandRunner {
  private readonly outside: string;

  public constructor(outside: string) {
    super(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    this.outside = outside;
  }

  public override run(command: ProcessCommand): Promise<CommandResult> {
    const folder = command.arguments.at(-1);
    if (Object.isUndefined(folder))
      throw new Error("The command names no folder to link in.");

    symlinkSync(this.outside, join(folder, "bin"), "junction");
    return Promise.resolve(new CommandResult(0, null, "", "", false));
  }
}

class InstallOptions {
  public platform: string = "linux";
  public runner: CommandRunner = REAL_RUNNER;
  public settle: (from: string, to: string) => Promise<void> = async (from, to) => renameSync(from, to);
  public latest: AcpRegistryAgent | null = null;
  public environment: NodeJS.ProcessEnv = process.env;
  public target: string | null = TARGET;

  public withPlatform(platform: string): InstallOptions {
    this.platform = platform;
    return this;
  }

  public withRunner(runner: CommandRunner): InstallOptions {
    this.runner = runner;
    return this;
  }

  public withSettle(settle: (from: string, to: string) => Promise<void>): InstallOptions {
    this.settle = settle;
    return this;
  }

  public withLatest(latest: AcpRegistryAgent | null): InstallOptions {
    this.latest = latest;
    return this;
  }

  public withEnvironment(environment: NodeJS.ProcessEnv): InstallOptions {
    this.environment = environment;
    return this;
  }

  public withTarget(target: string | null): InstallOptions {
    this.target = target;
    return this;
  }
}

class Install {
  public readonly directory: string;
  public readonly saved: AcpRegistryAgent[] = [];
  public readonly installer: AcpAgentInstaller;
  public latestReads: number = 0;

  public constructor(agent: AcpRegistryAgent, directory: string, tools: AcpInstallTools, options: InstallOptions = new InstallOptions()) {
    this.directory = directory;
    this.installer = new AcpAgentInstaller(agent, directory, options.target, options.platform, options.environment, tools, options.runner, renameSync, options.settle, () => {
      this.latestReads++;
      return Promise.resolve(options.latest);
    },
    async t => { this.saved.push(t); });
  }

  public run(signal: AbortSignal = new AbortController().signal, commit: () => void = () => undefined): Promise<string> {
    return this.installer.install(() => undefined, signal, commit);
  }
}

class ArchiveFailureCase {
  public readonly name: string;
  public readonly install: Install;
  public readonly message: string;

  public constructor(name: string, install: Install, message: string) {
    this.name = name;
    this.install = install;
    this.message = message;
  }
}

class SettleFailureCase {
  public readonly name: string;
  public readonly settle: () => Promise<void>;
  public readonly message: string;

  public constructor(name: string, settle: () => Promise<void>, message: string) {
    this.name = name;
    this.settle = settle;
    this.message = message;
  }
}

class NpmFailureCase {
  public readonly name: string;
  public readonly files: Readonly<Record<string, string>>;
  public readonly exitCode: number;
  public readonly stderr: string;
  public readonly message: string;

  public constructor(name: string, files: Readonly<Record<string, string>>, exitCode: number, stderr: string, message: string) {
    this.name = name;
    this.files = files;
    this.exitCode = exitCode;
    this.stderr = stderr;
    this.message = message;
  }
}

class PackageProgramCase {
  public readonly label: string;
  public readonly name: string;
  public readonly bin: unknown;
  public readonly expected: string | null;

  public constructor(label: string, name: string, bin: unknown, expected: string | null) {
    this.label = label;
    this.name = name;
    this.bin = bin;
    this.expected = expected;
  }
}

class InstallRefusalCase {
  public readonly label: string;
  public readonly agent: AcpRegistryAgent;
  public readonly tools: AcpInstallTools;
  public readonly target: string | null;
  public readonly reason: string | null;

  public constructor(label: string, agent: AcpRegistryAgent, tools: AcpInstallTools, target: string | null, reason: string | null) {
    this.label = label;
    this.agent = agent;
    this.tools = tools;
    this.target = target;
    this.reason = reason;
  }
}

@TestClass
export class AcpAgentInstallerTests {
  private static readonly HOLD: string = "$ErrorActionPreference = 'Stop'; $held = [System.IO.File]::Open($env:TEAMRUN_HELD_FILE, 'Open', 'Read', 'None'); 'held'; Start-Sleep -Seconds 60";

  private static agent(url: string, sha256: string | null, version: string = "1.0.0", command: readonly string[] = ["bin", "agent"]): AcpRegistryAgent {
    return new AcpRegistryAgent("agent", "Agent", version, "", null, new Map([[TARGET, new AcpRegistryBinary(url, command, ["acp"], { AGENT_MODE: "acp" }, sha256)]]), null, null);
  }

  private static npx(name: string = "agent-cli@1.0.0", version: string = "1.0.0"): AcpRegistryAgent {
    return new AcpRegistryAgent("agent", "Agent", version, "", null, new Map(), new AcpRegistryPackage(name, ["--acp"], { AGENT_SECRET: "from-the-entry" }), null);
  }

  private static uvx(): AcpRegistryAgent {
    return new AcpRegistryAgent("agent", "Agent", "1.0.0", "", null, new Map(), null, new AcpRegistryPackage("agent@1.0.0", [], {}));
  }

  private static binaryOnly(archive: string): AcpRegistryAgent {
    return AcpAgentInstallerTests.agent(`https://example.com/${archive}`, null);
  }

  @TestMethod
  public async installsAnArchiveWhoseHashMatchesInAFolderOfItsVersion(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "program" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const agent = AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive));
    const install = new Install(agent, directory.resolve("installs"), new AcpInstallTools(FakeTar.create(tools.path), null, null));
    const progress: number[] = [];
    const commits: boolean[] = [];

    Assert.isFalse(install.installer.isInstalled);
    Assert.isNull(install.installer.program);
    Assert.isNull(install.installer.commandOf());
    Assert.areEqual("null 1.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
    const chosen: string[] = [];
    const folder = await install.installer.install(t => progress.push(t), new AbortController().signal, () => commits.push(existsSync(directory.resolve("installs", "1.0.0"))),
      t => chosen.push(t));

    Assert.areEqual(directory.resolve("installs", "1.0.0"), folder);
    Assert.areEqual("program", readFileSync(join(folder, "bin", "agent"), "utf8"));
    Assert.areEqual(String(archive.length), String(progress.at(-1)));
    Assert.areEqual("false", commits.join(","));
    Assert.areEqual("1.0.0", chosen.join(","));
    Assert.areEqual("1.0.0", readdirSync(directory.resolve("installs")).join(","));
    Assert.areEqual("agent", install.saved.map(t => t.id).join(","));
    Assert.isTrue(install.installer.isInstalled);
    Assert.isNull(install.installer.unavailable);
    Assert.areEqual(join(folder, "bin", "agent"), install.installer.program);
    const command = install.installer.commandOf();
    Assert.isNotNull(command);
    Assert.areEqual(`${join(folder, "bin", "agent")}|acp`, [command.executable, command.arguments.join(",")].join("|"));
    Assert.areEqual(JSON.stringify({ AGENT_MODE: "acp" }), JSON.stringify(install.installer.variables));
    Assert.areEqual("1.0.0 1.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
    if (process.platform !== "win32")
      Assert.areEqual(0o755, statSync(join(folder, "bin", "agent")).mode & 0o777);
  }

  @TestMethod
  public async leavesNothingWhenAnArchivesHashDiffers(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", FakeTar.archive({ "bin/agent": "program" }));
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), "0".repeat(64)), directory.resolve("installs"),
      new AcpInstallTools(FakeTar.create(tools.path), null, null));

    const failure = await Assert.throwsAsync(() => install.run(), ReleaseSourceException);

    Assert.areEqual(Resources.formatDownloadMismatch("Agent"), failure.message);
    Assert.areEqual(String.empty, readdirSync(directory.resolve("installs")).join(","));
    Assert.areEqual(0, install.saved.length);
    Assert.isFalse(install.installer.isInstalled);
  }

  @TestMethod
  public async startsNoDownloadFromAnAddressThatIsntHttpsEvenWithAHash(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const install = new Install(AcpAgentInstallerTests.agent("http://example.com/agent.tar.gz", "0".repeat(64)), directory.resolve("installs"),
      new AcpInstallTools(FakeTar.create(tools.path), null, null));

    const failure = await Assert.throwsAsync(() => install.run(), InstallFailedException);

    Assert.areEqual(Resources.formatAcpAgentArchiveInsecure("Agent"), failure.message);
    Assert.isFalse(install.installer.isInstalled);
    Assert.areEqual(0, install.saved.length);
  }

  @TestMethod
  public async installsAnArchiveThatListsNoHash(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", FakeTar.archive({ "bin/agent": "program" }));
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), null), directory.resolve("installs"),
      new AcpInstallTools(FakeTar.create(tools.path), null, null));

    const folder = await install.run();

    Assert.areEqual("program", readFileSync(join(folder, "bin", "agent"), "utf8"));
  }

  @TestMethod
  public async installsABinaryThatIsNoArchiveAtItsCommandsPath(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/agent.exe", Buffer.from("program"));
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.exe"), null, "1.0.0", ["tools", "agent.exe"]), directory.resolve("installs"),
      new AcpInstallTools(null, null, null), new InstallOptions().withPlatform("win32"));

    Assert.isNull(install.installer.unavailable);
    const folder = await install.run();

    Assert.areEqual("program", readFileSync(join(folder, "tools", "agent.exe"), "utf8"));
  }

  @TestMethod
  public async unpacksAZipAndRefusesOneWithAPathOutsideItsFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const unzip = new AcpInstallTools(null, FakeUnzip.create(tools.path), null);
    await using server = (await LocalHttpServer.start()).serve("/agent.zip", ZipArchive.stored([{ name: "agent", data: "program" }])).serve("/unsafe.zip", ZipArchive.stored([{ name: "../agent", data: "program" }]));
    const safe = new Install(AcpAgentInstallerTests.agent(server.url("/agent.zip"), null, "1.0.0", ["agent"]), directory.resolve("safe"), unzip);
    const unsafe = new Install(AcpAgentInstallerTests.agent(server.url("/unsafe.zip"), null, "1.0.0", ["agent"]), directory.resolve("unsafe"), unzip);

    const folder = await safe.run();
    const failure = await Assert.throwsAsync(() => unsafe.run(), InstallFailedException);

    Assert.areEqual("program", readFileSync(join(folder, "agent"), "utf8"));
    Assert.areEqual(Resources.formatAcpAgentArchiveUnsafe("Agent"), failure.message);
    Assert.areEqual(String.empty, readdirSync(directory.resolve("unsafe")).join(","));
  }

  @TestMethod
  public async refusesAnArchiveThatWontUnpackOrHasNoProgramOrWhoseProgramIsAFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const tar = new AcpInstallTools(FakeTar.create(tools.path), null, null);
    const none = FakeTar.archive({ "other/file": "text" });
    const folderProgram = FakeTar.archive({ "bin/agent/inner": "text" });
    await using server = (await LocalHttpServer.start()).serve("/broken.tar.gz", Buffer.from("not json")).serve("/none.tar.gz", none).serve("/folder.tar.gz", folderProgram)
      .serve("/stopped.tar.gz", none);
    const runner = new AnsweringCommandRunner(new CommandResult(null, null, "", "", true));
    const cases = [
      new ArchiveFailureCase("broken", new Install(AcpAgentInstallerTests.agent(server.url("/broken.tar.gz"), null), directory.resolve("broken"), tar), Resources.formatAcpAgentUnpackFailed("Agent", 9)),
      new ArchiveFailureCase("none", new Install(AcpAgentInstallerTests.agent(server.url("/none.tar.gz"), null), directory.resolve("none"), tar),
        Resources.formatAcpAgentProgramMissing("Agent", join("bin", "agent"))),
      new ArchiveFailureCase("folder", new Install(AcpAgentInstallerTests.agent(server.url("/folder.tar.gz"), null), directory.resolve("folder"), tar),
        Resources.formatAcpAgentProgramMissing("Agent", join("bin", "agent"))),
      new ArchiveFailureCase("stopped", new Install(AcpAgentInstallerTests.agent(server.url("/stopped.tar.gz"), null), directory.resolve("stopped"), tar, new InstallOptions().withRunner(runner)),
        Resources.formatAcpAgentUnpackFailed("Agent", null))
    ];

    for (const { name, install, message } of cases) {
      const failure = await Assert.throwsAsync(() => install.run(), Error);

      Assert.areEqual(message, failure.message, name);
      Assert.areEqual(String.empty, readdirSync(directory.resolve(name)).join(","), name);
    }
    Assert.areEqual("Unpacking Agent took too long.", Resources.formatAcpAgentUnpackFailed("Agent", null));
    Assert.areEqual("Unpacking Agent failed with exit code 9.", Resources.formatAcpAgentUnpackFailed("Agent", 9));
  }

  @TestMethod
  public async refusesAProgramALinkTakesOutsideItsFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    const outside = directory.resolve("outside");
    mkdirSync(outside);
    writeFileSync(join(outside, "agent"), "elsewhere");
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", FakeTar.archive({}));
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), null), directory.resolve("installs"), new AcpInstallTools(TOOL, null, null),
      new InstallOptions().withRunner(new LinkingCommandRunner(outside)));

    const failure = await Assert.throwsAsync(() => install.run(), InstallFailedException);

    Assert.areEqual(Resources.formatAcpAgentArchiveUnsafe("Agent"), failure.message);
    Assert.areEqual(String.empty, readdirSync(directory.resolve("installs")).join(","));
  }

  @TestMethod
  public async movesToTheListedVersionSavesItAndKeepsTheVersionItReplacesUntilTheNextInstall(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const next = AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive), "2.0.0");
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/old.tar.gz"), null), directory.resolve("installs"), new AcpInstallTools(FakeTar.create(tools.path), null, null),
      new InstallOptions().withLatest(next));
    mkdirSync(directory.resolve("installs", "0.9.0"), { recursive: true });
    mkdirSync(directory.resolve("installs", "1.0.0"), { recursive: true });

    Assert.areEqual("1.0.0 2.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
    const folder = await install.run();

    Assert.areEqual(directory.resolve("installs", "2.0.0"), folder);
    Assert.areEqual("1.0.0,2.0.0", readdirSync(directory.resolve("installs")).sort().join(","));
    Assert.areEqual("2.0.0", install.saved.map(t => t.version).join(","));
    Assert.areEqual(join(folder, "bin", "agent"), install.installer.program);
    Assert.areEqual("2.0.0 2.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
  }

  @TestMethod
  public async keepsAFolderOfTheVersionAlreadyThere(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive)), directory.resolve("installs"),
      new AcpInstallTools(FakeTar.create(tools.path), null, null));
    mkdirSync(directory.resolve("installs", "1.0.0", "bin"), { recursive: true });
    writeFileSync(directory.resolve("installs", "1.0.0", "bin", "agent"), "earlier");

    const folder = await install.run();

    Assert.areEqual("earlier", readFileSync(join(folder, "bin", "agent"), "utf8"));
    Assert.areEqual("agent", install.saved.map(t => t.id).join(","));
  }

  @TestMethod
  public async installsAndInstallsAgainBesideAnOldVersionItCantRemove(): Promise<void> {
    if (process.getuid?.() === 0)
      return;
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const installOf = (version: string): Install => new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive), version),
      directory.resolve("installs"), new AcpInstallTools(FakeTar.create(tools.path), null, null));
    const leftFolders = (): readonly string[] => readdirSync(directory.resolve("installs")).map(t => directory.resolve("installs", t)).filter(t => existsSync(join(t, "kept")));
    const old = directory.resolve("installs", "1.0.0");
    mkdirSync(old, { recursive: true });
    writeFileSync(join(old, "kept"), "old");
    const holder = process.platform === "win32" ? await AcpAgentInstallerTests.holdAsync(join(old, "kept")) : null;
    if (Object.isNull(holder))
      chmodSync(old, 0o555);
    let folder: string;
    let next: string;
    try {
      folder = await installOf("2.0.0").run();
      next = await installOf("3.0.0").run();
    }
    finally {
      if (Object.isNull(holder))
        leftFolders().forEach(t => chmodSync(t, 0o755));
      else {
        holder.kill();
        await once(holder, "exit");
      }
    }

    Assert.areEqual(directory.resolve("installs", "2.0.0"), folder);
    Assert.areEqual(directory.resolve("installs", "3.0.0"), next);
    Assert.areEqual("old", leftFolders().map(t => readFileSync(join(t, "kept"), "utf8")).join(","));
  }

  @TestMethod
  public async installsBesideALeftStagingFolderItCantRemoveAndRemovesTheOthers(): Promise<void> {
    if (!LeftStagingFolders.canHold)
      return;
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive)), directory.resolve("installs"),
      new AcpInstallTools(FakeTar.create(tools.path), null, null));
    await using left = await LeftStagingFolders.leaveAsync(directory.resolve("installs"));

    const folder = await install.run();

    Assert.areEqual(directory.resolve("installs", "1.0.0"), folder);
    Assert.areEqual(LeftStagingFolders.held, left.names);
  }

  @TestMethod
  public async saysWhyAFinishedDownloadCouldntBePlacedAndLeavesNoFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const agent = AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive));
    const denied = new CodedError("denied", "EACCES");
    const cases = [
      new SettleFailureCase("plain", () => Promise.reject(denied), `Agent couldn't be moved to ${directory.resolve("plain", "1.0.0")} (EACCES).`),
      new SettleFailureCase("held", () => Promise.reject(new InstallHeldException("held", "EBUSY", new Error("held"))), `Agent couldn't be moved to ${directory.resolve("held", "1.0.0")} because another program holds it (EBUSY).`),
      new SettleFailureCase("bare", () => Promise.reject(new Error("gone")), `Agent couldn't be moved to ${directory.resolve("bare", "1.0.0")}.`)
    ];

    for (const { name, settle, message } of cases) {
      const install = new Install(agent, directory.resolve(name), new AcpInstallTools(FakeTar.create(tools.path), null, null), new InstallOptions().withSettle(settle));

      const failure = await Assert.throwsAsync(() => install.run(), Error);

      Assert.areEqual(message, failure.message, name);
      Assert.isFalse(existsSync(directory.resolve(name, "1.0.0")), name);
      Assert.areEqual(0, install.saved.length, name);
    }
  }

  @TestMethod
  public async saysAnInstallWasCancelledOnlyBeforeItCommits(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const agent = AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive));
    const stopped = new AbortController();
    stopped.abort();
    const before = new Install(agent, directory.resolve("before"), new AcpInstallTools(FakeTar.create(tools.path), null, null));
    const late = new AbortController();
    const after = new Install(agent, directory.resolve("after"), new AcpInstallTools(FakeTar.create(tools.path), null, null), new InstallOptions().withSettle(() => Promise.reject(new Error("gone"))));

    const cancelled = await Assert.throwsAsync(() => before.run(stopped.signal), InstallCancelledException);
    const placed = await Assert.throwsAsync(() => after.run(late.signal, () => late.abort()), Error);

    Assert.areEqual(Resources.formatInstallCancelled("Agent"), cancelled.message);
    Assert.areEqual(String.empty, readdirSync(directory.resolve("before")).join(","));
    Assert.areEqual(`Agent couldn't be moved to ${directory.resolve("after", "1.0.0")}.`, placed.message);
  }

  @TestMethod
  public async cancelsOnceTheDownloadHasFinished(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const agent = AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive));
    const stop = new AbortController();
    const install = new AcpAgentInstaller(agent, directory.resolve("installs"), TARGET, "linux", process.env, new AcpInstallTools(FakeTar.create(tools.path), null, null), REAL_RUNNER,
      renameSync, async (from, to) => renameSync(from, to), () => Promise.resolve(null), async () => undefined);

    const failure = await Assert.throwsAsync(() => install.install((received, total) => {
      if (received === total)
        stop.abort();
    }, stop.signal, () => undefined), Error);

    Assert.areEqual(Resources.formatInstallCancelled("Agent"), failure.message);
    Assert.areEqual(String.empty, readdirSync(directory.resolve("installs")).join(","));
  }

  @TestMethod
  public async namesAFolderItCantWriteTo(): Promise<void> {
    if (process.getuid?.() === 0 || !FolderRefusal.refusesWrites)
      return;
    using directory = new TemporaryDirectory();
    const installs = directory.resolve("installs");
    mkdirSync(installs);
    const install = new Install(AcpAgentInstallerTests.binaryOnly("agent.tar.gz"), installs, new AcpInstallTools(TOOL, null, null));
    AcpAgentInstallerTests.denyWrites(installs);
    let failure: Error;
    try {
      failure = await Assert.throwsAsync(() => install.run(), Error);
    }
    finally {
      AcpAgentInstallerTests.allowWrites(installs);
    }

    Assert.areEqual(Resources.formatAcpAgentFolderNotWritable(installs), failure.message);
  }

  @TestMethod
  public async installsAnNpxPackageThroughTheOwnNpmWithItsScriptsOffAndWithoutItsEntrysVariables(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const npm = new FakeNpm(tools.path, FakeNpm.package("agent-cli", "1.0.0", { "agent-cli": "cli.js" }, ["agent-cli"]));
    const install = new Install(AcpAgentInstallerTests.npx(), directory.resolve("installs"), new AcpInstallTools(null, null, npm.executable),
      new InstallOptions().withPlatform(process.platform).withEnvironment({ ...process.env, PERSON_SETTING: "kept" }));

    const folder = await install.run();

    Assert.areEqual(["install", "--ignore-scripts", "--no-audit", "--no-fund", "--no-save", "--loglevel=error", "--prefix"].join(" "), npm.arguments.slice(0, 7).join(" "));
    Assert.areEqual("agent-cli@1.0.0", npm.arguments.at(-1));
    Assert.areEqual("kept", npm.environment["PERSON_SETTING"]);
    Assert.isUndefined(npm.environment["AGENT_SECRET"]);
    Assert.areEqual(JSON.stringify({ AGENT_SECRET: "from-the-entry" }), JSON.stringify(install.installer.variables));
    const program = join(folder, "node_modules", ".bin", process.platform === "win32" ? "agent-cli.cmd" : "agent-cli");
    Assert.areEqual(program, install.installer.program);
    const command = install.installer.commandOf();
    Assert.isNotNull(command);
    Assert.isTrue(command.arguments.join(" ").includes("--acp"));
  }

  @TestMethod
  public async runsNpmAndAnAgentsShimThroughTheShellOnWindowsAndItsProgramNameElsewhere(): Promise<void> {
    using directory = new TemporaryDirectory();
    const files = FakeNpm.package("agent-cli", "1.0.0", "cli.js", ["agent-cli"]);
    const shim = directory.resolve("npm.cmd");
    writeFileSync(shim, "");
    const answering = new AnsweringCommandRunner(new CommandResult(0, null, "", "", false));
    const windows = new Install(AcpAgentInstallerTests.npx(), directory.resolve("windows"), new AcpInstallTools(null, null, new LocatedExecutable(shim, ExecutableSource.Path)),
      new InstallOptions().withPlatform("win32").withRunner(answering).withEnvironment({ COMSPEC: "C:\\Windows\\System32\\cmd.exe", PATH: directory.path }));

    await Assert.throwsAsync(() => windows.run(), Error);
    mkdirSync(directory.resolve("windows", "1.0.0"), { recursive: true });
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(directory.resolve("windows", "1.0.0", name)), { recursive: true });
      writeFileSync(directory.resolve("windows", "1.0.0", name), text);
    }

    const npmCommand = answering.commands[0];
    const command = windows.installer.commandOf();
    Assert.isDefined(npmCommand);
    Assert.areEqual("C:\\Windows\\System32\\cmd.exe|true", `${npmCommand.executable}|${npmCommand.isVerbatim}`);
    Assert.areEqual(directory.resolve("windows", "1.0.0", "node_modules", ".bin", "agent-cli.cmd"), windows.installer.program);
    Assert.isNotNull(command);
    Assert.areEqual("C:\\Windows\\System32\\cmd.exe|true", `${command.executable}|${command.isVerbatim}`);
    const linux = new Install(AcpAgentInstallerTests.npx(), directory.resolve("windows"), new AcpInstallTools(null, null, TOOL), new InstallOptions().withEnvironment({}));
    Assert.areEqual(directory.resolve("windows", "1.0.0", "node_modules", ".bin", "agent-cli"), linux.installer.program);
  }

  @TestMethod
  public async saysWhyNpmsWorkFailedAndLeavesNothing(): Promise<void> {
    using directory = new TemporaryDirectory();
    const cases = [
      new NpmFailureCase("exit", {}, 7, " no such version \n", Resources.formatAcpAgentNpmFailed("Agent", 7, "no such version")),
      new NpmFailureCase("quiet", {}, 7, "", Resources.formatAcpAgentNpmFailed("Agent", 7, "")),
      new NpmFailureCase("nothing", {}, 0, "", Resources.formatAcpAgentPackageIncomplete("Agent", "agent-cli@1.0.0")),
      new NpmFailureCase("version", FakeNpm.package("agent-cli", "9.9.9", "cli.js", ["agent-cli"]), 0, "", Resources.formatAcpAgentPackageIncomplete("Agent", "agent-cli@1.0.0")),
      new NpmFailureCase("none", FakeNpm.package("agent-cli", "1.0.0", null), 0, "", Resources.formatAcpAgentNoProgram("agent-cli@1.0.0")),
      new NpmFailureCase("missing", FakeNpm.package("agent-cli", "1.0.0", "cli.js"), 0, "", Resources.formatAcpAgentProgramMissing("Agent", join("node_modules", ".bin", process.platform === "win32" ? "agent-cli.cmd" : "agent-cli")))
    ];

    for (const { name, files, exitCode, stderr, message } of cases) {
      mkdirSync(directory.resolve(`${name}-npm`));
      const npm = new FakeNpm(directory.resolve(`${name}-npm`), files, exitCode, stderr);
      const install = new Install(AcpAgentInstallerTests.npx(), directory.resolve(name), new AcpInstallTools(null, null, npm.executable), new InstallOptions().withPlatform(process.platform));

      const failure = await Assert.throwsAsync(() => install.run(), Error);

      Assert.areEqual(message, failure.message, name);
      Assert.areEqual(String.empty, readdirSync(directory.resolve(name)).join(","), name);
    }
    const timedOut = new Install(AcpAgentInstallerTests.npx(), directory.resolve("timed"), new AcpInstallTools(null, null, TOOL), new InstallOptions().withRunner(new AnsweringCommandRunner(new CommandResult(null, null, "", "", true))));
    Assert.areEqual(Resources.formatAcpAgentNpmFailed("Agent", null, ""), (await Assert.throwsAsync(() => timedOut.run(), InstallFailedException)).message);
    Assert.areEqual("npm took too long to install Agent.", Resources.formatAcpAgentNpmFailed("Agent", null, ""));
    Assert.areEqual("npm couldn't install Agent: exit code 7. no such version", Resources.formatAcpAgentNpmFailed("Agent", 7, "no such version"));
  }

  @TestMethod
  public async picksTheOneProgramAPackageNamesAndRefusesWhenItCant(): Promise<void> {
    const cases = [
      new PackageProgramCase("string", "agent-cli", "cli.js", "agent-cli"),
      new PackageProgramCase("scoped string", "@acme/agent-cli", "cli.js", "agent-cli"),
      new PackageProgramCase("single", "agent-cli", { other: "cli.js" }, "other"),
      new PackageProgramCase("scoped key", "agent-cli", { "@acme/other": "cli.js" }, "other"),
      new PackageProgramCase("many", "agent-cli", { other: "a.js", "agent-cli": "b.js" }, "agent-cli"),
      new PackageProgramCase("many, none named", "agent-cli", { one: "a.js", two: "b.js" }, null),
      new PackageProgramCase("no bin", "agent-cli", undefined, null),
      new PackageProgramCase("null bin", "agent-cli", null, null),
      new PackageProgramCase("number", "agent-cli", 7, null),
      new PackageProgramCase("unsafe name", "agent-cli", { "a b": "cli.js" }, null)
    ];

    for (const { label, name, bin, expected } of cases) {
      using directory = new TemporaryDirectory();
      using tools = new TemporaryDirectory();
      const programs = Object.isNull(expected) ? [] : [expected];
      const npm = new FakeNpm(tools.path, FakeNpm.package(name, "1.0.0", bin, programs));
      const install = new Install(AcpAgentInstallerTests.npx(`${name}@1.0.0`), directory.resolve("installs"), new AcpInstallTools(null, null, npm.executable), new InstallOptions().withPlatform(process.platform));

      if (Object.isNull(expected)) {
        Assert.areEqual(Resources.formatAcpAgentNoProgram(`${name}@1.0.0`), (await Assert.throwsAsync(() => install.run(), InstallFailedException)).message, label);
        continue;
      }
      const folder = await install.run();
      Assert.areEqual(join(folder, "node_modules", ".bin", process.platform === "win32" ? `${expected}.cmd` : expected), install.installer.program, label);
    }
  }

  @TestMethod
  public async saysWhyAnAgentCantInstallBeforeItTries(): Promise<void> {
    using directory = new TemporaryDirectory();
    const cases = [
      new InstallRefusalCase("raw", AcpAgentInstallerTests.binaryOnly("agent.exe"), new AcpInstallTools(null, null, null), TARGET, null),
      new InstallRefusalCase("no extension", AcpAgentInstallerTests.binaryOnly("agent"), new AcpInstallTools(null, null, null), TARGET, null),
      new InstallRefusalCase("tar", AcpAgentInstallerTests.binaryOnly("agent.tar.gz"), new AcpInstallTools(TOOL, null, null), TARGET, null),
      new InstallRefusalCase("tar with a query", AcpAgentInstallerTests.binaryOnly("AGENT.TGZ?download=1"), new AcpInstallTools(TOOL, null, null), TARGET, null),
      new InstallRefusalCase("no tar", AcpAgentInstallerTests.binaryOnly("agent.tar.gz"), new AcpInstallTools(null, TOOL, TOOL), TARGET, Resources.formatAcpAgentNoExtractor("Agent")),
      new InstallRefusalCase("zip", AcpAgentInstallerTests.binaryOnly("agent.zip"), new AcpInstallTools(null, TOOL, null), TARGET, null),
      new InstallRefusalCase("no unzip", AcpAgentInstallerTests.binaryOnly("agent.zip"), new AcpInstallTools(TOOL, null, TOOL), TARGET, Resources.formatAcpAgentNoExtractor("Agent")),
      new InstallRefusalCase("npm", AcpAgentInstallerTests.npx(), new AcpInstallTools(null, null, TOOL), TARGET, null),
      new InstallRefusalCase("scoped npm", AcpAgentInstallerTests.npx("@acme/agent@1.2.3-beta.1"), new AcpInstallTools(null, null, TOOL), TARGET, null),
      new InstallRefusalCase("no npm", AcpAgentInstallerTests.npx(), new AcpInstallTools(TOOL, TOOL, null), TARGET, Resources.formatAcpAgentNoNpm("Agent")),
      new InstallRefusalCase("tag", AcpAgentInstallerTests.npx("agent@latest"), new AcpInstallTools(null, null, TOOL), TARGET, Resources.formatAcpAgentPackageRefused("Agent", "agent@latest")),
      new InstallRefusalCase("no version", AcpAgentInstallerTests.npx("agent"), new AcpInstallTools(null, null, TOOL), TARGET, Resources.formatAcpAgentPackageRefused("Agent", "agent")),
      new InstallRefusalCase("flag", AcpAgentInstallerTests.npx("--global@1.0.0"), new AcpInstallTools(null, null, TOOL), TARGET, Resources.formatAcpAgentPackageRefused("Agent", "--global@1.0.0")),
      new InstallRefusalCase("git", AcpAgentInstallerTests.npx("git+https://example.com/agent.git"), new AcpInstallTools(null, null, TOOL), TARGET, Resources.formatAcpAgentPackageRefused("Agent", "git+https://example.com/agent.git")),
      new InstallRefusalCase("too long", AcpAgentInstallerTests.npx(`${"a".repeat(257)}@1.0.0`), new AcpInstallTools(null, null, TOOL), TARGET, Resources.formatAcpAgentPackageRefused("Agent", `${"a".repeat(257)}@1.0.0`)),
      new InstallRefusalCase("uvx", AcpAgentInstallerTests.uvx(), new AcpInstallTools(TOOL, TOOL, TOOL), TARGET, Resources.formatAcpAgentUvx("Agent")),
      new InstallRefusalCase("no build", new AcpRegistryAgent("agent", "Agent", "1.0.0", "", null, new Map(), null, null), new AcpInstallTools(TOOL, TOOL, TOOL), TARGET, Resources.formatAcpAgentNoBuild("Agent")),
      new InstallRefusalCase("another computer", AcpAgentInstallerTests.binaryOnly("agent.exe"), new AcpInstallTools(TOOL, TOOL, TOOL), "windows-aarch64", Resources.formatAcpAgentNoBuild("Agent")),
      new InstallRefusalCase("no target", AcpAgentInstallerTests.binaryOnly("agent.exe"), new AcpInstallTools(TOOL, TOOL, TOOL), null, Resources.formatAcpAgentNoBuild("Agent"))
    ];

    const missing: ReadonlyMap<string, string> = new Map([["no tar", "tar"], ["no unzip", "unzip"], ["no npm", "npm"]]);

    for (const { label, agent, tools, target, reason } of cases) {
      const install = new Install(agent, directory.resolve(label), tools, new InstallOptions().withTarget(target));

      Assert.areEqual(String(missing.get(label) ?? null), String(install.installer.missingTool), label);

      Assert.areEqual(String(reason), String(AcpAgentInstaller.refusalOf(agent, target, tools)), label);
      Assert.areEqual(String(reason), String(install.installer.unavailable), label);
      if (!Object.isNull(reason))
        Assert.areEqual(reason, (await Assert.throwsAsync(() => install.run(), Error)).message, label);
    }
  }

  @TestMethod
  public async hasNoVariablesForAnEntryItCantInstallAndNoUnavailableReasonOrMissingToolOnceInstalled(): Promise<void> {
    using directory = new TemporaryDirectory();
    const install = new Install(AcpAgentInstallerTests.uvx(), directory.resolve("installs"), new AcpInstallTools(null, null, null));
    mkdirSync(directory.resolve("installs", "1.0.0"), { recursive: true });

    Assert.areEqual("{}", JSON.stringify(install.installer.variables));
    Assert.isNull(install.installer.program);
    Assert.isNull(install.installer.commandOf());
    Assert.isNull(install.installer.unavailable);
    const zipped = new Install(AcpAgentInstallerTests.binaryOnly("agent.zip"), directory.resolve("zipped"), new AcpInstallTools(null, null, null));
    Assert.areEqual("unzip", zipped.installer.missingTool);
    mkdirSync(directory.resolve("zipped", "1.0.0"), { recursive: true });
    Assert.isNull(zipped.installer.missingTool);
  }

  @TestMethod
  public async installsTheVersionItHasWhenTheListCantBeRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    using tools = new TemporaryDirectory();
    const archive = FakeTar.archive({ "bin/agent": "new" });
    await using server = (await LocalHttpServer.start()).serve("/agent.tar.gz", archive);
    const install = new Install(AcpAgentInstallerTests.agent(server.url("/agent.tar.gz"), hashOf(archive)), directory.resolve("installs"), new AcpInstallTools(FakeTar.create(tools.path), null, null),
      new InstallOptions().withLatest(null));

    Assert.areEqual("null 1.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
    Assert.areEqual(directory.resolve("installs", "1.0.0"), await install.run());
  }

  @TestMethod
  public async readsNoListWhenTheLatestIsntChecked(): Promise<void> {
    using directory = new TemporaryDirectory();
    const install = new Install(AcpAgentInstallerTests.agent("https://example.invalid/agent.tar.gz", null), directory.resolve("installs"), new AcpInstallTools(null, null, null),
      new InstallOptions().withLatest(AcpAgentInstallerTests.agent("https://example.invalid/agent.tar.gz", null, "2.0.0")));
    mkdirSync(directory.resolve("installs", "1.0.0"), { recursive: true });

    Assert.areEqual("1.0.0 null", AcpAgentInstallerTests.versions(await install.installer.readVersions(false)));
    Assert.areEqual(0, install.latestReads);
    Assert.areEqual("1.0.0 2.0.0", AcpAgentInstallerTests.versions(await install.installer.readVersions(true)));
    Assert.areEqual(1, install.latestReads);
  }

  private static versions(versions: ProviderKindVersions): string {
    return `${versions.installed} ${versions.latest}`;
  }

  private static async holdAsync(file: string): Promise<ChildProcess> {
    const holder = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", AcpAgentInstallerTests.HOLD],
      { env: { ...process.env, TEAMRUN_HELD_FILE: file }, stdio: ["ignore", "pipe", "ignore"] });
    const first: unknown[] = await Promise.race([once(holder.stdout, "data"), once(holder, "exit")]);
    Assert.areEqual("held", String(first[0]).trim());
    return holder;
  }

  private static denyWrites(folder: string): void {
    if (process.platform === "win32")
      FolderRefusal.refuseWrites(folder);
    else
      chmodSync(folder, 0o555);
  }

  private static allowWrites(folder: string): void {
    if (process.platform === "win32")
      FolderRefusal.allowWrites(folder);
    else
      chmodSync(folder, 0o755);
  }
}
