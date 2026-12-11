/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderMode } from "@noldova/teamrun.protocol";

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
}
