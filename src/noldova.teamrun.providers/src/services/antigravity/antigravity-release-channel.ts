/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { ReleaseSourceException } from "../../exceptions/release-source.exception.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";
import { ReleaseDownload } from "../installs/release-download.js";

export class AntigravityReleaseChannel {
  private readonly address: string;
  private readonly platform: string;
  private readonly timeout: number;

  public constructor(address: string, platform: string, timeout: number) {
    this.address = address;
    this.platform = platform;
    this.timeout = timeout;
  }

  public static readerFor(feed: string, platform: string, architecture: string, isMusl: boolean, timeout: number): (() => Promise<AntigravityRelease>) | null {
    const key = AntigravityReleaseChannel.keyOf(platform, architecture, isMusl);
    if (Object.isNull(key))
      return null;
    const channel = new AntigravityReleaseChannel(`${feed}${key}${Resources.antigravityManifestExtension}`, platform, timeout);
    return channel.readAsync.bind(channel);
  }

  public static keyOf(platform: string, architecture: string, isMusl: boolean): string | null {
    const key = Resources.antigravityFeedTargets.get(`${platform}${Resources.platformArchitectureSeparator}${architecture}`);
    if (Object.isUndefined(key))
      return null;
    return platform === Resources.linuxPlatform && isMusl ? `${key}${Resources.antigravityMuslSuffix}` : key;
  }

  public async readAsync(): Promise<AntigravityRelease> {
    let response: Response;
    try {
      response = await ReleaseDownload.request(this.address, { signal: AbortSignal.timeout(this.timeout) });
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatAntigravityFeedFailed(FailureDescriber.describe(error)), error);
    }
    if (!response.ok)
      throw new ReleaseSourceException(Resources.formatAntigravityFeedStatus(response.status));
    let version: string;
    let url: string;
    let sha512: string | undefined;
    try {
      const manifest = JsonReader.parse(await response.text());
      version = manifest.readNonBlankString(Resources.antigravityVersionField);
      url = manifest.readNonBlankString(Resources.antigravityUrlField);
      sha512 = manifest.readOptionalString(Resources.antigravitySha512Field);
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatAntigravityFeedFailed(FailureDescriber.describe(error)), error);
    }
    if (!AntigravityRelease.accepts(version))
      throw new ReleaseSourceException(Resources.formatAntigravityFeedUnusable(version));
    if (Object.isUndefined(sha512) || !Resources.sha512Pattern.test(sha512))
      throw new ReleaseSourceException(Resources.formatAntigravityFeedNoChecksum(version));
    if (!AntigravityRelease.isGoogleAddress(url, this.platform))
      throw new ReleaseSourceException(Resources.formatAntigravityAddressRefused(version, url));
    return new AntigravityRelease(version, url, sha512, AntigravityRelease.programNameOf(this.platform));
  }
}
