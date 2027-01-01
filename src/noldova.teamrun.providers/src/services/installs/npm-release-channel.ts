/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { SemanticVersion } from "@noldova/context.text";

import { ReleaseSourceException } from "../../exceptions/release-source.exception.js";
import { NpmRelease } from "../../models/npm-release.js";
import { ReleaseFile } from "../../models/release-file.js";
import { Resources } from "../../resources.js";
import { ReleaseDownload } from "./release-download.js";
import { ReleaseRequest } from "./release-request.js";

export class NpmReleaseChannel {
  private readonly displayName: string;
  private readonly packageName: string;
  private readonly registry: string;
  private readonly major: string | null;

  public constructor(displayName: string, packageName: string, registry: string, major: string | null = null) {
    this.displayName = displayName;
    this.packageName = packageName;
    this.registry = registry;
    this.major = major;
  }

  public readLatestAsync(signal: AbortSignal): Promise<NpmRelease> {
    return ReleaseDownload.reachable(this.displayName, signal, async () => {
      const major = this.major;
      const latest = this.releaseOf(await this.readAsync(`${this.packageName}${Resources.npmLatestSuffix}`, Resources.jsonContentType, signal));
      if (Object.isNull(major) || NpmReleaseChannel.isReleaseIn(latest.version, major))
        return latest;
      return this.newestIn(await this.readAsync(this.packageName, Resources.npmAbbreviatedContentType, signal), major);
    });
  }

  public readFileAsync(version: string, signal: AbortSignal): Promise<ReleaseFile> {
    return ReleaseDownload.reachable(this.displayName, signal, async () =>
      this.fileOf(await this.readAsync(`${this.packageName}${Resources.npmPathSeparator}${version}`, Resources.jsonContentType, signal), version));
  }

  private async readAsync(path: string, type: string, signal: AbortSignal): Promise<string> {
    const response = await ReleaseRequest.send(`${this.registry}${path}`, { headers: { [Resources.acceptHeader]: type }, signal });
    if (!response.ok)
      throw new ReleaseSourceException(Resources.formatReleaseChannelFailed(this.displayName, response.status));
    return await response.text();
  }

  private newestIn(text: string, major: string): NpmRelease {
    let versions: readonly string[];
    try {
      const released = JsonReader.parse(text).readObject(Resources.npmVersionsField);
      versions = Object.keys(released.toJson()).filter(t => !released.readObject(t).hasField(Resources.npmDeprecatedField));
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName), error);
    }
    const newest = versions
      .filter(t => NpmReleaseChannel.isReleaseIn(t, major))
      .map(t => SemanticVersion.parse(t))
      .reduce<SemanticVersion | null>((best, t) => Object.isNull(best) || t.compareTo(best) > 0 ? t : best, null);
    if (Object.isNull(newest))
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName));
    return new NpmRelease(newest.toString(), false);
  }

  private releaseOf(text: string): NpmRelease {
    let version: string | undefined;
    let isWithdrawn: boolean;
    try {
      const manifest = JsonReader.parse(text);
      version = manifest.readOptionalString(Resources.npmVersionField);
      isWithdrawn = manifest.hasField(Resources.npmDeprecatedField);
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName), error);
    }
    if (Object.isUndefined(version) || !Resources.releaseVersionPattern.test(version))
      throw new ReleaseSourceException(Resources.formatReleaseChannelUnreadable(this.displayName));
    return new NpmRelease(version, isWithdrawn);
  }

  private fileOf(text: string, version: string): ReleaseFile {
    let address: string;
    let integrity: string;
    try {
      const distribution = JsonReader.parse(text).readObject(Resources.npmDistributionField);
      address = distribution.readString(Resources.npmTarballField);
      integrity = distribution.readString(Resources.npmIntegrityField);
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatNpmFileUnreadable(this.displayName, version), error);
    }
    const checksum = Resources.npmIntegrityPattern.exec(integrity)?.[1];
    if (Object.isUndefined(checksum) || !address.startsWith(`${this.registry}${this.packageName}${Resources.npmPathSeparator}`))
      throw new ReleaseSourceException(Resources.formatNpmFileUnreadable(this.displayName, version));
    return new ReleaseFile(address, null, null, Buffer.from(checksum, Resources.npmIntegrityEncoding).toString(Resources.hexEncoding));
  }

  private static isReleaseIn(version: string, major: string): boolean {
    const parsed = SemanticVersion.tryParse(version);
    return Resources.releaseVersionPattern.test(version) && !Object.isNull(parsed) && Object.isNull(parsed.preRelease) && String(parsed.major) === major;
  }
}
