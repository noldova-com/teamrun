/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { TurnRequest, WakeTurn } from "@noldova/teamrun.core";

export class LaunchReach {
  public readonly providerId: string | null;
  public readonly apiKeyId: string | null;
  public readonly profileDir: string | null;
  public readonly ownServers: boolean;
  public readonly sharedServers: boolean;

  public constructor(providerId: string | null, apiKeyId: string | null, profileDir: string | null, ownServers: boolean, sharedServers: boolean) {
    this.providerId = providerId;
    this.apiKeyId = apiKeyId;
    this.profileDir = profileDir;
    this.ownServers = ownServers;
    this.sharedServers = sharedServers;
  }

  public static of(request: TurnRequest, ownServers: boolean): LaunchReach {
    const provider = request.provider;
    const shared = request.sharedServers.length > 0;
    return Object.isNull(provider) ? new LaunchReach(null, null, null, ownServers, shared)
      : new LaunchReach(provider.id, provider.apiKeyId, provider.profileDir, ownServers, shared);
  }

  public exceeds(wake: WakeTurn): boolean {
    const provider = wake.provider;
    if (wake.readOnly && (this.sharedServers || this.ownServers))
      return true;
    if (Object.isNull(provider))
      return !Object.isNull(this.providerId);
    return provider.id !== this.providerId || provider.apiKeyId !== this.apiKeyId || provider.profileDir !== this.profileDir
      || (this.ownServers && !provider.ownMcpServers);
  }
}
