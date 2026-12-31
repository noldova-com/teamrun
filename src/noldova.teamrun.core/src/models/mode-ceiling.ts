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
  private readonly planName: string | null;
  private readonly modes: readonly ProviderMode[];
  private readonly planId: string | null;
  private readonly watchers: Set<ICeilingWatcher> = new Set();
  private work: number;
  private workName: string;
  private workMode: ProviderMode | null;
  private planning: boolean;
  private running: string;
  private planRequests: number = 0;

  public constructor(work: number, workName: string, planName: string | null = null, planning: boolean = false, modes: readonly ProviderMode[] = [],
    planId: string | null = null, workMode: ProviderMode | null = null) {
    this.work = work;
    this.workMode = workMode;
    this.workName = workName;
    this.planName = planName;
    this.modes = modes;
    this.planId = planId;
    this.planning = planning && !Object.isNull(planName);
    this.running = this.name;
  }

  public get level(): number {
    return this.planning ? Resources.handOffReadOnlyLevel : this.work;
  }

  public get mode(): ProviderMode | null {
    return this.workMode;
  }

  public get isPlanning(): boolean {
    return this.planning;
  }

  public get name(): string {
    return this.planning && !Object.isNull(this.planName) ? this.planName : this.workName;
  }

  public get runningName(): string {
    return this.running;
  }

  public static of(adapters: readonly IProviderAdapter[], requested: RequestedSettings): ModeCeiling {
    const adapter = adapters.find(t => t.descriptor.id === requested.kind);
    if (Object.isUndefined(adapter))
      return ModeCeiling.readOnly();
    const id = Object.isNull(requested.mode) ? adapter.defaultMode : requested.mode;
    const listed = adapter.modes.find(t => t.id === id);
    const mode = Object.isUndefined(listed) ? null : listed;
    const planMode = adapter.planMode;
    const planId = Object.isNullOrUndefined(planMode) || String.isNullOrWhitespace(planMode) ? null : planMode;
    const plan = adapter.modes.find(t => t.id === planId);
    const planName = Object.isNull(planId) ? null : Object.isUndefined(plan) ? planId : plan.name;
    return new ModeCeiling(ModeLevels.of(mode, Resources.handOffReadOnlyLevel), ModeCeiling.nameOf(mode, id), planName, requested.planFirst, adapter.modes,
      planId, mode);
  }

  public static readOnly(): ModeCeiling {
    return new ModeCeiling(Resources.handOffReadOnlyLevel, Resources.handOffModeUnknown);
  }

  public static nameOf(mode: ProviderMode | null, id: string | null): string {
    if (!Object.isNull(mode))
      return mode.name;
    return Object.isNull(id) ? Resources.handOffModeUnknown : Resources.formatHandOffModeUnlisted(id);
  }

  public grantLeave(): number {
    return this.planRequests;
  }

  public planFirst(): void {
    this.planRequests += 1;
    if (Object.isNull(this.planName))
      return;
    this.running = this.planName;
    if (this.planning)
      return;
    this.planning = true;
    this.tellLowered();
  }

  public leavePlan(mode: string, grant: number): void {
    const listed = this.leftFor(mode, grant);
    if (Object.isUndefined(listed))
      return;
    this.running = listed.name;
    if (!this.planning)
      return;
    this.planning = false;
    if (Object.isNull(this.workMode) || ModeLevels.of(listed, Resources.handOffReadOnlyLevel) <= this.work)
      this.setWork(listed);
  }

  public noteMode(mode: string, grant: number): void {
    const listed = this.leftFor(mode, grant);
    if (!Object.isUndefined(listed) && this.running === this.planName)
      this.running = listed.name;
  }

  public takeMode(mode: string): void {
    const listed = this.modes.find(t => t.id === mode && t.id !== this.planId);
    if (Object.isUndefined(listed) || this.planning)
      return;
    const before = this.work;
    this.setWork(listed);
    this.running = listed.name;
    if (this.work < before)
      this.tellLowered();
  }

  public restrict(mode: ProviderMode): boolean {
    if (Object.isNull(this.workMode) || ModeLevels.of(mode, Resources.handOffReadOnlyLevel) >= this.work)
      return false;
    this.setWork(mode);
    if (!this.planning)
      this.tellLowered();
    return true;
  }

  private setWork(mode: ProviderMode): void {
    this.workMode = mode;
    this.work = ModeLevels.of(mode, Resources.handOffReadOnlyLevel);
    this.workName = mode.name;
  }

  private tellLowered(): void {
    for (const watcher of [...this.watchers])
      watcher.onCeilingLowered();
  }

  private leftFor(mode: string, grant: number): ProviderMode | undefined {
    return grant === this.planRequests && mode !== this.planId ? this.modes.find(t => t.id === mode) : undefined;
  }

  public watch(watcher: ICeilingWatcher): void {
    this.watchers.add(watcher);
  }

  public unwatch(watcher: ICeilingWatcher): void {
    this.watchers.delete(watcher);
  }
}
