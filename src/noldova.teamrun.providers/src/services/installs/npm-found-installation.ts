/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ILog, type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { InstallCancelledException } from "../../exceptions/install-cancelled.exception.js";
import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import type { NpmRelease } from "../../models/npm-release.js";
import { Resources } from "../../resources.js";
import { AcpCommandLine } from "../acp/acp-command-line.js";
import type { CommandRunner } from "../process/command-runner.js";
import { NpmGlobalPackage } from "./npm-global-package.js";
import { NpmOutput } from "./npm-output.js";
import { NpmReleaseChannel } from "./npm-release-channel.js";

export class NpmFoundInstallation implements IProviderKindInstallation {
  private readonly inner: IProviderKindInstallation;
  private readonly displayName: string;
  private readonly packageName: string;
  private readonly platform: string;
  private readonly locateNpm: () => LocatedExecutable | null;
  private readonly runner: CommandRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly installTimeout: number;
  private readonly registryTimeout: number;
  private readonly channel: NpmReleaseChannel;
  private readonly log: ILog | null;

  public constructor(inner: IProviderKindInstallation, displayName: string, packageName: string, platform: string, locateNpm: () => LocatedExecutable | null,
    runner: CommandRunner, environment: NodeJS.ProcessEnv, registry: string, installTimeout: number, registryTimeout: number, major: string | null = null,
    log: ILog | null = null) {
    this.inner = inner;
    this.displayName = displayName;
    this.packageName = packageName;
    this.platform = platform;
    this.locateNpm = locateNpm;
    this.runner = runner;
    this.environment = environment;
    this.installTimeout = installTimeout;
    this.registryTimeout = registryTimeout;
    this.channel = new NpmReleaseChannel(displayName, packageName, registry, major);
    this.log = log;
  }

  public get isNpmInstall(): boolean {
    return !Object.isNull(this.found());
  }

  public get unavailable(): string | null {
    return this.inner.unavailable;
  }

  public get missingTool(): string | null {
    return this.inner.missingTool;
  }

  public get isInstalled(): boolean {
    return this.inner.isInstalled;
  }

  public get foundPath(): string | null {
    return this.inner.foundPath ?? null;
  }

  public get notInstalledReason(): string | null {
    return this.inner.notInstalledReason ?? null;
  }

  public get comesWithTeamRun(): boolean {
    return !this.isNpmInstall && this.inner.comesWithTeamRun === true;
  }

  public get replacesFilesInPlace(): boolean {
    return this.isNpmInstall;
  }

  public get updatesWhenUnused(): boolean {
    return this.inner.updatesWhenUnused === true;
  }

  public async readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    const found = this.found();
    if (Object.isNull(found))
      return this.inner.readVersions(checksLatest);
    const [versions, latest] = await Promise.all([
      this.inner.readVersions(false),
      checksLatest ? this.channel.readLatestAsync(AbortSignal.timeout(this.registryTimeout)).catch(() => null) : null
    ]);
    return new ProviderKindVersions(versions.installed ?? found.readVersion(), latest?.version ?? null, versions.notice, latest?.isWithdrawn ?? false);
  }

  public async install(progress: (received: number, total: number) => void, signal: AbortSignal, commit: () => void = () => undefined,
    chosen: (version: string, isWithdrawn?: boolean) => void = () => undefined): Promise<string> {
    const found = this.found();
    if (Object.isNull(found))
      return this.inner.install(progress, signal, commit, chosen);
    const npm = this.locateNpm();
    if (Object.isNull(npm))
      throw new InstallFailedException(Resources.formatNpmUpdateNoNpm(this.displayName));
    let latest: NpmRelease;
    try {
      latest = await this.channel.readLatestAsync(signal);
    }
    catch (error) {
      if (signal.aborted)
        throw new InstallCancelledException(Resources.formatInstallCancelled(this.displayName), error);
      throw error;
    }
    const version = latest.version;
    chosen(version, latest.isWithdrawn);
    commit();
    const args = [...Resources.npmGlobalInstallArguments, Resources.acpNpmPrefixArgument, found.prefix, `${found.name}${Resources.acpNpmVersionSeparator}${version}`];
    const result = await this.runner.run(AcpCommandLine.of(this.platform, this.environment, {}, npm.path, args), this.environment, this.installTimeout);
    if (!result.succeeded) {
      const exitCode = result.timedOut ? null : result.exitCode;
      this.log?.write(Resources.formatNpmUpdateOutput(this.displayName, version, exitCode, `${result.stderr}${result.stdout}`.trim()));
      throw new InstallFailedException(Resources.formatNpmUpdateFailed(exitCode, new NpmOutput(result.stderr).reason));
    }
    const now = found.readVersion();
    if (now !== version)
      throw new InstallFailedException(Resources.formatNpmUpdateNotTaken(this.displayName, version, found.prefix, now));
    return found.path;
  }

  private found(): NpmGlobalPackage | null {
    const path = this.inner.foundPath ?? null;
    return Object.isNull(path) ? null : NpmGlobalPackage.find(path, this.packageName, this.platform);
  }
}
