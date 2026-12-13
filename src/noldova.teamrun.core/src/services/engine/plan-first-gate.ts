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
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";

export class PlanFirstGate implements ILaunchGate {
  private readonly chatId: string;
  private readonly teammateId: string | null;
  private readonly requested: RequestedSettings;
  private readonly registry: ProviderKindRegistry;
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private epoch: number;

  public constructor(chatId: string, teammateId: string | null, requested: RequestedSettings, epoch: number, registry: ProviderKindRegistry,
    restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"], plansFirstAsync: IEngineCallbacks["plansFirstAsync"]) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.requested = requested;
    this.epoch = epoch;
    this.registry = registry;
    this.restrictionEpochOf = restrictionEpochOf;
    this.plansFirstAsync = plansFirstAsync;
  }

  public isCurrent(): boolean {
    return this.restrictionEpochOf(this.chatId) === this.epoch;
  }

  public async restrictsAsync(): Promise<boolean> {
    this.epoch = this.restrictionEpochOf(this.chatId);
    return !this.requested.planFirst && await this.plansFirstAsync(this.chatId, this.requested.kind, this.teammateId);
  }

  public async startedAsync(session: string): Promise<void> {
    if (this.isCurrent() || !await this.restrictsAsync())
      return;
    await this.registry.get(this.requested.kind).plansFirst?.([session]);
  }
}
