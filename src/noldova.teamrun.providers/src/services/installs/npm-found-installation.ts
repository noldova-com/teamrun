/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { type IProviderKindInstallation, ProviderKindVersions, SemanticVersion } from "@noldova/teamrun.core";

import { InstallCancelledException } from "../../exceptions/install-cancelled.exception.js";
import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import { ReleaseSourceException } from "../../exceptions/release-source.exception.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import { Resources } from "../../resources.js";
import { AcpCommandLine } from "../acp/acp-command-line.js";
import type { CommandRunner } from "../process/command-runner.js";
import { NpmGlobalPackage } from "./npm-global-package.js";
import { ReleaseDownload } from "./release-download.js";

export class NpmFoundInstallation implements IProviderKindInstallation {
  private readonly inner: IProviderKindInstallation;
  private readonly displayName: string;
  private readonly packageName: string;
  private readonly platform: string;
  private readonly locateNpm: () => LocatedExecutable | null;
  private readonly runner: CommandRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly registry: string;
  private readonly installTimeout: number;
  private readonly registryTimeout: number;
  private readonly major: string | null;

  public constructor(inner: IProviderKindInstallation, displayName: string, packageName: string, platform: string, locateNpm: () => LocatedExecutable | null,
    runner: CommandRunner, environment: NodeJS.ProcessEnv, registry: string, installTimeout: number, registryTimeout: number, major: string | null = null) {
    this.inner = inner;
    this.displayName = displayName;
    this.packageName = packageName;
    this.platform = platform;
    this.locateNpm = locateNpm;
    this.runner = runner;
    this.environment = environment;
    this.registry = registry;
    this.installTimeout = installTimeout;
    this.registryTimeout = registryTimeout;
    this.major = major;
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

  public async readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    const found = this.found();
    if (Object.isNull(found))
      return this.inner.readVersions(checksLatest);
    const [versions, latest] = await Promise.all([
      this.inner.readVersions(false),
      checksLatest ? this.readLatest(AbortSignal.timeout(this.registryTimeout)).catch(() => null) : null
    ]);
    return new ProviderKindVersions(versions.installed ?? found.readVersion(), latest, versions.notice);
  }

  public async install(progress: (received: number, total: number) => void, signal: AbortSignal, commit: () => void = () => undefined): Promise<string> {
    const found = this.found();
    if (Object.isNull(found))
      return this.inner.install(progress, signal, commit);
    const npm = this.locateNpm();
    if (Object.isNull(npm))
      throw new InstallFailedException(Resources.formatNpmUpdateNoNpm(this.displayName));
    let version: string;
    try {
      version = await this.readLatest(signal);
    }
    catch (error) {
      if (signal.aborted)
        throw new InstallCancelledException(Resources.formatInstallCancelled(this.displayName), error);
      throw error;
    }
    commit();
    const args = [...Resources.npmGlobalInstallArguments, Resources.acpNpmPrefixArgument, found.prefix, `${found.name}${Resources.acpNpmVersionSeparator}${version}`];
    const result = await this.runner.run(AcpCommandLine.of(this.platform, this.environment, {}, npm.path, args), this.environment, this.installTimeout);
    if (!result.succeeded)
      throw new InstallFailedException(Resources.formatNpmUpdateFailed(this.displayName, version, result.timedOut ? null : result.exitCode, result.stderr.trim()));
    const now = found.readVersion();
    if (now !== version)
      throw new InstallFailedException(Resources.formatNpmUpdateNotTaken(this.displayName, version, found.prefix, now));
    return found.path;
  }

  private found(): NpmGlobalPackage | null {
    const path = this.inner.foundPath ?? null;
    return Object.isNull(path) ? null : NpmGlobalPackage.find(path, this.packageName, this.platform);
  }

  private readLatest(signal: AbortSignal): Promise<string> {
    return ReleaseDownload.reachable(this.displayName, signal, async () => {
      const major = this.major;
      if (Object.isNull(major)) {
        const manifest = await this.readAsync(`${this.registry}${this.packageName}${Resources.npmLatestSuffix}`, Resources.jsonContentType, signal);
        return NpmFoundInstallation.versionOf(manifest, Resources.npmVersionField, this.displayName);
      }
      const tagsAddress = `${this.registry}${Resources.npmDistTagsPrefix}${this.packageName}${Resources.npmDistTagsSuffix}`;
      const tags = await this.readAsync(tagsAddress, Resources.jsonContentType, signal);
      const latest = NpmFoundInstallation.versionOf(tags, Resources.npmLatestTag, this.displayName);
      if (NpmFoundInstallation.isReleaseIn(latest, major))
        return latest;
      return this.newestIn(await this.readAsync(`${this.registry}${this.packageName}`, Resources.npmAbbreviatedContentType, signal), major);
    });
  }

  private async readAsync(address: string, type: string, signal: AbortSignal): Promise<string> {
    const response = await fetch(address, { headers: { [Resources.acceptHeader]: type }, signal });
    if (!response.ok)
      throw new ReleaseSourceException(Resources.formatReleaseChannelFailed(this.displayName, response.status));
    return await response.text();
  }

  private newestIn(text: string, major: string): string {
    let versions: readonly string[];
    try {
      versions = Object.keys(JsonReader.parse(text).readObject(Resources.npmVersionsField).toJson());
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName), error);
    }
    const newest = versions
      .filter(t => NpmFoundInstallation.isReleaseIn(t, major))
      .reduce<string | null>((best, t) => Object.isNull(best) || SemanticVersion.parse(t).compareTo(SemanticVersion.parse(best)) > 0 ? t : best, null);
    if (Object.isNull(newest))
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName));
    return newest;
  }

  private static isReleaseIn(version: string, major: string): boolean {
    const parsed = SemanticVersion.parse(version);
    return Resources.releaseVersionPattern.test(version) && Object.isNull(parsed.preRelease) && parsed.major === major;
  }

  private static versionOf(text: string, field: string, name: string): string {
    let version: string | undefined;
    try {
      version = JsonReader.parse(text).readOptionalString(field);
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(name), error);
    }
    if (Object.isUndefined(version) || !Resources.releaseVersionPattern.test(version))
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(name));
    return version;
  }
}
