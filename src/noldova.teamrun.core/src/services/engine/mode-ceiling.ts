/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderMode } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { Resources } from "../../resources.js";

export class ModeCeiling {
  public static levelOf(adapter: IProviderAdapter, id: string | null): number {
    const chosen = id ?? adapter.defaultMode;
    const mode = adapter.modes.find(t => t.id === chosen);
    return Object.isUndefined(mode) ? Resources.handOffReadOnlyLevel : ModeCeiling.levelOfMode(mode);
  }

  public static translate(adapter: IProviderAdapter, ceiling: number): string | null {
    const fits = adapter.modes.filter(t => t.id !== adapter.planMode && ModeCeiling.levelOfMode(t) <= ceiling);
    const top = Math.max(...fits.map(t => ModeCeiling.levelOfMode(t)));
    const best = fits.filter(t => ModeCeiling.levelOfMode(t) === top);
    return (best.find(t => t.id === adapter.defaultMode) ?? best[0])?.id ?? null;
  }

  public static allows(adapter: IProviderAdapter, id: string | null, ceiling: number): boolean {
    const chosen = id ?? adapter.defaultMode;
    return !Object.isNull(chosen) && chosen !== adapter.planMode && adapter.modes.some(t => t.id === chosen) && ModeCeiling.levelOf(adapter, chosen) <= ceiling;
  }

  private static levelOfMode(mode: ProviderMode): number {
    if (mode.unrestricted)
      return Resources.handOffUnrestrictedLevel;
    if (mode.editsUnasked)
      return Resources.handOffEditsUnaskedLevel;
    return mode.readOnly ? Resources.handOffReadOnlyLevel : Resources.handOffAsksLevel;
  }
}
