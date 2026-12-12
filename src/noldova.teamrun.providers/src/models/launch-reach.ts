/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { TurnRequest, WakeReach, WakeTurn } from "@noldova/teamrun.core";

export class LaunchReach {
  public readonly providerId: string | null;
  public readonly apiKeyId: string | null;
  public readonly profileDir: string | null;
  public readonly serverAddress: string | null;
  public readonly ownServers: boolean;
  public readonly sharedServers: readonly string[];

  public constructor(providerId: string | null, apiKeyId: string | null, profileDir: string | null, serverAddress: string | null, ownServers: boolean,
    sharedServers: readonly string[]) {
    this.providerId = providerId;
    this.apiKeyId = apiKeyId;
    this.profileDir = profileDir;
    this.serverAddress = serverAddress;
    this.ownServers = ownServers;
    this.sharedServers = [...sharedServers];
  }

  public static of(request: TurnRequest, ownServers: boolean): LaunchReach {
    const provider = request.provider;
    const shared = request.sharedServers.map(t => t.name);
    return Object.isNull(provider) ? new LaunchReach(null, null, null, null, ownServers, shared)
      : new LaunchReach(provider.id, provider.apiKeyId, provider.profileDir, provider.serverAddress, ownServers, shared);
  }

  public static async exceedsAsync(launched: LaunchReach | undefined, wake: WakeTurn): Promise<boolean> {
    if (Object.isUndefined(launched))
      return false;
    const reach = await wake.reachAsync();
    return !Object.isNull(reach) && launched.exceeds(reach);
  }

  public exceeds(reach: WakeReach): boolean {
    const provider = reach.provider;
    if (reach.readOnly && (this.sharedServers.length > 0 || this.ownServers))
      return true;
    if (this.sharedServers.some(t => !reach.sharedServers.includes(t)))
      return true;
    if (Object.isNull(provider))
      return !Object.isNull(this.providerId);
    return provider.id !== this.providerId || provider.apiKeyId !== this.apiKeyId || provider.profileDir !== this.profileDir
      || provider.serverAddress !== this.serverAddress || (this.ownServers && !provider.ownMcpServers);
  }
}
