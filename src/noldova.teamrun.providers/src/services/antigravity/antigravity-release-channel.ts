/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ReleaseSourceException } from "../../exceptions/release-source.exception.js";
import { AcpRegistryAgent } from "../../models/acp-registry-agent.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import type { AcpRegistryListing } from "../../models/acp-registry-listing.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";

export class AntigravityReleaseChannel {
  private readonly read: () => Promise<AcpRegistryListing>;
  private readonly target: string;
  private readonly platform: string;

  public constructor(read: () => Promise<AcpRegistryListing>, target: string, platform: string) {
    this.read = read;
    this.target = target;
    this.platform = platform;
  }

  public static readerFor(read: () => Promise<AcpRegistryListing>, platform: NodeJS.Platform, architecture: string): (() => Promise<AntigravityRelease>) | null {
    const target = AcpRegistryAgent.targetOf(platform, architecture);
    if (Object.isNull(target))
      return null;
    const channel = new AntigravityReleaseChannel(read, target, platform);
    return channel.readAsync.bind(channel);
  }

  public async readAsync(): Promise<AntigravityRelease> {
    let listing: AcpRegistryListing;
    try {
      listing = await this.read();
    }
    catch (error) {
      throw new ReleaseSourceException(Resources.formatAntigravityRegistryFailed(FailureDescriber.describe(error)), error);
    }
    if (!Object.isNull(listing.failure))
      throw new ReleaseSourceException(Resources.formatAntigravityRegistryFailed(listing.failure));
    const agent = listing.registry.findProvider(Resources.antigravityRegistryId);
    if (Object.isNull(agent) || !AntigravityRelease.accepts(agent.version))
      throw new ReleaseSourceException(Resources.formatAntigravityRegistryUnusable(agent?.version ?? null));
    const binary = agent.binaryFor(this.target);
    if (Object.isNull(binary) || Object.isNull(binary.sha256) || !Resources.sha256Pattern.test(binary.sha256))
      throw new ReleaseSourceException(Resources.formatAntigravityRegistryNoBuild(agent.version));
    if (!AntigravityRelease.isGoogleAddress(binary.archive))
      throw new ReleaseSourceException(Resources.formatAntigravityAddressRefused(agent.version, binary.archive));
    return new AntigravityRelease(agent.version, binary.archive, binary.sha256, AntigravityRelease.executableNameOf(this.platform),
      AntigravityRelease.harnessNameOf(this.platform));
  }
}
