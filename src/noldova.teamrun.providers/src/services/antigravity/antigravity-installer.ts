/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import "@noldova/context.core";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { InstallCancelledException } from "../../exceptions/install-cancelled.exception.js";
import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import { ReleaseFile } from "../../models/release-file.js";
import { Resources } from "../../resources.js";
import { InstallStaging } from "../installs/install-staging.js";
import { ReleaseDownload } from "../installs/release-download.js";
import { FailureDescriber } from "../failure-describer.js";
import type { CommandRunner } from "../process/command-runner.js";

export class AntigravityInstaller implements IProviderKindInstallation {
  private readonly readRelease: (() => Promise<AntigravityRelease>) | null;
  private readonly installDirectory: string;
  private readonly extractor: LocatedExecutable | null;
  private readonly platform: string;
  private readonly runner: CommandRunner;
  private readonly unpackTimeout: number;

  public constructor(readRelease: (() => Promise<AntigravityRelease>) | null, installDirectory: string, extractor: LocatedExecutable | null, platform: string,
    runner: CommandRunner, unpackTimeout: number) {
    this.readRelease = readRelease;
    this.installDirectory = installDirectory;
    this.extractor = extractor;
    this.platform = platform;
    this.runner = runner;
    this.unpackTimeout = unpackTimeout;
  }

  public get unavailable(): string | null {
    if (Object.isNull(this.readRelease))
      return Resources.antigravityNoRelease;
    return this.lacksTar ? Resources.antigravityNoTar : null;
  }

  public get missingTool(): string | null {
    return !Object.isNull(this.readRelease) && this.lacksTar ? Resources.tarCommandName : null;
  }

  public get isInstalled(): boolean {
    return !Object.isNull(this.readRelease) && !Object.isNull(AntigravityRelease.installedVersion(this.installDirectory, this.platform));
  }

  public async readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    const installed = this.isInstalled ? AntigravityRelease.installedVersion(this.installDirectory, this.platform) : null;
    if (!checksLatest || Object.isNull(this.readRelease))
      return new ProviderKindVersions(installed, null);
    try {
      return new ProviderKindVersions(installed, (await this.readRelease()).version);
    }
    catch (error) {
      return new ProviderKindVersions(installed, null, Resources.formatAntigravityCheckFailed(FailureDescriber.describe(error)));
    }
  }

  public async install(progress: (received: number, total: number) => void, signal: AbortSignal, _commit: () => void = () => undefined,
    chosen: (version: string, isWithdrawn?: boolean) => void = () => undefined): Promise<string> {
    const readRelease = this.readRelease;
    if (Object.isNull(readRelease))
      throw new InstallFailedException(Resources.antigravityNoRelease);
    if (this.lacksTar)
      throw new InstallFailedException(Resources.antigravityNoTar);
    const release = await readRelease();
    chosen(release.version);
    const target = join(this.installDirectory, release.version);
    const program = join(target, release.programName);
    if (existsSync(program))
      return program;
    if (existsSync(target))
      throw new InstallFailedException(Resources.formatAntigravityIncomplete(target));
    const staging = InstallStaging.open(this.installDirectory);
    try {
      const unpacked = join(staging, release.version);
      mkdirSync(unpacked);
      const placed = join(unpacked, release.programName);
      if (Object.isNull(this.extractor) || this.platform === Resources.windowsPlatform)
        await AntigravityInstaller.download(release, placed, progress, signal);
      else
        await this.unpack(this.extractor, release, staging, placed, progress, signal);
      signal.throwIfAborted();
      renameSync(unpacked, target);
      await this.removeOlderAsync(release.version);
      return program;
    }
    catch (error) {
      if (signal.aborted)
        throw new InstallCancelledException(Resources.formatInstallCancelled(Resources.antigravityDisplayName), error);
      throw error;
    }
    finally {
      InstallStaging.close(staging);
    }
  }

  private get lacksTar(): boolean {
    return this.platform !== Resources.windowsPlatform && Object.isNull(this.extractor);
  }

  private async unpack(extractor: LocatedExecutable, release: AntigravityRelease, staging: string, placed: string,
    progress: (received: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const archive = join(staging, Resources.antigravityArchiveName);
    await AntigravityInstaller.download(release, archive, progress, signal);
    signal.throwIfAborted();
    const unpacked = join(staging, release.version);
    const command = extractor.toCommand().withArguments(...Resources.tarExtractArguments, archive, Resources.tarDirectoryArgument, unpacked,
      Resources.antigravityArchiveMember);
    const result = await this.runner.run(command, {}, this.unpackTimeout, signal);
    if (!result.succeeded)
      throw new InstallFailedException(Resources.formatAntigravityUnpackFailed(result.timedOut ? null : result.exitCode));
    const member = join(unpacked, Resources.antigravityArchiveMember);
    const found = lstatSync(member, { throwIfNoEntry: false });
    if (Object.isUndefined(found) || !found.isFile())
      throw new InstallFailedException(Resources.antigravityMemberMismatch);
    renameSync(member, placed);
    chmodSync(placed, Resources.executableMode);
  }

  private async removeOlderAsync(version: string): Promise<void> {
    await Promise.allSettled(readdirSync(this.installDirectory)
      .filter(t => t !== version && AntigravityRelease.accepts(t))
      .map(t => rm(join(this.installDirectory, t), { recursive: true, force: true, maxRetries: Resources.removeRetries })));
  }

  private static download(release: AntigravityRelease, path: string, progress: (received: number, total: number) => void, signal: AbortSignal): Promise<void> {
    return ReleaseDownload.save(new ReleaseFile(release.url, null, null, release.sha512), path, Resources.antigravityDisplayName, progress, signal,
      Resources.releaseDownloadLimit, Resources.antigravityDownloadRedirect);
  }
}
