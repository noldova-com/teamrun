/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ErrorCode, type SenderAutomation } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IProviderAdapter } from "../interfaces/i-provider-adapter.js";
import { Resources } from "../resources.js";
import { ModeLevels } from "./mode-levels.js";

export class AutomationModes {
  private static readonly unknownLevel: number = -1;

  public static levelOf(adapter: IProviderAdapter, id: string | null): number | null {
    const level = ModeLevels.of(adapter.modes.find(t => t.id === id) ?? null, AutomationModes.unknownLevel);
    return level === AutomationModes.unknownLevel ? null : level;
  }

  public static isLower(adapter: IProviderAdapter, id: string | null, other: string | null): boolean {
    const level = AutomationModes.levelOf(adapter, id);
    const than = AutomationModes.levelOf(adapter, other);
    return level === Resources.handOffReadOnlyLevel || than === Resources.handOffUnrestrictedLevel
      || !Object.isNull(level) && !Object.isNull(than) && level < than;
  }

  public static requireWithin(adapter: IProviderAdapter, mode: string | null, saved: SenderAutomation): string | null {
    for (const kept of AutomationModes.within(adapter, mode, saved))
      return kept;
    throw new ServiceException(ErrorCode.Conflict, AutomationModes.refusalOf(adapter, saved), []);
  }

  public static refusalOf(adapter: IProviderAdapter, saved: SenderAutomation): string {
    return AutomationModes.isRaised(adapter, saved) ? AutomationModes.raisedNoteOf(AutomationModes.levelOf(adapter, saved.modeId))
      : Resources.formatAutomationModeUnkept(adapter.descriptor.displayName);
  }

  public static raisedNoteOf(level: number | null): string {
    return Object.isNull(level) ? Resources.automationModeUnclear : Resources.automationModeRaised;
  }

  public static isRaisedNote(text: string | null): text is string {
    return text === Resources.automationModeRaised || text === Resources.automationModeUnclear;
  }

  public static allowsMore(level: number | null, saved: number | null): boolean {
    return level !== saved && level !== Resources.handOffReadOnlyLevel && saved !== Resources.handOffUnrestrictedLevel
      && (Object.isNull(level) || Object.isNull(saved) || level > saved);
  }

  public static within(adapter: IProviderAdapter, mode: string | null, saved: SenderAutomation): readonly (string | null)[] {
    if (AutomationModes.isRaised(adapter, saved))
      return [];
    const own = mode ?? adapter.defaultMode;
    const level = AutomationModes.levelOf(adapter, own);
    const ceiling = saved.modeLevel;
    const isSameKind = saved.kind === adapter.descriptor.id;
    if (isSameKind && !saved.isLevelOnly && own === saved.modeId && AutomationModes.isKnown(adapter, own)
      || ceiling === Resources.handOffUnrestrictedLevel || level === Resources.handOffReadOnlyLevel)
      return [mode];
    if (Object.isNull(level) || Object.isNull(ceiling))
      return [];
    const countsLevel = saved.isLevelOnly || !isSameKind;
    if (level < ceiling || countsLevel && level === ceiling)
      return [mode];
    if (!countsLevel && level > ceiling)
      return [saved.modeId];
    const lower = ModeLevels.translate(adapter, countsLevel ? ceiling : Math.max(ceiling - 1, Resources.handOffReadOnlyLevel));
    return Object.isNull(lower) ? [] : [lower];
  }

  private static isRaised(adapter: IProviderAdapter, saved: SenderAutomation): boolean {
    return saved.kind === adapter.descriptor.id && !saved.isLevelOnly
      && AutomationModes.allowsMore(AutomationModes.levelOf(adapter, saved.modeId), saved.modeLevel);
  }

  private static isKnown(adapter: IProviderAdapter, id: string | null): boolean {
    return Object.isNull(id) || adapter.descriptor.learnsModes || adapter.modes.some(t => t.id === id);
  }
}
