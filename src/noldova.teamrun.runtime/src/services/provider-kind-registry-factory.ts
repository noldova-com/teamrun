/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import {
  type ILog, type IProviderApiKeys, type IProviderKindInstallation, type ISharedMcpSecrets, type ITimer, ProviderKindRegistry
} from "@noldova/teamrun.core";
import {
  AcpAgentCatalog,
  AcpInstallTools,
  AcpRegistryAgent,
  AcpRegistryIcons,
  AcpRegistrySource,
  AgentSdkQueryFactory,
  AntigravityAdapter,
  AntigravityInstaller,
  AntigravityReleaseChannel,
  AppServerClientInfo,
  ClaudeAdapter,
  ClaudeInstaller,
  CodexAdapter,
  CodexAppServerDownload,
  CodexAppServerProgram,
  CodexInstaller,
  CommandLineTool,
  CommandRunner,
  CopilotAdapter,
  CopilotInstaller,
  CursorAdapter,
  CursorInstaller,
  CursorRelease,
  ExecutableLocator,
  ExecutableVersionReader,
  FoundProgramInstallation,
  FxAdapter,
  GeneralAcpAdapter,
  GrokAdapter,
  LocalAdapter,
  MuseAdapter,
  GrokInstaller,
  InstallRename,
  type IProcessStarter,
  type LocatedExecutable,
  NpmFoundInstallation,
  UpdateHints,
  OpencodeAdapter,
  PiAdapter,
  ProcessCommand,
  ProviderTimings,
  Resources as ProviderResources,
  UsualFolder
} from "@noldova/teamrun.providers";

import type { IProviderKindRegistryFactory } from "../interfaces/i-provider-kind-registry-factory.js";
import { Resources } from "../resources.js";

export class ProviderKindRegistryFactory implements IProviderKindRegistryFactory {
  private readonly baseEnvironment: NodeJS.ProcessEnv;
  private readonly locator: ExecutableLocator;

  public constructor(baseEnvironment: NodeJS.ProcessEnv, locator: ExecutableLocator) {
    this.baseEnvironment = baseEnvironment;
    this.locator = locator;
  }

  public static fromProcess(): ProviderKindRegistryFactory {
    return new ProviderKindRegistryFactory(process.env, ExecutableLocator.fromProcess());
  }

  public create(productVersion: string, dataDirectory: string, starter: IProcessStarter, log: ILog | null = null,
    apiKeys: IProviderApiKeys | null = null, readStepLimit?: () => number | null, timer?: ITimer): ProviderKindRegistry {
    const registry = new ProviderKindRegistry();
    const timings = ProviderTimings.createDefault();
    const runner = new CommandRunner(starter);
    const clientInfo = new AppServerClientInfo(Resources.clientName, Resources.clientTitle, productVersion);
    const versionReader = new ExecutableVersionReader(runner, timings.versionTimeout);
    const renames = new InstallRename(process.platform, renameSync);
    const settle = renames.moveAsync.bind(renames);
    const launchDirectory = join(dataDirectory, ...Resources.providerLaunchSegments);
    const tool = (kind: string, locate: () => LocatedExecutable | null, posixCommand: string, windowsCommand: string | null, subscribeUrl: string | null,
      hint: (path: string) => string | null, environment: NodeJS.ProcessEnv = this.baseEnvironment): CommandLineTool =>
      new CommandLineTool(kind, locate, versionReader, environment, CommandLineTool.installCommandFor(process.platform, posixCommand, windowsCommand), subscribeUrl,
        hint);
    const hints = (npmPackage: string | null, npmCommand: string | null, otherwise: string | null) => (path: string): string | null =>
      UpdateHints.of(path, process.platform, npmPackage, npmCommand, otherwise);
    const fromNpm = (installation: IProviderKindInstallation, displayName: string, packageName: string, major: string | null = null): NpmFoundInstallation =>
      new NpmFoundInstallation(installation, displayName, packageName, process.platform, this.locator.locateNpm.bind(this.locator), runner, this.baseEnvironment,
        ProviderResources.npmRegistryAddress, ProviderResources.npmUpdateTimeout, Resources.releaseChannelTimeout, major, log);
    const codexCommand = ProviderKindRegistryFactory.toCommand(this.locator.locateCodex(null));
    const codexServerProgram = new CodexAppServerProgram(runner, versionReader, new CodexAppServerDownload(join(dataDirectory, ...Resources.codexAppServerSegments),
      ProviderResources.codexAppServerReleaseAddress, CodexInstaller.targetOf(process.platform, process.arch), process.platform, this.locator.locateTar(), runner,
      Resources.codexUnpackTimeout, log), timings.versionTimeout, log);
    const codexInstaller = new CodexInstaller(() => this.locator.locateCodex(null), versionReader, this.baseEnvironment, ProviderResources.codexReleaseChannels,
      UsualFolder.of(this.baseEnvironment, ProviderResources.codexHomeVariable, ProviderResources.codexHomeFolderName), this.locator.codexInstallDirectory(),
      CodexInstaller.targetOf(process.platform, process.arch), process.platform, this.locator.locateTar(), runner, CodexInstaller.programOf, symlinkSync,
      renameSync, settle, Resources.codexUnpackTimeout, Resources.releaseChannelTimeout, codexServerProgram);
    registry.register(new CodexAdapter(codexCommand, this.baseEnvironment, clientInfo, starter, timings, versionReader, undefined,
      () => ProviderKindRegistryFactory.toCommand(this.locator.locateCodex(null)),
      fromNpm(codexInstaller, ProviderResources.codexDisplayName, ProviderResources.codexNpmPackage), log, undefined, undefined, undefined, codexServerProgram,
      apiKeys),
      tool(ProviderResources.codexKindId, () => this.locator.locateCodex(null), ProviderResources.codexPosixInstallCommand, ProviderResources.codexWindowsInstallCommand,
        ProviderResources.codexSubscribeUrl, UpdateHints.unlessOwn(codexInstaller, null, hints(ProviderResources.codexNpmPackage, null, ProviderResources.updateAsInstalledHint))));
    const claudeInstaller = new ClaudeInstaller(() => this.locator.locateClaude(null), versionReader, this.baseEnvironment, ProviderResources.claudeReleaseChannel,
      join(dataDirectory, ...Resources.claudeInstallSegments),
      ClaudeInstaller.targetOf(process.platform, process.arch, ProviderResources.muslLoaderPaths.some(t => existsSync(t))), runner, ClaudeInstaller.programOf,
      Resources.releaseChannelTimeout);
    registry.register(new ClaudeAdapter(
      ProviderKindRegistryFactory.toCommand(this.locator.locateClaude(null)),
      this.baseEnvironment,
      productVersion,
      new AgentSdkQueryFactory(starter),
      runner,
      versionReader,
      timings,
      undefined,
      () => ProviderKindRegistryFactory.toCommand(this.locator.locateClaude(null)),
      fromNpm(claudeInstaller, ProviderResources.claudeDisplayName, ProviderResources.claudeNpmPackage), undefined, log, undefined, apiKeys,
      join(dataDirectory, ...Resources.claudeKeySegments), undefined, readStepLimit),
      tool(ProviderResources.claudeKindId, () => this.locator.locateClaude(null), ProviderResources.claudePosixInstallCommand, ProviderResources.claudeWindowsInstallCommand,
        ProviderResources.claudeSubscribeUrl, UpdateHints.unlessOwn(claudeInstaller, null, hints(ProviderResources.claudeNpmPackage, null,
          ProviderResources.formatUpdateWith(ProviderResources.claudeSelfUpdateCommand)))));
    const grokInstaller = new GrokInstaller(() => this.locator.locateGrok(null), versionReader, this.baseEnvironment, ProviderResources.npmRegistryAddress,
      GrokInstaller.targetOf(process.platform, process.arch), this.locator.grokInstallDirectory(), process.platform, this.locator.locateTar(), runner, GrokInstaller.programOf,
      symlinkSync, renameSync, settle, Resources.grokUnpackTimeout, Resources.releaseChannelTimeout);
    registry.register(new GrokAdapter(ProviderKindRegistryFactory.toCommand(this.locator.locateGrok(null)), this.baseEnvironment,
      join(dataDirectory, ...Resources.grokProfileSegments), clientInfo, starter, timings, timer, undefined,
      () => ProviderKindRegistryFactory.toCommand(this.locator.locateGrok(null)), log, grokInstaller, undefined, launchDirectory),
      tool(ProviderResources.grokKindId, () => this.locator.locateGrok(null), ProviderResources.grokPosixInstallCommand, ProviderResources.grokWindowsInstallCommand,
        ProviderResources.grokSubscribeUrl, UpdateHints.unlessOwn(grokInstaller, null, hints(null, null,
          ProviderResources.formatUpdateWith(ProviderResources.grokSelfUpdateCommand)))));
    const copilotDirectory = this.locator.copilotInstallDirectory(join(dataDirectory, ...Resources.copilotInstallSegments));
    const locateCopilot = (): LocatedExecutable | null => this.locator.locateCopilot(null, copilotDirectory);
    const copilotInstaller = new CopilotInstaller(locateCopilot, versionReader, this.baseEnvironment, ProviderResources.copilotReleaseChannel, copilotDirectory,
      CopilotInstaller.targetOf(process.platform, process.arch, ProviderResources.muslLoaderPaths.some(t => existsSync(t))), process.platform,
      this.locator.locateTar(), runner, CopilotInstaller.programOf, renameSync, settle,
      Resources.copilotUnpackTimeout, Resources.releaseChannelTimeout);
    registry.register(new CopilotAdapter(ProviderKindRegistryFactory.toCommand(locateCopilot()), this.baseEnvironment,
      join(dataDirectory, ...Resources.copilotWorkSegments), clientInfo, starter, timings, timer, log,
      () => ProviderKindRegistryFactory.toCommand(locateCopilot()),
      fromNpm(copilotInstaller, ProviderResources.copilotDisplayName, ProviderResources.copilotNpmPackage)),
      tool(ProviderResources.copilotKindId, locateCopilot, ProviderResources.copilotPosixInstallCommand,
        ProviderResources.copilotWindowsInstallCommand, ProviderResources.copilotSubscribeUrl, UpdateHints.unlessOwn(copilotInstaller, null, hints(ProviderResources.copilotNpmPackage,
          null, ProviderResources.formatUpdateWith(ProviderResources.copilotSelfUpdateCommand)))));
    const locateOpencode = (): LocatedExecutable | null => this.locator.locateOpencode(null);
    registry.register(new OpencodeAdapter(ProviderKindRegistryFactory.toCommand(locateOpencode()), this.baseEnvironment,
      join(dataDirectory, ...Resources.opencodeProfileSegments), clientInfo, starter, timings, timer, undefined,
      () => ProviderKindRegistryFactory.toCommand(locateOpencode()), log,
      fromNpm(new FoundProgramInstallation(locateOpencode, ProviderResources.opencodeDisplayName), ProviderResources.opencodeDisplayName,
        ProviderResources.opencodeNpmPackage, ProviderResources.opencodeNpmMajor), launchDirectory),
      tool(ProviderResources.opencodeKindId, locateOpencode, ProviderResources.opencodePosixInstallCommand, ProviderResources.opencodeWindowsInstallCommand,
        ProviderResources.opencodeSubscribeUrl, hints(ProviderResources.opencodeNpmPackage, null, ProviderResources.formatUpdateWith(ProviderResources.opencodeSelfUpdateCommand))));
    const cursorDirectory = join(dataDirectory, ...Resources.cursorInstallSegments);
    const locateCursor = (): LocatedExecutable | null => this.locator.locateCursor(null, cursorDirectory);
    const cursorInstaller = new CursorInstaller(locateCursor, versionReader, this.baseEnvironment, CursorRelease.find(process.platform, process.arch), cursorDirectory,
      process.platform, this.locator.locateTar(), runner, CursorInstaller.programOf, renameSync, settle, Resources.cursorUnpackTimeout);
    registry.register(new CursorAdapter(ProviderKindRegistryFactory.toCommand(locateCursor()), this.baseEnvironment,
      join(dataDirectory, ...Resources.cursorProfileSegments), clientInfo, starter, timings, timer, undefined,
      () => ProviderKindRegistryFactory.toCommand(locateCursor()), log, undefined, cursorInstaller),
      tool(ProviderResources.cursorKindId, locateCursor, ProviderResources.cursorPosixInstallCommand, ProviderResources.cursorWindowsInstallCommand,
        ProviderResources.cursorSubscribeUrl, UpdateHints.unlessOwn(cursorInstaller, ProviderResources.comesWithTeamRunHint, hints(null, null,
          ProviderResources.formatUpdateWith(ProviderResources.cursorSelfUpdateCommand)))));
    const locateFx = (): LocatedExecutable | null => this.locator.locateFx(null, this.baseEnvironment[ProviderResources.fxInstallDirectoryVariable] ?? null);
    registry.register(new FxAdapter(ProviderKindRegistryFactory.toCommand(locateFx()), this.baseEnvironment, clientInfo, starter, timings,
      timer, undefined, () => ProviderKindRegistryFactory.toCommand(locateFx()), log, undefined, launchDirectory),
      tool(ProviderResources.fxKindId, locateFx, ProviderResources.fxInstallCommand, null, ProviderResources.fxSubscribeUrl,
        hints(null, null, ProviderResources.formatUpdateWith(ProviderResources.fxSelfUpdateCommand))));
    const antigravityDirectory = join(dataDirectory, ...Resources.antigravityInstallSegments);
    const antigravityRelease = AntigravityReleaseChannel.readerFor(ProviderResources.antigravityFeedAddress, process.platform, process.arch,
      ProviderResources.muslLoaderPaths.some(t => existsSync(t)), Resources.releaseChannelTimeout);
    const antigravityInstaller = new AntigravityInstaller(antigravityRelease, antigravityDirectory, this.locator.locateTar(), process.platform, runner,
      Resources.antigravityUnpackTimeout);
    registry.register(new AntigravityAdapter(this.locator.locateAntigravityServers.bind(this.locator, antigravityDirectory), antigravityInstaller, process.platform,
      this.baseEnvironment, join(dataDirectory, ...Resources.antigravityProfileSegments), join(dataDirectory, ...Resources.antigravityTempSegments), clientInfo,
      starter, timings, timer, log));
    const locatePi = (): LocatedExecutable | null => this.locator.locatePi(null);
    registry.register(new PiAdapter(ProviderKindRegistryFactory.toCommand(locatePi()), this.baseEnvironment,
      join(dataDirectory, ...Resources.piExtensionSegments), starter, runner, timings, versionReader,
      () => ProviderKindRegistryFactory.toCommand(locatePi()), undefined, undefined,
      fromNpm(new FoundProgramInstallation(locatePi, ProviderResources.piDisplayName), ProviderResources.piDisplayName, ProviderResources.piNpmPackage),
      apiKeys, join(dataDirectory, ...Resources.piKeySegments)),
      tool(ProviderResources.piKindId, locatePi, ProviderResources.piPosixInstallCommand, ProviderResources.piWindowsInstallCommand, null,
        hints(ProviderResources.piNpmPackage, null, ProviderResources.formatUpdateWith(ProviderResources.piSelfUpdateCommand))));
    const locateMuse = (): LocatedExecutable | null => this.locator.locateMuse(null, this.baseEnvironment[ProviderResources.museInstallDirectoryVariable] ?? null);
    registry.register(new MuseAdapter(null, this.baseEnvironment, UsualFolder.home(this.baseEnvironment), clientInfo, starter,
      timings, () => ProviderKindRegistryFactory.toCommand(locateMuse()), timer, log, undefined, launchDirectory),
      tool(ProviderResources.museKindId, locateMuse, ProviderResources.musePosixInstallCommand, ProviderResources.museWindowsInstallCommand, ProviderResources.museSubscribeUrl,
        hints(null, null, ProviderResources.updatesItselfHint)));
    registry.register(new LocalAdapter(this.baseEnvironment, starter, clientInfo));

    return registry;
  }

  public createAcpCatalog(productVersion: string, dataDirectory: string, starter: IProcessStarter, secrets: ISharedMcpSecrets, log: ILog | null = null,
    timer?: ITimer): AcpAgentCatalog {
    const folder = join(dataDirectory, Resources.acpAgentsFolderName);
    const timings = ProviderTimings.createDefault();
    const clientInfo = new AppServerClientInfo(Resources.clientName, Resources.clientTitle, productVersion);
    const renames = new InstallRename(process.platform, renameSync);
    const launchDirectory = join(dataDirectory, ...Resources.providerLaunchSegments);
    return new AcpAgentCatalog(
      new AcpRegistrySource(ProviderResources.acpRegistryUrl, join(folder, Resources.acpRegistryFileName), ProviderResources.acpRegistryMaxAge, Resources.acpRegistryTimeout),
      new AcpRegistryIcons(join(folder, Resources.acpIconsFolderName), Resources.acpRegistryTimeout), join(folder, Resources.acpInstallsFolderName),
      AcpRegistryAgent.targetOf(process.platform, process.arch), process.platform, this.baseEnvironment, launchDirectory,
      new AcpInstallTools(this.locator.locateTar(), this.locator.locateUnzip(), this.locator.locateNpm()), new CommandRunner(starter), renameSync, renames.moveAsync.bind(renames), secrets,
      (agent, installation) => new GeneralAcpAdapter(agent, installation, clientInfo, starter, timings, log, timer));
  }

  private static toCommand(executable: LocatedExecutable | null): ProcessCommand | null {
    return Object.isNull(executable) ? null : executable.toCommand();
  }
}
