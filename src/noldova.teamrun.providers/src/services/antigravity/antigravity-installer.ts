/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import "@noldova/context.core";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { InstallCancelledException } from "../../exceptions/install-cancelled.exception.js";
import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import type { ProcessCommand } from "../../models/process-command.js";
import { ReleaseFile } from "../../models/release-file.js";
import { Resources } from "../../resources.js";
import { ZipDirectory } from "../archives/zip-directory.js";
import { ArchiveUnpacker } from "../installs/archive-unpacker.js";
import { InstallStaging } from "../installs/install-staging.js";
import { ReleaseDownload } from "../installs/release-download.js";
import { FailureDescriber } from "../failure-describer.js";
import type { CommandRunner } from "../process/command-runner.js";

export class AntigravityInstaller implements IProviderKindInstallation {
  private readonly readRelease: (() => Promise<AntigravityRelease>) | null;
  private readonly installDirectory: string;
  private readonly extractor: LocatedExecutable | null;
  private readonly platform: string;
  private readonly architecture: string;
  private readonly codesign: ProcessCommand;
  private readonly runner: CommandRunner;
  private readonly unpackTimeout: number;
  private readonly signTimeout: number;

  public constructor(readRelease: (() => Promise<AntigravityRelease>) | null, installDirectory: string, extractor: LocatedExecutable | null, platform: string, architecture: string,
    codesign: ProcessCommand, runner: CommandRunner, unpackTimeout: number, signTimeout: number) {
    this.readRelease = readRelease;
    this.installDirectory = installDirectory;
    this.extractor = extractor;
    this.platform = platform;
    this.architecture = architecture;
    this.codesign = codesign;
    this.runner = runner;
    this.unpackTimeout = unpackTimeout;
    this.signTimeout = signTimeout;
  }

  public get unavailable(): string | null {
    if (Object.isNull(this.readRelease))
      return Resources.antigravityNoRelease;
    return Object.isNull(this.extractor) ? Resources.antigravityNoUnzip : null;
  }

  public get missingTool(): string | null {
    return !Object.isNull(this.readRelease) && Object.isNull(this.extractor) ? Resources.unzipExecutableName : null;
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

  public async install(progress: (received: number, total: number) => void, signal: AbortSignal): Promise<string> {
    const readRelease = this.readRelease;
    const extractor = this.extractor;
    if (Object.isNull(readRelease))
      throw new InstallFailedException(Resources.antigravityNoRelease);
    if (Object.isNull(extractor))
      throw new InstallFailedException(Resources.antigravityNoUnzip);
    const release = await readRelease();
    const target = join(this.installDirectory, release.version);
    const server = join(target, release.executableName);
    if (existsSync(server) && existsSync(join(target, release.harnessName)))
      return server;
    if (existsSync(target))
      throw new InstallFailedException(Resources.formatAntigravityIncomplete(target));
    const staging = InstallStaging.open(this.installDirectory);
    try {
      const archive = join(staging, Resources.antigravityArchiveName);
      await ReleaseDownload.save(new ReleaseFile(release.url, release.sha256, null), archive, Resources.antigravityDisplayName, progress, signal,
        Resources.releaseDownloadLimit, Resources.antigravityDownloadRedirect);
      signal.throwIfAborted();
      if (!ZipDirectory.isSafe(archive))
        throw new InstallFailedException(Resources.antigravityArchiveUnsafe);
      const unpacked = join(staging, release.version);
      mkdirSync(unpacked);
      const result = await this.runner.run(ArchiveUnpacker.command(extractor, archive, unpacked), {}, this.unpackTimeout, signal);
      if (!result.succeeded)
        throw new InstallFailedException(Resources.formatAntigravityUnpackFailed(result.timedOut ? null : result.exitCode));
      for (const name of [release.executableName, release.harnessName]) {
        const member = join(unpacked, name);
        if (!existsSync(member))
          throw new InstallFailedException(Resources.antigravityMemberMismatch);
        if (this.platform !== Resources.windowsPlatform)
          chmodSync(member, Resources.executableMode);
      }
      if (this.platform === Resources.macPlatform && this.architecture === Resources.x64Architecture) {
        signal.throwIfAborted();
        await this.reSign(staging, join(unpacked, release.executableName), signal);
      }
      signal.throwIfAborted();
      renameSync(unpacked, target);
      await this.removeOlderAsync(release.version);
      return server;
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

  private async removeOlderAsync(version: string): Promise<void> {
    await Promise.allSettled(readdirSync(this.installDirectory)
      .filter(t => t !== version && AntigravityRelease.accepts(t))
      .map(t => rm(join(this.installDirectory, t), { recursive: true, force: true, maxRetries: Resources.removeRetries })));
  }

  private async reSign(staging: string, server: string, signal: AbortSignal): Promise<void> {
    const entitlements = join(staging, Resources.antigravityEntitlementsName);
    writeFileSync(entitlements, Resources.antigravityEntitlements);
    const result = await this.runner.run(this.codesign.withArguments(...Resources.codesignArguments, entitlements, server), {}, this.signTimeout, signal)
      .catch(() => null);
    if (Object.isNull(result) || !result.succeeded)
      throw new InstallFailedException(Resources.formatAntigravitySignFailed(Object.isNull(result) || result.timedOut ? null : result.exitCode));
  }
}
