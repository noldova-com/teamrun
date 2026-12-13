/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderMode, RequestedSettings } from "@noldova/teamrun.protocol";

import type { ICeilingWatcher } from "../interfaces/i-ceiling-watcher.js";
import type { IProviderAdapter } from "../interfaces/i-provider-adapter.js";
import { Resources } from "../resources.js";
import { ModeLevels } from "./mode-levels.js";

export class ModeCeiling {
  private readonly work: number;
  private readonly workName: string;
  private readonly planName: string | null;
  private readonly watchers: Set<ICeilingWatcher> = new Set();
  private planning: boolean;

  public constructor(work: number, workName: string, planName: string | null = null, planning: boolean = false) {
    this.work = work;
    this.workName = workName;
    this.planName = planName;
    this.planning = planning && !Object.isNull(planName);
  }

  public get level(): number {
    return this.planning ? Resources.handOffReadOnlyLevel : this.work;
  }

  public get isPlanning(): boolean {
    return this.planning;
  }

  public get name(): string {
    return this.planning && !Object.isNull(this.planName) ? this.planName : this.workName;
  }

  public static of(adapters: readonly IProviderAdapter[], requested: RequestedSettings): ModeCeiling {
    const adapter = adapters.find(t => t.descriptor.id === requested.kind);
    if (Object.isUndefined(adapter))
      return ModeCeiling.readOnly();
    const id = Object.isNull(requested.mode) ? adapter.defaultMode : requested.mode;
    const listed = adapter.modes.find(t => t.id === id);
    const mode = Object.isUndefined(listed) ? null : listed;
    const planMode = adapter.planMode;
    const plan = adapter.modes.find(t => t.id === planMode);
    const planName = Object.isNullOrUndefined(planMode) || String.isNullOrWhitespace(planMode) ? null : Object.isUndefined(plan) ? planMode : plan.name;
    return new ModeCeiling(ModeLevels.of(mode, Resources.handOffReadOnlyLevel), ModeCeiling.nameOf(mode, id), planName, requested.planFirst);
  }

  public static readOnly(): ModeCeiling {
    return new ModeCeiling(Resources.handOffReadOnlyLevel, Resources.handOffModeUnknown);
  }

  public static nameOf(mode: ProviderMode | null, id: string | null): string {
    if (!Object.isNull(mode))
      return mode.name;
    return Object.isNull(id) ? Resources.handOffModeUnknown : Resources.formatHandOffModeUnlisted(id);
  }

  public planFirst(): void {
    if (this.planning || Object.isNull(this.planName))
      return;
    this.planning = true;
    for (const watcher of [...this.watchers])
      watcher.onCeilingLowered();
  }

  public watch(watcher: ICeilingWatcher): void {
    this.watchers.add(watcher);
  }

  public unwatch(watcher: ICeilingWatcher): void {
    this.watchers.delete(watcher);
  }
}
