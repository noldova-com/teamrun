/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderMode } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../interfaces/i-provider-adapter.js";
import { Resources } from "../resources.js";

export class ModeLevels {
  public static of(mode: ProviderMode | null, unknown: number): number {
    if (Object.isNull(mode))
      return unknown;
    if (mode.unrestricted)
      return Resources.handOffUnrestrictedLevel;
    if (mode.editsUnasked)
      return Resources.handOffEditsUnaskedLevel;
    return mode.asksBeforeEdits ? Resources.handOffAsksLevel : mode.readOnly ? Resources.handOffReadOnlyLevel : unknown;
  }

  public static highestUpTo(modes: readonly ProviderMode[], level: number): ProviderMode | null {
    let chosen: ProviderMode | null = null;
    for (const mode of modes) {
      const own = ModeLevels.of(mode, Resources.handOffUnrestrictedLevel);
      if (own <= level && (Object.isNull(chosen) || own > ModeLevels.of(chosen, Resources.handOffUnrestrictedLevel)))
        chosen = mode;
    }
    return chosen;
  }

  public static levelOf(adapter: IProviderAdapter, id: string | null): number {
    const chosen = id ?? adapter.defaultMode;
    const mode = adapter.modes.find(t => t.id === chosen);
    return Object.isUndefined(mode) ? Resources.handOffReadOnlyLevel : ModeLevels.of(mode, Resources.handOffAsksLevel);
  }

  public static mostOf(adapter: IProviderAdapter, id: string | null): number {
    return ModeLevels.of(adapter.modes.find(t => t.id === id) ?? null, Resources.handOffUnrestrictedLevel);
  }

  public static translate(adapter: IProviderAdapter, ceiling: number): string | null {
    const fits = adapter.modes.filter(t => t.id !== adapter.planMode && ModeLevels.of(t, Resources.handOffUnrestrictedLevel) <= ceiling);
    const top = Math.max(...fits.map(t => ModeLevels.of(t, Resources.handOffUnrestrictedLevel)));
    const best = fits.filter(t => ModeLevels.of(t, Resources.handOffUnrestrictedLevel) === top);
    return (best.find(t => t.id === adapter.defaultMode) ?? best[0])?.id ?? null;
  }

  public static lowestOf(adapter: IProviderAdapter): string | null {
    const modes = adapter.modes.filter(t => t.id !== adapter.planMode);
    const levels = modes.map(t => ModeLevels.of(t, Resources.handOffUnrestrictedLevel));
    return modes[levels.indexOf(Math.min(...levels))]?.id ?? null;
  }

  public static allows(adapter: IProviderAdapter, id: string | null, ceiling: number): boolean {
    const chosen = id ?? adapter.defaultMode;
    const mode = adapter.modes.find(t => t.id === chosen && t.id !== adapter.planMode);
    return !Object.isUndefined(mode) && ModeLevels.of(mode, Resources.handOffUnrestrictedLevel) <= ceiling;
  }
}
