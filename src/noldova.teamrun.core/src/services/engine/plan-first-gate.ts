/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, RequestedSettings } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILaunchGate } from "../../interfaces/i-launch-gate.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";

export class PlanFirstGate implements ILaunchGate {
  private readonly reply: Message;
  private readonly requested: RequestedSettings;
  private readonly registry: ProviderKindRegistry;
  private readonly restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly log: ILog | null;
  private epoch: number;

  public constructor(reply: Message, requested: RequestedSettings, epoch: number, registry: ProviderKindRegistry,
    restrictionEpochOf: IEngineCallbacks["restrictionEpochOf"], plansFirstAsync: IEngineCallbacks["plansFirstAsync"], log: ILog | null) {
    this.reply = reply;
    this.requested = requested;
    this.epoch = epoch;
    this.registry = registry;
    this.restrictionEpochOf = restrictionEpochOf;
    this.plansFirstAsync = plansFirstAsync;
    this.log = log;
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

  public isCurrent(): boolean {
    return this.restrictionEpochOf(this.reply.chatId) === this.epoch;
  }

  public async restrictsAsync(): Promise<boolean> {
    this.epoch = this.restrictionEpochOf(this.reply.chatId);
    return !this.requested.planFirst && await this.plansFirstAsync(this.reply.chatId, this.requested.kind, this.reply.teammateId);
  }

  public async startedAsync(session: string): Promise<boolean> {
    if (this.isCurrent() || !await this.restrictsAsync())
      return true;
    return PlanFirstGate.confirmsAsync(this.registry.get(this.requested.kind), session, this.log);
  }
}
