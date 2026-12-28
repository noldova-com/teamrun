/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Resources as CoreResources, type ILog, SharedMcpValues, type TurnRequest, type WakeReach, type WakeTurn } from "@noldova/teamrun.core";
import type { SharedMcpServerDefinition } from "@noldova/teamrun.protocol";
import { Resources } from "../resources.js";
import { FailureDescriber } from "../services/failure-describer.js";

export class LaunchReach {
  public readonly providerId: string | null;
  public readonly apiKeyId: string | null;
  public readonly profileDir: string | null;
  public readonly serverAddress: string | null;
  public readonly ownServers: boolean;
  public readonly sharedServers: readonly SharedMcpServerDefinition[];
  public readonly sharedValues: SharedMcpValues;

  public constructor(providerId: string | null, apiKeyId: string | null, profileDir: string | null, serverAddress: string | null, ownServers: boolean,
    sharedServers: readonly SharedMcpServerDefinition[], sharedValues: SharedMcpValues = SharedMcpValues.none) {
    this.providerId = providerId;
    this.apiKeyId = apiKeyId;
    this.profileDir = profileDir;
    this.serverAddress = serverAddress;
    this.ownServers = ownServers;
    this.sharedServers = [...sharedServers];
    this.sharedValues = sharedValues;
  }

  public static of(request: TurnRequest, ownServers: boolean): LaunchReach {
    const provider = request.provider;
    const shared = request.sharedServers;
    return Object.isNull(provider) ? new LaunchReach(null, null, null, null, ownServers, shared, request.sharedValues)
      : new LaunchReach(provider.id, provider.apiKeyId, provider.profileDir, provider.serverAddress, ownServers, shared, request.sharedValues);
  }

  public static async stopNoteAsync(launched: LaunchReach | undefined, wake: WakeTurn, log: ILog | null): Promise<string | null> {
    if (Object.isUndefined(launched))
      return null;
    let reach: WakeReach | null;
    try {
      reach = await wake.reachAsync();
    }
    catch (error) {
      if (!Object.isNull(log))
        log.write(Resources.formatWakeReachUnread(FailureDescriber.describe(error)));
      return CoreResources.wakeReachUnread;
    }
    return !Object.isNull(reach) && launched.exceeds(reach) ? CoreResources.wakeExceedsLaunch : null;
  }

  public static checkOf(launched: LaunchReach | undefined): (reach: WakeReach) => boolean {
    return t => !Object.isUndefined(launched) && launched.exceeds(t);
  }

  public exceeds(reach: WakeReach): boolean {
    const provider = reach.provider;
    if (reach.readOnly && (this.sharedServers.length > 0 || this.ownServers))
      return true;
    if (this.sharedServers.some(t => !reach.sharedServers.some(r => LaunchReach.isSame(r, t))
      || reach.sharedValues.fingerprintOf(t.name) !== this.sharedValues.fingerprintOf(t.name)))
      return true;
    if (Object.isNull(provider))
      return !Object.isNull(this.providerId);
    return provider.id !== this.providerId || provider.apiKeyId !== this.apiKeyId || provider.profileDir !== this.profileDir
      || provider.serverAddress !== this.serverAddress || (this.ownServers && !provider.ownMcpServers);
  }

  private static isSame(first: SharedMcpServerDefinition, second: SharedMcpServerDefinition): boolean {
    return JSON.stringify(first.toJson()) === JSON.stringify(second.toJson());
  }
}
