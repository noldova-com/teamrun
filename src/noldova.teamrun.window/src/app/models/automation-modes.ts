/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AutomationModeLevel, type Provider, type ProviderMode } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ModelCatalog } from "./model-catalog";

export class AutomationModes {
  private static readonly readOnlyLevel: number = 0;
  private static readonly asksLevel: number = 1;
  private static readonly editsLevel: number = 2;
  private static readonly unrestrictedLevel: number = 3;
  private readonly catalog: ModelCatalog;
  private readonly provider: Provider;
  private readonly mode: string | null;
  private readonly own: ProviderMode | undefined;

  public constructor(catalog: ModelCatalog, provider: Provider, mode: string | null) {
    this.catalog = catalog;
    this.provider = provider;
    this.mode = mode ?? catalog.defaultMode;
    this.own = catalog.modeOf(mode);
  }

  public get ownId(): string | null {
    return this.mode;
  }

  public get lower(): readonly ProviderMode[] {
    const most = AutomationModes.levelOf(this.own);
    return this.catalog.modes.filter(t => t.id !== this.catalog.planMode && t !== this.own && AutomationModes.isLower(AutomationModes.levelOf(t), most));
  }

  public shownAs(mode: string | null): AutomationModeLevel {
    return new AutomationModeLevel(this.provider.kind, mode ?? this.ownId, AutomationModes.levelOf(this.modeOf(mode)));
  }

  public isOwn(mode: string): boolean {
    return mode === this.own?.id;
  }

  public nameOf(mode: string | null): string | null {
    return this.modeOf(mode)?.name ?? mode;
  }

  public static isStricter(chosen: ProviderMode, running: ProviderMode): boolean {
    return (AutomationModes.levelOf(chosen) ?? AutomationModes.asksLevel) < (AutomationModes.levelOf(running) ?? AutomationModes.unrestrictedLevel);
  }

  public warningOf(mode: string | null): string | null {
    if (this.catalog.modes.length === 0 && !this.catalog.failed)
      return Resources.formatAutomationWithoutModes(this.provider.label);
    const level = AutomationModes.levelOf(this.modeOf(mode));
    if (Object.isNull(level))
      return Resources.automationUnknownModeWarning;
    return level === AutomationModes.unrestrictedLevel ? Resources.automationUnrestrictedWarning : null;
  }

  public noteOf(mode: string | null): string | null {
    if (Object.isNull(this.warningOf(mode)))
      return null;
    return this.modeOf(mode)?.unrestricted === true ? Resources.automationRunsUnasked : Resources.automationMayRunUnasked;
  }

  private static levelOf(mode: ProviderMode | undefined): number | null {
    if (mode?.unrestricted === true)
      return AutomationModes.unrestrictedLevel;
    if (mode?.editsUnasked === true)
      return AutomationModes.editsLevel;
    if (mode?.asksBeforeEdits === true)
      return AutomationModes.asksLevel;
    return mode?.readOnly === true ? AutomationModes.readOnlyLevel : null;
  }

  private static isLower(level: number | null, most: number | null): boolean {
    return level === AutomationModes.readOnlyLevel || most === AutomationModes.unrestrictedLevel
      || !Object.isNull(level) && !Object.isNull(most) && level < most;
  }

  private modeOf(mode: string | null): ProviderMode | undefined {
    return Object.isNull(mode) ? this.own : this.catalog.modeOf(mode);
  }
}
