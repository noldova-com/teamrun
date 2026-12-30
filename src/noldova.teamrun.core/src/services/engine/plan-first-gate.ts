/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestedSettings } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILaunchGate } from "../../interfaces/i-launch-gate.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";

export class PlanFirstGate implements ILaunchGate {
  private readonly chatId: string;
  private readonly teammateId: string | null;
  private readonly requested: RequestedSettings;
  private readonly registry: ProviderKindRegistry;
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly log: ILog | null;
  private epoch: number | null;

  public constructor(chatId: string, teammateId: string | null, requested: RequestedSettings, epoch: number | null, registry: ProviderKindRegistry,
    restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"], plansFirstAsync: IEngineCallbacks["plansFirstAsync"], log: ILog | null) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.requested = requested;
    this.epoch = epoch;
    this.registry = registry;
    this.restrictionEpochOf = restrictionEpochOf;
    this.plansFirstAsync = plansFirstAsync;
    this.log = log;
  }

  public isCurrent(): boolean {
    return this.restrictionEpochOf(this.chatId) === this.epoch;
  }

  public async restrictsAsync(): Promise<boolean> {
    this.epoch = this.restrictionEpochOf(this.chatId);
    return !this.requested.planFirst && await this.plansFirstAsync(this.chatId, this.requested.kind, this.teammateId);
  }

  public async startedAsync(session: string, renewed: boolean = false): Promise<boolean> {
    if (!renewed && (this.isCurrent() || !await this.restrictsAsync()))
      return true;
    const adapter = this.registry.get(this.requested.kind);
    return await PlanFirstGate.confirmsAsync(adapter, session, this.log) || !renewed && ReadOnlyLaunch.isReadOnly(this.requested, adapter);
  }

  public static async confirmsAsync(adapter: IProviderAdapter, session: string, log: ILog | null): Promise<boolean> {
    if (Object.isUndefined(adapter.plansFirst))
      return false;
    try {
      return !(await adapter.plansFirst([session])).includes(session);
    }
    catch (error) {
      log?.write(Resources.formatPlanFirstSwitchFailed(adapter.descriptor.id, Resources.formatFailureKind(error)));
      return false;
    }
  }
}
