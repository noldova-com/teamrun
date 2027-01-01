/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, createReadStream, createWriteStream, lstatSync, mkdirSync, rmSync } from "node:fs";
import { join, posix } from "node:path";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress } from "node:zlib";
import "@noldova/context.core";
import { SemanticVersion } from "@noldova/context.text";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { ExecutableSource } from "../../enums/executable-source.js";
import { InstallCancelledException } from "../../exceptions/install-cancelled.exception.js";
import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import { InstallHeldException } from "../../exceptions/install-held.exception.js";
import { ReleaseSourceException } from "../../exceptions/release-source.exception.js";
import type { GrokReleaseTarget } from "../../models/grok-release-target.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import type { NpmRelease } from "../../models/npm-release.js";
import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import type { ExecutableVersionReader } from "../executables/executable-version.reader.js";
import { InstallRename } from "../installs/install-rename.js";
import { InstallStaging } from "../installs/install-staging.js";
import { NpmReleaseChannel } from "../installs/npm-release-channel.js";
import { ReleaseDownload } from "../installs/release-download.js";
import type { CommandRunner } from "../process/command-runner.js";

export class GrokInstaller implements IProviderKindInstallation {
  private readonly locate: () => LocatedExecutable | null;
  private readonly versionReader: ExecutableVersionReader;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly registry: string;
  private readonly target: GrokReleaseTarget | null;
  private readonly home: string;
  private readonly platform: string;
  private readonly extractor: LocatedExecutable | null;
  private readonly runner: CommandRunner;
  private readonly program: (path: string) => ProcessCommand;
  private readonly symlink: (target: string, path: string) => void;
  private readonly rename: (from: string, to: string) => void;
  private readonly settle: (from: string, to: string) => Promise<void>;
  private readonly unpackTimeout: number;
  private readonly channelTimeout: number;

  public constructor(locate: () => LocatedExecutable | null, versionReader: ExecutableVersionReader, environment: NodeJS.ProcessEnv, registry: string,
    target: GrokReleaseTarget | null, home: string, platform: string, extractor: LocatedExecutable | null, runner: CommandRunner,
    program: (path: string) => ProcessCommand, symlink: (target: string, path: string) => void, rename: (from: string, to: string) => void,
    settle: (from: string, to: string) => Promise<void>, unpackTimeout: number, channelTimeout: number) {
    this.locate = locate;
    this.versionReader = versionReader;
    this.environment = environment;
    this.registry = registry;
    this.target = target;
    this.home = home;
    this.platform = platform;
    this.extractor = extractor;
    this.runner = runner;
    this.program = program;
    this.symlink = symlink;
    this.rename = rename;
    this.settle = settle;
    this.unpackTimeout = unpackTimeout;
    this.channelTimeout = channelTimeout;
  }

  public get unavailable(): string | null {
    if (Object.isNull(this.target))
      return Resources.grokNoBuild;
    return Object.isNull(this.extractor) ? Resources.grokNoTar : null;
  }

  public get missingTool(): string | null {
    return !Object.isNull(this.target) && Object.isNull(this.extractor) ? Resources.tarCommandName : null;
  }

  public get updatesWhenUnused(): boolean {
    return true;
  }

  public get isInstalled(): boolean {
    return !Object.isNull(this.locate());
  }

  public get foundPath(): string | null {
    const located = this.locate();
    return Object.isNull(located) || located.source === ExecutableSource.LocalBin ? null : located.path;
  }

  private get isWindows(): boolean {
    return this.platform === Resources.windowsPlatform;
  }

  public async readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    const located = this.locate();
    const [installed, latest] = await Promise.all([
      Object.isNull(located) ? null : this.versionReader.read(located.toCommand(), this.environment),
      !checksLatest || !Object.isNull(this.unavailable) || located?.source !== ExecutableSource.LocalBin ? null
        : this.readLatestAsync(AbortSignal.timeout(this.channelTimeout)).catch(() => null)
    ]);
    return new ProviderKindVersions(installed, latest?.version ?? null, null, latest?.isWithdrawn ?? false);
  }

  public async install(progress: (received: number, total: number) => void, signal: AbortSignal, commit: () => void = () => undefined,
    chosen: (version: string, isWithdrawn?: boolean) => void = () => undefined): Promise<string> {
    const target = this.target;
    const extractor = this.extractor;
    if (Object.isNull(target))
      throw new InstallFailedException(Resources.grokNoBuild);
    if (Object.isNull(extractor))
      throw new InstallFailedException(Resources.grokNoTar);
    const downloads = join(this.home, Resources.grokDownloadsDirectoryName);
    const bin = join(this.home, Resources.binDirectoryName);
    InstallStaging.sweep(downloads);
    const staging = this.createStaging(downloads);
    let committed = false;
    try {
      const { version, isWithdrawn } = await this.readLatestAsync(signal);
      chosen(version, isWithdrawn);
      const build = `${Resources.grokNpmPackage}${Resources.platformArchitectureSeparator}${target.target}`;
      const file = await new NpmReleaseChannel(Resources.grokDisplayName, build, this.registry).readFileAsync(version, signal);
      const archive = join(staging, Resources.grokArchiveName);
      await ReleaseDownload.save(file, archive, Resources.grokDisplayName, progress, signal, Resources.releaseDownloadLimit, Resources.grokDownloadRedirect);
      signal.throwIfAborted();
      const unpacked = join(staging, target.program);
      await this.unpackAsync(extractor, archive, staging, unpacked, version, signal);
      if (!this.isWindows)
        chmodSync(unpacked, Resources.executableMode);
      if (await this.versionReader.read(this.program(unpacked), this.environment) !== version)
        throw new InstallFailedException(Resources.formatGrokIncomplete(version));
      signal.throwIfAborted();
      committed = true;
      commit();
      const program = join(downloads, target.program);
      const ready = join(staging, Resources.installReadyName);
      await this.ready(unpacked, ready, program);
      const commands: { readonly settled: string; readonly path: string }[] = [];
      for (const name of this.isWindows ? Resources.grokWindowsProgramNames : Resources.grokProgramNames) {
        const staged = join(staging, name);
        if (this.isWindows)
          copyFileSync(ready, staged);
        else
          this.symlink(posix.join(Resources.parentSegment, Resources.grokDownloadsDirectoryName, target.program), staged);
        const settled = `${staged}${Resources.installReadySuffix}`;
        await this.ready(staged, settled, join(bin, name));
        commands.push({ settled, path: join(bin, name) });
      }
      const replaced: { readonly path: string; readonly aside: string | null }[] = [];
      try {
        this.replace(ready, program, replaced);
        mkdirSync(bin, { recursive: true });
        for (const { settled, path } of commands)
          this.replace(settled, path, replaced);
        const installed = await this.findInstalledAsync(version, bin);
        for (const { aside } of replaced)
          if (!Object.isNull(aside))
            GrokInstaller.removed(aside);
        return installed;
      }
      catch (error) {
        this.restore(replaced, error);
      }
    }
    catch (error) {
      if (signal.aborted && !committed)
        throw new InstallCancelledException(Resources.formatInstallCancelled(Resources.grokDisplayName), error);
      throw this.described(error);
    }
    finally {
      InstallStaging.close(staging);
    }
  }

  public static programOf(path: string): ProcessCommand {
    return new ProcessCommand(path, []);
  }

  public static targetOf(platform: string, architecture: string): GrokReleaseTarget | null {
    return Resources.grokTargets.find(t => t.target === `${platform}${Resources.platformArchitectureSeparator}${architecture}`) ?? null;
  }

  private createStaging(directory: string): string {
    try {
      return InstallStaging.create(directory);
    }
    catch (error) {
      throw this.described(error);
    }
  }

  private described(error: unknown): unknown {
    if (!(error instanceof Error) || !(Resources.systemCallField in error))
      return error;
    const code = InstallRename.codeOf(error);
    return new InstallFailedException(Resources.unwritableErrorCodes.includes(code) ? Resources.formatGrokFolderNotWritable(this.home)
      : Resources.formatGrokNotPrepared(this.home, code), error);
  }

  private async findInstalledAsync(version: string, bin: string): Promise<string> {
    const installed = this.locate();
    if (Object.isNull(installed))
      throw new InstallFailedException(Resources.formatGrokNotFoundAfterInstall(bin));
    const now = await this.versionReader.read(installed.toCommand(), this.environment);
    if (now !== version)
      throw new InstallFailedException(installed.source === ExecutableSource.LocalBin ? Resources.formatGrokNotVerified(version, bin)
        : Resources.formatGrokShadowed(version, bin, installed.path, now));
    return installed.path;
  }

  private async readLatestAsync(signal: AbortSignal): Promise<NpmRelease> {
    const latest = await new NpmReleaseChannel(Resources.grokDisplayName, Resources.grokNpmPackage, this.registry, Resources.grokNpmMajor).readLatestAsync(signal);
    if (SemanticVersion.parse(latest.version).compareTo(SemanticVersion.parse(Resources.grokMinimumVersion)) < 0)
      throw new ReleaseSourceException(Resources.formatGrokTooOld(latest.version));
    return latest;
  }

  private async unpackAsync(extractor: LocatedExecutable, archive: string, directory: string, path: string, version: string, signal: AbortSignal): Promise<void> {
    const member = this.isWindows ? Resources.grokWindowsArchiveMember : Resources.grokArchiveMember;
    const result = await this.runner.run(extractor.toCommand().withArguments(...Resources.tarExtractArguments, archive, Resources.tarDirectoryArgument, directory, member),
      {}, this.unpackTimeout, signal);
    if (!result.succeeded)
      throw new InstallFailedException(Resources.formatGrokUnpackFailed(result.timedOut ? null : result.exitCode));
    try {
      await pipeline(createReadStream(join(directory, member)), createBrotliDecompress(), createWriteStream(path, { flags: "wx" }), { signal });
    }
    catch (error) {
      signal.throwIfAborted();
      throw new InstallFailedException(Resources.formatGrokIncomplete(version), error);
    }
  }

  private async ready(next: string, ready: string, path: string): Promise<void> {
    try {
      await this.settle(next, ready);
    }
    catch (error) {
      throw new InstallFailedException(Resources.formatGrokNotReady(path, InstallRename.codeOf(error), error instanceof InstallHeldException), error);
    }
  }

  private replace(next: string, path: string, replaced: { readonly path: string; readonly aside: string | null }[]): void {
    const aside = Object.isNull(lstatSync(path, { throwIfNoEntry: false }) ?? null) ? null : GrokInstaller.asideOf(path);
    if (!Object.isNull(aside))
      try {
        this.rename(path, aside);
      }
      catch (error) {
        throw new InstallFailedException(Resources.formatGrokKept(path, String((error as NodeJS.ErrnoException).code)), error);
      }
    replaced.push({ path, aside });
    try {
      this.rename(next, path);
    }
    catch (error) {
      throw new InstallFailedException(Resources.formatGrokNotReplaced(path, String((error as NodeJS.ErrnoException).code)), error);
    }
  }

  private restore(replaced: readonly { readonly path: string; readonly aside: string | null }[], error: unknown): never {
    const failures: unknown[] = [];
    for (const { path, aside } of [...replaced].reverse())
      try {
        if (Object.isNull(aside))
          rmSync(path, { force: true });
        else
          this.rename(aside, path);
      }
      catch (failure) {
        failures.push(failure);
      }
    if (failures.length === 0)
      throw error;
    throw new InstallFailedException(Resources.formatGrokNotRestored(this.home), new AggregateError([error, ...failures]));
  }

  private static asideOf(path: string): string {
    const aside = `${path}${Resources.grokAsideSuffix}`;
    return GrokInstaller.removed(aside) ? aside : `${aside}${Resources.grokAsideSeparator}${randomUUID()}`;
  }

  private static removed(path: string): boolean {
    try {
      rmSync(path, { force: true });
      return true;
    }
    catch {
      return false;
    }
  }
}
